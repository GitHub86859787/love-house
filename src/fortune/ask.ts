/** 「帮 TA 看看」的 AI 调用：结果只返回给页面，不写进数据库。 */
import { z } from 'zod';
import { EFFORT, createClient, loadZodFormat, maxOutputOf, type AiModelId } from '@/ai/client';
import { fixDeep } from './baziData';
import { buildAskPrompt, type AskInput, type AskResult } from './askCore';
import { SUMMARY_INDEX, VERSE_INDEX, applyWealthOverrides, checkWealth, type SectionIssue } from './wealthCheck';
import type { WealthPromptOut } from './wealthPrompt';

export const AskSchema = z.object({
  sign: z.string(),
  verse: z.array(z.string()),
  verseExplain: z.string(),
  summary: z.string(),
  overallStars: z.number(),
  ratings: z.array(z.object({ aspect: z.string(), stars: z.number(), note: z.string() })),
  sections: z.array(z.object({ title: z.string(), body: z.string() })),
  timeline: z.array(z.object({ label: z.string(), stars: z.number(), text: z.string() })),
  dos: z.array(z.string()),
  donts: z.array(z.string()),
  lucky: z.object({ colors: z.array(z.string()), numbers: z.array(z.string()), direction: z.string(), item: z.string() }),
  basis: z.array(z.string()),
});

/** 财运：星级、点评、走势、开运都由代码填，只要它写话 */
const WealthSchema = z.object({
  sign: z.string().describe('签名，两到四个字'),
  verse: z.array(z.string()).describe('四句签诗'),
  verseExplain: z.string().describe('签诗的意思'),
  summary: z.string().describe('一句话'),
  sections: z.array(z.object({ title: z.string(), body: z.string() })).describe('你想说的话，几段都行'),
  dos: z.array(z.string()).describe('可以多做的几件小事'),
  donts: z.array(z.string()).describe('少做的几件小事'),
  item: z.string().describe('一件随身小物'),
});
function fromWealth(x: z.infer<typeof WealthSchema>): AskResult {
  const { item, ...rest } = x;
  return { ...rest, overallStars: 3, ratings: [], timeline: [], basis: [], lucky: { colors: [], numbers: [], direction: '', item } };
}

/** 流式请求：一生详批能写上万字，必须流式；onProgress 回报已写的字数 */
export async function askFortune(input: AskInput, model: AiModelId, signal?: AbortSignal, onProgress?: (chars: number) => void): Promise<AskResult> {
  const client = await createClient();
  if (!client) throw new Error('no api key');
  const zodOutputFormat = await loadZodFormat();
  const { system, user, wealth } = buildAskPrompt(input);
  const stream = client.messages.stream(
    {
      model,
      max_tokens: maxOutputOf(model),
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort: EFFORT, format: zodOutputFormat(wealth ? WealthSchema : AskSchema) },
    },
    { signal },
  );
  let chars = 0;
  stream.on('text', (delta) => {
    for (const ch of delta) if (/[\u3400-\u9fff]/.test(ch)) chars++;
    onProgress?.(chars);
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('refusal');
  if (msg.stop_reason === 'max_tokens') throw new Error('婆婆写得太长被截断了，换个题目分开看');
  if (msg.stop_reason !== 'end_turn') throw new Error('parse failed');
  const full = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  // 写完校对：年份和干支对不上的地方按流年表改对
  const r = fixDeep(wealth ? fromWealth(WealthSchema.parse(JSON.parse(full))) : AskSchema.parse(JSON.parse(full)));
  if (wealth) return finishWealth(r, wealth, system, user, client, model, signal);
  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n || 3)));
  return { ...r, overallStars: clamp(r.overallStars), ratings: r.ratings.map((x) => ({ ...x, stars: clamp(x.stars) })), timeline: r.timeline.map((x) => ({ ...x, stars: clamp(x.stars) })) };
}

const RepairSchema = z.object({ sections: z.array(z.object({ index: z.number(), body: z.string() })) });

/** 财运：代码的值盖上去；校验不过的小节只重写那几节，最多一轮 */
async function finishWealth(r0: AskResult, w: WealthPromptOut, system: string, user: string, client: NonNullable<Awaited<ReturnType<typeof createClient>>>, model: AiModelId, signal?: AbortSignal): Promise<AskResult> {
  let r = applyWealthOverrides(r0, w);
  const issues = checkWealth(r, w);
  if (!issues.length) return r;
  try {
    const fixed = await repairSections(r, issues, system, user, client, model, signal);
    const sections = r.sections.map((s, i) => {
      const f = fixed.find((x) => x.index === i);
      return f?.body ? { ...s, body: f.body } : s;
    });
    const extra = (i: number, old: string) => fixed.find((x) => x.index === i)?.body || old;
    r = fixDeep({ ...r, sections, summary: extra(SUMMARY_INDEX, r.summary), verseExplain: extra(VERSE_INDEX, r.verseExplain) });
  } catch (e) {
    if (signal?.aborted) throw e;
    // 重写失败就用原文，星级等已经由代码盖过
  }
  return r;
}

async function repairSections(r: AskResult, issues: SectionIssue[], system: string, user: string, client: NonNullable<Awaited<ReturnType<typeof createClient>>>, model: AiModelId, signal?: AbortSignal) {
  const zodOutputFormat = await loadZodFormat();
  const ask = [
    '下面几段有点小毛病，照原来的口气改好，别的不动。',
    ...issues.map((x) => `\n第 ${x.index} 段「${x.title}」\n问题：${x.problems.join('；')}\n原文：${x.index === SUMMARY_INDEX ? r.summary : x.index === VERSE_INDEX ? r.verseExplain : r.sections[x.index]?.body ?? ''}`),
    '\n返回 sections：每段一条，index 用上面给的编号，body 是改好的全文。',
  ].join('\n');
  const stream = client.messages.stream(
    {
      model,
      max_tokens: 32000,
      system,
      messages: [
        { role: 'user', content: user },
        { role: 'assistant', content: '好的，我先写了一版。' },
        { role: 'user', content: ask },
      ],
      output_config: { effort: EFFORT, format: zodOutputFormat(RepairSchema) },
    },
    { signal },
  );
  const msg = await stream.finalMessage();
  if (msg.stop_reason !== 'end_turn') throw new Error('repair failed');
  const full = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return RepairSchema.parse(JSON.parse(full)).sections;
}
