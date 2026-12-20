/** 「帮 TA 看看」的 AI 调用：结果只返回给页面，不写进数据库。 */
import { z } from 'zod';
import { createClient, loadZodFormat, type AiModelId } from '@/ai/client';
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

export async function askFortune(input: AskInput, model: AiModelId, signal?: AbortSignal): Promise<AskResult> {
  const client = await createClient();
  if (!client) throw new Error('no api key');
  const zodOutputFormat = await loadZodFormat();
  const { system, user } = buildAskPrompt(input);
  const res = await client.messages.parse(
    {
      model,
      // 要写得很细：全面详批七个方面 × 三到六百字，再加走势；留足余量
      max_tokens: input.topic === 'overall' ? 20000 : 14000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: zodOutputFormat(AskSchema) },
    },
    { signal },
  );
  if (res.stop_reason === 'refusal') throw new Error('refusal');
  if (res.stop_reason === 'max_tokens') throw new Error('婆婆写得太长被截断了，换个短点的时段再试');
  if (!res.parsed_output) throw new Error('parse failed');
  const r = res.parsed_output;
  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n || 3)));
  return { ...r, overallStars: clamp(r.overallStars), ratings: r.ratings.map((x) => ({ ...x, stars: clamp(x.stars) })), timeline: r.timeline.map((x) => ({ ...x, stars: clamp(x.stars) })) };
}
