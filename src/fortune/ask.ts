/** 「帮 TA 看看」的 AI 调用：结果只返回给页面，不写进数据库。 */
import { z } from 'zod';
import { createClient, loadZodFormat, type AiModelId } from '@/ai/client';
import { buildAskPrompt, type AskInput, type AskResult } from './askCore';

export const AskSchema = z.object({
  sign: z.string(),
  verse: z.array(z.string()),
  summary: z.string(),
  sections: z.array(z.object({ title: z.string(), body: z.string() })),
  dos: z.array(z.string()),
  donts: z.array(z.string()),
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
      max_tokens: 4096,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: zodOutputFormat(AskSchema) },
    },
    { signal },
  );
  if (res.stop_reason === 'refusal') throw new Error('refusal');
  if (!res.parsed_output) throw new Error('parse failed');
  return res.parsed_output;
}
