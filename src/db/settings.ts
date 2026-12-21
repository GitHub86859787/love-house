import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { RELATIONS, type RelationType } from '@/config/relations';
import { DEFAULT_FORTUNE_MODEL, DEFAULT_MODEL, normalizeModel } from '@/ai/client';

export interface Settings {
  /** 每周送礼上限规则 */
  weeklyGiftLimitEnabled: boolean;
  /** 全局衰减开关 */
  decayEnabled: boolean;
  /** 各关系类型的久未联系宽限天数 */
  graceDays: Record<RelationType, number>;
  /** 音效（阶段 3） */
  soundEnabled: boolean;
  /** 本命年提醒 */
  benmingnianReminder: boolean;
  /** 关闭的节日 id */
  disabledHolidays: string[];
  /** 首次使用日期 */
  firstUseDate?: string;
  /** AI 功能总开关 */
  aiEnabled: boolean;
  /** 笔记提取 / 摘要用的模型 */
  aiModel: string;
  /** 命书 / 合盘用的模型 */
  fortuneModel: string;
  /** 已看过占卜屋的自我介绍 */
  fortuneIntroSeen?: boolean;
  /** 新手教程已完成 / 跳过 */
  tutorialDone?: boolean;
  /** 最近一次导出备份时间 */
  lastExportAt?: number;
  /** 上次衰减结算的日期 */
  lastDecayRunDate?: string;
  /** 村里每栋门口的区域名牌：不设时新用户前 7 天常显，之后自动收起 */
  areaSigns?: boolean;
  /** 命书模型已从旧默认 Opus 换成省钱的默认（只换一次，之后尊重用户自己的选择） */
  fortuneModelCheap?: boolean;
}

/** 区域名牌现在要不要显示 */
export function areaSignsVisible(s: Settings, now = new Date()): boolean {
  if (s.areaSigns !== undefined) return s.areaSigns;
  if (!s.firstUseDate) return true;
  const [y, m, d] = s.firstUseDate.split('-').map(Number);
  const first = new Date(y, (m || 1) - 1, d || 1).getTime();
  return now.getTime() - first < 7 * 86400000;
}

export const DEFAULT_SETTINGS: Settings = {
  weeklyGiftLimitEnabled: true,
  decayEnabled: true,
  graceDays: Object.fromEntries(Object.entries(RELATIONS).map(([k, v]) => [k, v.staleDays])) as Record<RelationType, number>,
  soundEnabled: true,
  benmingnianReminder: true,
  disabledHolidays: [],
  aiEnabled: false,
  aiModel: DEFAULT_MODEL,
  fortuneModel: DEFAULT_FORTUNE_MODEL,
};

const KEY = 'app';

export async function getSettings(): Promise<Settings> {
  const rec = await db.settings.get(KEY);
  const stored = (rec?.value as Partial<Settings> | undefined) ?? {};
  const merged: Settings = { ...DEFAULT_SETTINGS, ...stored, graceDays: { ...DEFAULT_SETTINGS.graceDays, ...(stored.graceDays ?? {}) } };
  return migrateModels(merged);
}

/** 旧版默认存下的 Opus 5 太贵：换成默认模型一次；旧模型 id 换成新的 */
export function migrateModels(s: Settings): Settings {
  let fortuneModel = s.fortuneModel;
  if (!s.fortuneModelCheap && fortuneModel === 'claude-opus-5') fortuneModel = DEFAULT_FORTUNE_MODEL;
  return { ...s, aiModel: normalizeModel(s.aiModel, DEFAULT_MODEL), fortuneModel: normalizeModel(fortuneModel, DEFAULT_FORTUNE_MODEL), fortuneModelCheap: true };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const cur = await getSettings();
  await db.settings.put({ key: KEY, value: { ...cur, ...patch } });
}

export function useSettings(): Settings {
  return useLiveQuery(() => getSettings(), [], DEFAULT_SETTINGS);
}
