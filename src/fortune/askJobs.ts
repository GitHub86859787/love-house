/**
 * 「帮 TA 看看」后台求签：离开页面也接着写，写完存进数据库并全局提示。
 * 这里只放状态（不引 SDK / zod）；真正发请求时才按需加载 ask.ts。
 */
import { useSyncExternalStore } from 'react';
import { db } from '@/db/db';
import type { AskReading } from '@/db/types';
import type { AiModelId } from '@/ai/client';
import type { AskInput } from './askCore';

export interface AskJob {
  id: string;
  personId?: string;
  name: string;
  topic: AskInput['topic'];
  /** 题目的中文名（这里不引 askCore，免得把排盘库拉进首屏） */
  topicName: string;
  period: AskInput['period'];
  since: number;
  /** 已写的字数 */
  chars: number;
}

export interface AskJobResult {
  job: AskJob;
  ok: boolean;
  /** 成功时存下的签 id */
  readingId?: string;
  message: string;
  aborted: boolean;
}

let jobs: Record<string, AskJob> = {};
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();
const doneListeners = new Set<(r: AskJobResult) => void>();
let emitTimer: number | null = null;

function emitNow() {
  jobs = { ...jobs };
  listeners.forEach((l) => l());
}
function emitSoon() {
  if (emitTimer !== null) return;
  emitTimer = window.setTimeout(() => {
    emitTimer = null;
    emitNow();
  }, 200);
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getJobs = () => jobs;

export function useAskJobs(): AskJob[] {
  const all = useSyncExternalStore(subscribe, getJobs, getJobs);
  return Object.values(all).sort((a, b) => a.since - b.since);
}

export function onAskJobDone(fn: (r: AskJobResult) => void): () => void {
  doneListeners.add(fn);
  return () => doneListeners.delete(fn);
}

export function askJobTitle(j: Pick<AskJob, 'name' | 'topicName'>): string {
  return `替${j.name || '朋友'}求的「${j.topicName}」签`;
}

/** 开一支签；返回 job id */
export function startAskJob(opts: { input: AskInput; topicName: string; model: AiModelId; personId?: string; avatar?: AskReading['avatar'] }): string {
  const id = crypto.randomUUID();
  const job: AskJob = { id, personId: opts.personId, name: opts.input.name, topic: opts.input.topic, topicName: opts.topicName, period: opts.input.period, since: Date.now(), chars: 0 };
  const ac = new AbortController();
  controllers.set(id, ac);
  jobs[id] = job;
  emitNow();
  const finish = (r: Omit<AskJobResult, 'job'>) => {
    controllers.delete(id);
    const j = jobs[id];
    delete jobs[id];
    emitNow();
    doneListeners.forEach((l) => l({ job: j ?? job, ...r }));
  };
  void (async () => {
    try {
      const { askFortune } = await import('./ask');
      const result = await askFortune(opts.input, opts.model, ac.signal, (chars) => {
        const j = jobs[id];
        if (!j) return;
        j.chars = chars;
        emitSoon();
      });
      const reading: AskReading = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        personId: opts.personId,
        name: opts.input.name,
        avatar: opts.avatar,
        birth: opts.input.birth,
        gender: opts.input.gender,
        topic: opts.input.topic,
        period: opts.input.period,
        question: opts.input.question?.trim() || undefined,
        status: opts.input.status || undefined,
        result,
      };
      await db.readings.put(reading);
      finish({ ok: true, readingId: reading.id, message: '', aborted: false });
    } catch (e) {
      const { friendlyError } = await import('@/ai/client');
      finish({ ok: false, message: ac.signal.aborted ? '已取消' : friendlyError(e), aborted: ac.signal.aborted });
    }
  })();
  return id;
}

export function cancelAskJob(id: string): void {
  controllers.get(id)?.abort();
}
