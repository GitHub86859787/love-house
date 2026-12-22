/**
 * Anthropic API 客户端：Key 只存本机 localStorage，浏览器直连，不经任何转发层。
 * 所有 AI 功能都通过这里拿客户端，AI 关闭或没有 Key 时返回 null。
 */
import type Anthropic from '@anthropic-ai/sdk';

export type AnthropicClient = Anthropic;

const KEY_STORAGE = 'renqing.apiKey';

export const AI_MODELS = [
  { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6', maxOutput: 128000 },
] as const;

export type AiModelId = (typeof AI_MODELS)[number]['id'];
/** 笔记提取 / 摘要默认 */
export const DEFAULT_MODEL: AiModelId = 'claude-sonnet-5-6';
/** 命书 / 合盘默认（Opus 太贵，已下掉） */
export const DEFAULT_FORTUNE_MODEL: AiModelId = 'claude-sonnet-5-6';

/** 思考强度，所有请求统一用中档 */
export const EFFORT = 'medium' as const;

/** 下架的旧模型 id 换成同档的新模型 */
const RETIRED: Record<string, AiModelId> = { 'claude-sonnet-5-5': 'claude-sonnet-5-6', 'claude-sonnet-5': 'claude-sonnet-5-6', 'claude-haiku-4-5': 'claude-sonnet-5-6', 'claude-opus-5': 'claude-sonnet-5-6' };
export function normalizeModel(id: string | undefined, fallback: AiModelId): AiModelId {
  if (!id) return fallback;
  if (RETIRED[id]) return RETIRED[id];
  return AI_MODELS.some((m) => m.id === id) ? (id as AiModelId) : fallback;
}

export function maxOutputOf(model: string): number {
  return AI_MODELS.find((m) => m.id === model)?.maxOutput ?? 64000;
}

export function getApiKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setApiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    // 私密模式等情况下写不进去，静默
  }
}

let sdkPromise: Promise<typeof import('@anthropic-ai/sdk')> | null = null;
/** SDK 按需加载（约 300KB），第一次用到 AI 时才下载 */
export function loadSdk(): Promise<typeof import('@anthropic-ai/sdk')> {
  sdkPromise ??= import('@anthropic-ai/sdk');
  return sdkPromise;
}
export async function loadZodFormat(): Promise<typeof import('@anthropic-ai/sdk/helpers/zod').zodOutputFormat> {
  const m = await import('@anthropic-ai/sdk/helpers/zod');
  return m.zodOutputFormat;
}

export async function createClient(): Promise<Anthropic | null> {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  const { default: Sdk } = await loadSdk();
  // 浏览器直连：Key 只在用户自己的设备上，已在设计中确认接受
  return new Sdk({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
}

/** 粗略估算 token 数：中文约 1 字 1 token 多一点，英文约 4 字符 1 token */
export function estimateTokens(text: string): number {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    if (/[㐀-鿿豈-﫿]/.test(ch)) cjk++;
    else other++;
  }
  return Math.round(cjk * 1.3 + other / 3.5);
}

/** 把 SDK 错误翻译成友好的中文提示（不依赖 SDK 类，按 status / name 判断） */
export function friendlyError(err: unknown): string {
  const e = err as { status?: number; name?: string; message?: string } | null;
  const status = e && typeof e.status === 'number' ? e.status : undefined;
  const name = e?.name ?? '';
  const msg = e?.message ?? '';
  if (status === 401 || name === 'AuthenticationError') return '密钥不对或已失效，去设置里检查一下';
  if (status === 403 || name === 'PermissionDeniedError') return '这个密钥用不了这项功能';
  if (status === 429 || name === 'RateLimitError') return '请求太频繁了，歇一会儿再试';
  if (status === 400 || name === 'BadRequestError') return /credit balance/i.test(msg) ? '余额不够了，充值后再试' : '这次请求没通过，稍后再试';
  if (name === 'APIConnectionError' || name === 'APIConnectionTimeoutError') return '连不上服务器，检查一下网络';
  if (status !== undefined) return `服务出了点问题（${status}），稍后再试`;
  if (err instanceof Error && /refusal/.test(msg)) return '婆婆这回不肯说，换个问法再试';
  if (err instanceof Error && /parse|schema|JSON|Unexpected/i.test(msg)) return '这次没写好，再试一次';
  if (err instanceof Error && /no api key/.test(msg)) return '先去设置里填上密钥';
  if (err instanceof Error && msg) return msg.slice(0, 80);
  return '出了点问题，再试一次';
}
