/** 「帮 TA 看看」的 AI 调用：结果只返回给页面，不写进数据库。 */
import { z } from 'zod';
import { createClient, loadZodFormat, maxOutputOf, type AiModelId } from '@/ai/client';
import { fixDeep } from './baziData';
import { buildAskPrompt, type AskInput, type AskResult } from './askCore';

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

/** 流式请求：一生详批能写上万字，必须流式；onProgress 回报已写的字数 */
export async function askFortune(input: AskInput, model: AiModelId, signal?: AbortSignal, onProgress?: (chars: number) => void): Promise<AskResult> {
  const client = await createClient();
  if (!client) throw new Error('no api key');
  const zodOutputFormat = await loadZodFormat();
  const { system, user } = buildAskPrompt(input);
  const stream = client.messages.stream(
    {
      model,
      max_tokens: maxOutputOf(model),
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: zodOutputFormat(AskSchema) },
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
  const full = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  // 写完校对：年份和干支对不上的地方按流年表改对
  const r = fixDeep(AskSchema.parse(JSON.parse(full)));
  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n || 3)));
  return { ...r, overallStars: clamp(r.overallStars), ratings: r.ratings.map((x) => ({ ...x, stars: clamp(x.stars) })), timeline: r.timeline.map((x) => ({ ...x, stars: clamp(x.stars) })) };
}
