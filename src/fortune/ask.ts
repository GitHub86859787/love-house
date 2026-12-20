/**
 * 「帮 TA 看看」的 AI 调用：先写签头（短，几十秒），再把细说分几组、走势一组，同时写，最后拼起来。
 * 一次写完上万字要七八分钟；拆开同时写，总时间约等于「签头 + 最长的那一组」。
 */
import { z } from 'zod';
import { createClient, loadZodFormat, maxOutputOf, type AiModelId, type AnthropicClient } from '@/ai/client';
import { buildBodyParts, buildHeadPart, type AskInput, type AskResult } from './askCore';

const HeadSchema = z.object({
  sign: z.string(),
  verse: z.array(z.string()),
  verseExplain: z.string(),
  summary: z.string(),
  overallStars: z.number(),
  ratings: z.array(z.object({ aspect: z.string(), stars: z.number(), note: z.string() })),
  dos: z.array(z.string()),
  donts: z.array(z.string()),
  lucky: z.object({ colors: z.array(z.string()), numbers: z.array(z.string()), direction: z.string(), item: z.string() }),
  basis: z.array(z.string()),
});
const SectionsSchema = z.object({ sections: z.array(z.object({ title: z.string(), body: z.string() })) });
const TimelineSchema = z.object({ timeline: z.array(z.object({ label: z.string(), stars: z.number(), text: z.string() })) });

const isCjk = (ch: string) => /[\u3400-\u9fff]/.test(ch);

async function streamJson<T>(client: AnthropicClient, model: AiModelId, system: string, user: string, schema: z.ZodType<T>, signal: AbortSignal | undefined, onChars: (n: number) => void): Promise<T> {
  const zodOutputFormat = await loadZodFormat();
  const stream = client.messages.stream(
    {
      model,
      max_tokens: maxOutputOf(model),
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: zodOutputFormat(schema) },
    },
    { signal },
  );
  let n = 0;
  stream.on('text', (delta) => {
    for (const ch of delta) if (isCjk(ch)) n++;
    onChars(n);
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('refusal');
  if (msg.stop_reason === 'max_tokens') throw new Error('婆婆写得太长被截断了，换个题目分开看');
  const full = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return schema.parse(JSON.parse(full));
}

/** onProgress 回报所有请求加起来已写的字数 */
export async function askFortune(input: AskInput, model: AiModelId, signal?: AbortSignal, onProgress?: (chars: number) => void): Promise<AskResult> {
  const client = await createClient();
  if (!client) throw new Error('no api key');
  const counts: number[] = [];
  const report = (i: number) => (n: number) => {
    counts[i] = n;
    onProgress?.(counts.reduce((a, b) => a + (b || 0), 0));
  };

  const today = new Date();
  const { system, part } = buildHeadPart(input, today);
  const head = await streamJson(client, model, system, part.user, HeadSchema, signal, report(0));

  const body = buildBodyParts(input, head, today);
  const results = await Promise.all(
    body.parts.map((p, i) =>
      p.kind === 'timeline'
        ? streamJson(client, model, body.system, p.user, TimelineSchema, signal, report(i + 1)).then((r) => ({ kind: 'timeline' as const, r }))
        : streamJson(client, model, body.system, p.user, SectionsSchema, signal, report(i + 1)).then((r) => ({ kind: 'sections' as const, r })),
    ),
  );
  const sections = results.flatMap((x) => (x.kind === 'sections' ? x.r.sections : []));
  const timeline = results.flatMap((x) => (x.kind === 'timeline' ? x.r.timeline : []));

  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n || 3)));
  return {
    ...head,
    sections,
    overallStars: clamp(head.overallStars),
    ratings: head.ratings.map((x) => ({ ...x, stars: clamp(x.stars) })),
    timeline: timeline.map((x) => ({ ...x, stars: clamp(x.stars) })),
  };
}
