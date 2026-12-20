/**
 * 命盘细节：藏干、十神、五行力量、旺衰依据、冲合刑害、整张流年表 / 流月 / 流日。
 * 全部由程序算好喂给 AI，AI 只引用不自己推；写完再用它校对文中的年份干支。
 */
import { Solar } from 'lunar-typescript';
import type { BaziInfo, Pillar, WuXing } from './chart';
import type { DaYunInfo } from './dayun';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN_WX: WuXing[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12]);

/** 地支藏干：本气在前 */
export const ZHI_HIDE: Record<string, string[]> = {
  子: ['癸'], 丑: ['己', '癸', '辛'], 寅: ['甲', '丙', '戊'], 卯: ['乙'], 辰: ['戊', '乙', '癸'], 巳: ['丙', '庚', '戊'],
  午: ['丁', '己'], 未: ['己', '丁', '乙'], 申: ['庚', '壬', '戊'], 酉: ['辛'], 戌: ['戊', '辛', '丁'], 亥: ['壬', '甲'],
};

const wxOfGan = (g: string) => GAN_WX[GAN.indexOf(g)];
const yang = (g: string) => GAN.indexOf(g) % 2 === 0;
const GEN: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const CTRL: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

/** 以日干看某天干的十神 */
export function tenGod(dayGan: string, g: string): string {
  const a = wxOfGan(dayGan), b = wxOfGan(g);
  const same = yang(dayGan) === yang(g);
  if (a === b) return same ? '比肩' : '劫财';
  if (GEN[a] === b) return same ? '食神' : '伤官';
  if (CTRL[a] === b) return same ? '偏财' : '正财';
  if (CTRL[b] === a) return same ? '七杀' : '正官';
  return same ? '偏印' : '正印';
}

/** 流年干支：按公历年标（以立春后为准） */
export function yearGanZhi(y: number): string {
  return JIAZI[(((y - 4) % 60) + 60) % 60];
}

/* ------------------------------ 冲合刑害 ------------------------------ */
const pairKey = (a: string, b: string) => [a, b].sort().join('');
const CHONG = new Set(['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥'].map((x) => pairKey(x[0], x[1])));
const HE6: Record<string, string> = Object.fromEntries([['子丑', '土'], ['寅亥', '木'], ['卯戌', '火'], ['辰酉', '金'], ['巳申', '水'], ['午未', '土']].map(([k, v]) => [pairKey(k[0], k[1]), v]));
const HAI = new Set(['子未', '丑午', '寅巳', '卯辰', '申亥', '酉戌'].map((x) => pairKey(x[0], x[1])));
const XING = new Set(['寅巳', '巳申', '申寅', '丑戌', '戌未', '未丑', '子卯'].map((x) => pairKey(x[0], x[1])));
const ZI_XING = new Set(['辰', '午', '酉', '亥']);
const SANHE: [string, WuXing][] = [['申子辰', '水'], ['亥卯未', '木'], ['寅午戌', '火'], ['巳酉丑', '金']];
const GAN_HE: Record<string, string> = Object.fromEntries([['甲己', '土'], ['乙庚', '金'], ['丙辛', '水'], ['丁壬', '木'], ['戊癸', '火']].map(([k, v]) => [pairKey(k[0], k[1]), v]));
const GAN_CHONG = new Set(['甲庚', '乙辛', '丙壬', '丁癸'].map((x) => pairKey(x[0], x[1])));

/** 两个地支之间的关系（可能不止一种） */
export function zhiRelations(a: string, b: string): string[] {
  const k = pairKey(a, b);
  const out: string[] = [];
  if (a === b) {
    if (ZI_XING.has(a)) out.push('自刑');
    return out;
  }
  if (CHONG.has(k)) out.push('相冲');
  if (HE6[k]) out.push(`六合（化${HE6[k]}）`);
  for (const [set, wx] of SANHE) if (set.includes(a) && set.includes(b)) out.push(`半合（${set}${wx}局）`);
  if (XING.has(k)) out.push('相刑');
  if (HAI.has(k)) out.push('相害');
  return out;
}

export function ganRelations(a: string, b: string): string[] {
  if (a === b) return [];
  const k = pairKey(a, b);
  const out: string[] = [];
  if (GAN_HE[k]) out.push(`相合（化${GAN_HE[k]}）`);
  if (GAN_CHONG.has(k)) out.push('相冲');
  return out;
}

interface Slot {
  label: string;
  gz: string;
}

function relText(gz: string, targets: Slot[]): string {
  const parts: string[] = [];
  for (const t of targets) {
    for (const r of ganRelations(gz[0], t.gz[0])) parts.push(`${gz[0]}与${t.label}干${t.gz[0]}${r}`);
    for (const r of zhiRelations(gz[1], t.gz[1])) parts.push(`${gz[1]}与${t.label}支${t.gz[1]}${r}`);
  }
  return parts.join('，') || '与原局无冲合刑害';
}

function pillars(b: BaziInfo): Slot[] {
  const out: Slot[] = [
    { label: '年', gz: b.year.gan + b.year.zhi },
    { label: '月', gz: b.month.gan + b.month.zhi },
    { label: '日', gz: b.day.gan + b.day.zhi },
  ];
  if (b.hour) out.push({ label: '时', gz: b.hour.gan + b.hour.zhi });
  return out;
}

/* ------------------------------ 五行力量 / 旺衰依据 ------------------------------ */
export interface Strength {
  /** 各五行占比（%） */
  percent: Record<WuXing, number>;
  /** 生扶日主（比劫 + 印）的占比 */
  supportPct: number;
  deLing: boolean;
  deDi: string[];
  deShi: string[];
}

export function strengthOf(b: BaziInfo): Strength {
  const score: Record<WuXing, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const ps: (Pillar | null)[] = [b.year, b.month, b.day, b.hour];
  ps.forEach((p, i) => {
    if (!p) return;
    score[wxOfGan(p.gan)] += 1;
    const hide = ZHI_HIDE[p.zhi];
    const w = hide.length === 3 ? [0.6, 0.3, 0.1] : hide.length === 2 ? [0.7, 0.3] : [1];
    const monthBoost = i === 1 ? 2 : 1; // 月令当令，分量加倍
    hide.forEach((g, k) => (score[wxOfGan(g)] += w[k] * monthBoost));
  });
  const total = Object.values(score).reduce((a, c) => a + c, 0) || 1;
  const percent = Object.fromEntries(Object.entries(score).map(([k, v]) => [k, Math.round((v / total) * 100)])) as Record<WuXing, number>;
  const dm = wxOfGan(b.day.gan);
  const yin = (Object.keys(GEN) as WuXing[]).find((k) => GEN[k] === dm)!;
  const supportPct = percent[dm] + percent[yin];
  const monthMain = wxOfGan(ZHI_HIDE[b.month.zhi][0]);
  const deLing = monthMain === dm || monthMain === yin;
  const deDi = ps.flatMap((p, i) => (p && ZHI_HIDE[p.zhi].some((g) => wxOfGan(g) === dm) ? [`${['年', '月', '日', '时'][i]}支${p.zhi}`] : []));
  const deShi = ps.flatMap((p, i) => (p && i !== 2 && (wxOfGan(p.gan) === dm || wxOfGan(p.gan) === yin) ? [`${['年', '月', '日', '时'][i]}干${p.gan}`] : []));
  return { percent, supportPct, deLing, deDi, deShi };
}

/* ------------------------------ 文字表 ------------------------------ */
function pillarLine(label: string, p: Pillar, dayGan: string, isDay: boolean): string {
  const hide = ZHI_HIDE[p.zhi].map((g) => `${g}${tenGod(dayGan, g)}`).join('、');
  return `${label}柱 ${p.gan}${p.zhi}：天干${p.gan}${isDay ? '（日主）' : tenGod(dayGan, p.gan)}，地支${p.zhi}藏${hide}`;
}

/** 流年行 */
function yearLine(y: number, birthYear: number, dayGan: string, natal: Slot[], dy: DaYunInfo | null): string {
  const gz = yearGanZhi(y);
  const step = dy?.steps.find((s) => y >= s.startYear && y <= s.endYear);
  const targets = step ? [...natal, { label: '大运', gz: step.ganZhi }] : natal;
  return `${y} ${gz} ${y - birthYear + 1}岁${step ? ` ${step.ganZhi}运` : ''}｜${gz[0]}${tenGod(dayGan, gz[0])}、${gz[1]}本气${tenGod(dayGan, ZHI_HIDE[gz[1]][0])}｜${relText(gz, targets)}`;
}

export interface DetailOptions {
  birthYear?: number;
  dayun: DaYunInfo | null;
  period: 'life' | 'year' | 'month' | 'week';
  today: Date;
}

/** 喂给 AI 的命盘细节 */
export function baziDetailText(b: BaziInfo, o: DetailOptions): string {
  const dg = b.day.gan;
  const st = strengthOf(b);
  const natal = pillars(b);
  const lines: string[] = ['命盘细节（程序已算好，提到的干支、十神、藏干、冲合刑害、五行力量一律以这里为准，不要自己推）：'];
  lines.push(pillarLine('年', b.year, dg, false), pillarLine('月', b.month, dg, false), pillarLine('日', b.day, dg, true));
  if (b.hour) lines.push(pillarLine('时', b.hour, dg, false));
  else lines.push('时柱：未知');
  lines.push(`五行力量（天干 1 分，地支按藏干本气中气余气分配，月令加倍）：${(Object.keys(st.percent) as WuXing[]).map((k) => `${k}${st.percent[k]}%`).join('、')}`);
  lines.push(`旺衰依据：日主${dg}${wxOfGan(dg)}；${st.deLing ? '得令' : '不得令'}（月令${b.month.zhi}本气${ZHI_HIDE[b.month.zhi][0]}）；得地：${st.deDi.join('、') || '无根'}；得势：${st.deShi.join('、') || '无'}；生扶日主的力量合计约 ${st.supportPct}%`);
  const inner: string[] = [];
  for (let i = 0; i < natal.length; i++) for (let j = i + 1; j < natal.length; j++) {
    for (const r of ganRelations(natal[i].gz[0], natal[j].gz[0])) inner.push(`${natal[i].label}干${natal[i].gz[0]}与${natal[j].label}干${natal[j].gz[0]}${r}`);
    for (const r of zhiRelations(natal[i].gz[1], natal[j].gz[1])) inner.push(`${natal[i].label}支${natal[i].gz[1]}与${natal[j].label}支${natal[j].gz[1]}${r}`);
  }
  lines.push(`原局内部：${inner.join('，') || '无冲合刑害'}`);
  if (o.dayun) {
    lines.push('大运与原局：');
    for (const s of o.dayun.steps) lines.push(`- ${s.ganZhi}运 ${s.startAge}–${s.endAge}岁（${s.startYear}–${s.endYear}）｜${s.ganZhi[0]}${tenGod(dg, s.ganZhi[0])}、${s.ganZhi[1]}本气${tenGod(dg, ZHI_HIDE[s.ganZhi[1]][0])}｜${relText(s.ganZhi, natal)}`);
  }
  const thisYear = o.today.getFullYear();
  if (o.birthYear) {
    const from = o.period === 'life' ? o.birthYear + 1 : thisYear - 1;
    const to = o.period === 'life' ? Math.min(o.birthYear + 90, (o.dayun?.steps.at(-1)?.endYear ?? o.birthYear + 90)) : thisYear + 3;
    lines.push(`流年表（${from}–${to}，提到哪一年就用这里那一年的干支）：`);
    for (let y = from; y <= to; y++) lines.push(yearLine(y, o.birthYear, dg, natal, o.dayun));
  }
  if (o.period === 'year') {
    lines.push('流月（按节气换月，从本月起十二个月）：');
    for (let k = 0; k < 12; k++) {
      const d = new Date(o.today.getFullYear(), o.today.getMonth() + k, 15);
      const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getMonthInGanZhiExact();
      lines.push(`${d.getFullYear()}年${d.getMonth() + 1}月 ${gz}｜${gz[0]}${tenGod(dg, gz[0])}｜${relText(gz, natal)}`);
    }
  }
  if (o.period === 'month' || o.period === 'week') {
    const n = o.period === 'week' ? 7 : 28;
    lines.push(`流日（从今天起 ${n} 天）：`);
    for (let k = 0; k < n; k++) {
      const d = new Date(o.today.getFullYear(), o.today.getMonth(), o.today.getDate() + k);
      const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getDayInGanZhiExact();
      const wk = '日一二三四五六'[d.getDay()];
      lines.push(`${d.getMonth() + 1}月${d.getDate()}日周${wk} ${gz}｜${gz[0]}${tenGod(dg, gz[0])}｜${relText(gz, natal)}`);
    }
  }
  return lines.join('\n');
}

/* ------------------------------ 写完校对 ------------------------------ */
const GZ = '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]';
const RE_YEAR_GZ = new RegExp(`((?:19|20|21)\\d{2})(\\s*年?\\s*)(${GZ})`, 'g');
const RE_GZ_YEAR = new RegExp(`(${GZ})(年?\\s*[（(]\\s*)((?:19|20|21)\\d{2})`, 'g');

/** 把「2033 甲寅」这类年份和干支对不上的地方改对；返回改后的文字 */
export function fixYearGanZhi(s: string): string {
  return s
    .replace(RE_YEAR_GZ, (m, y: string, sep: string, gz: string) => {
      const right = yearGanZhi(Number(y));
      return gz === right ? m : `${y}${sep}${right}`;
    })
    .replace(RE_GZ_YEAR, (m, gz: string, sep: string, y: string) => {
      const right = yearGanZhi(Number(y));
      return gz === right ? m : `${right}${sep}${y}`;
    });
}

/** 对整个结果里的每一段文字做校对 */
export function fixDeep<T>(v: T): T {
  if (typeof v === 'string') return fixYearGanZhi(v) as T;
  if (Array.isArray(v)) return v.map((x) => fixDeep(x)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fixDeep(x)])) as T;
  return v;
}
