/**
 * 排盘：全部本地计算，不交给 AI。
 * 星座 / 生肖 / 生命灵数 / 八字（年月日时四柱）/ 五行分布 / 本命年 / 完整度等级。
 */
import { Lunar, LunarUtil, LunarYear, Solar } from 'lunar-typescript';
import type { Birth, BirthPlace, ManualPillars } from '@/db/types';
import type { NatalChart } from './natal';

/**
 * 本命盘算法（astronomy-engine，约 150KB）按需加载：占卜相关页面导入 natal.ts 时自动注册进来，
 * 其他页面（表单预览等）调用 buildChart 不会带上这块代码。
 */
let natalImpl: { build: (birth: Birth) => NatalChart | null; toText: (n: NatalChart) => string } | null = null;
export function registerNatal(impl: NonNullable<typeof natalImpl>): void {
  natalImpl = impl;
}
export function natalAvailable(): boolean {
  return natalImpl !== null;
}

export type CompletenessLevel = 0 | 1 | 2 | 3;

export interface ZodiacInfo {
  name: string;
  element: '火' | '土' | '风' | '水';
  planet: string;
  range: string;
}

export interface NumerologyInfo {
  /** 各位数字相加过程，如 "1+9+9+5+8+1+5 = 38 → 3+8 = 11" */
  steps: string;
  /** 主数（11 / 22 / 33 保留） */
  master: number;
  /** 化简到个位 */
  reduced: number;
}

export type WuXing = '木' | '火' | '土' | '金' | '水';

export interface Pillar {
  gan: string;
  zhi: string;
  ganWuXing: WuXing;
  zhiWuXing: WuXing;
}

export interface BaziInfo {
  year: Pillar;
  month: Pillar;
  day: Pillar;
  /** 时柱未知为 null */
  hour: Pillar | null;
  /** 五行计数（六字或八字） */
  wuxing: Record<WuXing, number>;
  missing: WuXing[];
  strongest: WuXing[];
  /** 日主（日干）及其五行 */
  dayMaster: string;
  dayMasterWuXing: WuXing;
  /** 年柱纳音 */
  naYin: string;
  /** 农历生日文字 */
  lunarText: string;
  /** 节气 */
  jieQi?: string;
  /** 手动排盘 */
  manual?: boolean;
  /** 真太阳时校正说明 */
  trueSolarNote?: string;
}

export interface Chart {
  level: CompletenessLevel;
  levelLabel: string;
  zodiac?: ZodiacInfo;
  shengXiao?: string;
  numerology?: NumerologyInfo;
  bazi?: BaziInfo;
  /** 今年是否本命年 */
  benMingNian?: boolean;
  /** 时辰名（子时…） */
  shiChen?: string;
  /** 公历生日（农历生日换算后，用当年） */
  solarText?: string;
  /** 输入是农历时的换算说明，让"勾错了农历"一眼能看出来 */
  lunarInputNote?: string;
  /** 年柱地支对应的生肖（按立春切换），与 shengXiao（按春节切换）可能不同 */
  pillarShengXiao?: string;
  /** 本命盘（有出生时间才有） */
  natal?: NatalChart | null;
}

const ZODIACS: (ZodiacInfo & { from: [number, number]; to: [number, number] })[] = [
  { name: '白羊座', element: '火', planet: '火星', range: '3.21 – 4.19', from: [3, 21], to: [4, 19] },
  { name: '金牛座', element: '土', planet: '金星', range: '4.20 – 5.20', from: [4, 20], to: [5, 20] },
  { name: '双子座', element: '风', planet: '水星', range: '5.21 – 6.21', from: [5, 21], to: [6, 21] },
  { name: '巨蟹座', element: '水', planet: '月亮', range: '6.22 – 7.22', from: [6, 22], to: [7, 22] },
  { name: '狮子座', element: '火', planet: '太阳', range: '7.23 – 8.22', from: [7, 23], to: [8, 22] },
  { name: '处女座', element: '土', planet: '水星', range: '8.23 – 9.22', from: [8, 23], to: [9, 22] },
  { name: '天秤座', element: '风', planet: '金星', range: '9.23 – 10.23', from: [9, 23], to: [10, 23] },
  { name: '天蝎座', element: '水', planet: '冥王星', range: '10.24 – 11.22', from: [10, 24], to: [11, 22] },
  { name: '射手座', element: '火', planet: '木星', range: '11.23 – 12.21', from: [11, 23], to: [12, 21] },
  { name: '摩羯座', element: '土', planet: '土星', range: '12.22 – 1.19', from: [12, 22], to: [1, 19] },
  { name: '水瓶座', element: '风', planet: '天王星', range: '1.20 – 2.18', from: [1, 20], to: [2, 18] },
  { name: '双鱼座', element: '水', planet: '海王星', range: '2.19 – 3.20', from: [2, 19], to: [3, 20] },
];

export function zodiacOf(month: number, day: number): ZodiacInfo {
  const md = month * 100 + day;
  for (const z of ZODIACS) {
    const from = z.from[0] * 100 + z.from[1];
    const to = z.to[0] * 100 + z.to[1];
    const hit = from <= to ? md >= from && md <= to : md >= from || md <= to;
    if (hit) return { name: z.name, element: z.element, planet: z.planet, range: z.range };
  }
  return { name: '摩羯座', element: '土', planet: '土星', range: '12.22 – 1.19' };
}

/** 生命灵数：年月日各位相加至个位，11 / 22 / 33 保留为主数 */
export function numerologyOf(year: number, month: number, day: number): NumerologyInfo {
  const digits = `${year}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`.split('').map(Number);
  let sum = digits.reduce((a, b) => a + b, 0);
  const parts = [`${digits.join('+')} = ${sum}`];
  let master = sum;
  while (sum > 9) {
    if (sum === 11 || sum === 22 || sum === 33) {
      master = sum;
      break;
    }
    const ds = String(sum).split('').map(Number);
    const next = ds.reduce((a, b) => a + b, 0);
    parts.push(`${ds.join('+')} = ${next}`);
    sum = next;
    master = sum;
  }
  let reduced = master;
  while (reduced > 9) reduced = String(reduced).split('').map(Number).reduce((a, b) => a + b, 0);
  if (master === 11 || master === 22 || master === 33) parts.push(`主数 ${master}（化简 ${reduced}）`);
  return { steps: parts.join(' → '), master, reduced };
}

const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
/** 子时跨零点：零点前后日柱不同，所以拆成两项（按 23:00 换日） */
export const SHICHEN_OPTIONS = [
  ...SHICHEN.map((z, i) => {
    const start = i === 0 ? 0 : i * 2 - 1;
    return { zhi: z, label: i === 0 ? '子时（零点后）' : `${z}时`, range: `${String(start).padStart(2, '0')}:00–${String(i * 2 + 1).padStart(2, '0')}:00`, hour: i * 2 };
  }),
  { zhi: '夜子', label: '子时（零点前）', range: '23:00–24:00', hour: 23 },
];

export function shiChenOf(hour: number): string {
  const idx = hour === 23 ? 0 : Math.floor((hour + 1) / 2) % 12;
  return `${SHICHEN[idx]}时`;
}

function pillar(ganZhi: string, wx: string): Pillar {
  return { gan: ganZhi[0], zhi: ganZhi[1], ganWuXing: wx[0] as WuXing, zhiWuXing: wx[1] as WuXing };
}

/** 均时差（分钟），Spencer 近似，误差约半分钟 */
export function equationOfTime(dayOfYear: number): number {
  const b = ((2 * Math.PI) / 365) * (dayOfYear - 81);
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

/** 真太阳时校正量（分钟）：经度差 ×4 + 均时差 */
export function trueSolarOffsetMinutes(lon: number, tz: number, dayOfYear: number): number {
  return (lon - tz * 15) * 4 + equationOfTime(dayOfYear);
}

function dayOfYear(y: number, m: number, d: number): number {
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}

/** 大陆 1986–1991 年夏令时起止（月日，凌晨 2 点切换） */
const DST: Record<number, [number, number]> = { 1986: [504, 914], 1987: [412, 913], 1988: [417, 911], 1989: [416, 917], 1990: [415, 916], 1991: [414, 915] };

/** 同在东八区但没跟着实行的地方 */
function outsideMainland(p: BirthPlace): boolean {
  return p.tz !== 8 || p.lat < 17 || p.lon < 73 || /香港|澳门/.test(p.name) || (p.lon >= 120 && p.lat < 25.4);
}

/** 钟表时间里多出来的夏令时分钟数；没填出生地按大陆算。只选了时辰的不扣，时辰本来就不是钟表读数 */
export function dstMinutes(birth: Birth, y: number, m: number, d: number): number {
  const range = DST[y];
  if (!range || birth.hour == null || birth.minute == null || (birth.place && outsideMainland(birth.place))) return 0;
  const at = (m * 100 + d) * 100 + birth.hour;
  return at >= range[0] * 100 + 2 && at < range[1] * 100 + 2 ? 60 : 0;
}

/** 钟表时间 → 排盘用的时间：先扣夏令时，有出生地再换真太阳时；都用不上返回 null */
export function applyTrueSolar(birth: Birth & { year: number }): { year: number; month: number; day: number; hour: number; minute: number; note?: string } | null {
  if (birth.hour == null) return null;
  // 先把（可能是农历的）日期换成公历
  const base = birthToSolar({ ...birth, place: undefined });
  const y = base.getYear();
  const m = base.getMonth();
  const d = base.getDay();
  const dst = dstMinutes(birth, y, m, d);
  if (!birth.place && !dst) return null;
  // 只选了「零点前的子时」：取 23:30，免得一校正就掉到亥时
  const minute = birth.minute ?? (birth.hour === 23 ? 30 : 0);
  const offset = (birth.place ? trueSolarOffsetMinutes(birth.place.lon, birth.place.tz, dayOfYear(y, m, d)) : 0) - dst;
  const t = new Date(Date.UTC(y, m - 1, d, birth.hour, minute));
  t.setUTCMinutes(t.getUTCMinutes() + Math.round(offset));
  const hh = (n: number) => String(n).padStart(2, '0');
  const what = birth.place ? `${birth.place.name}真太阳时${dst ? '（已扣夏令时一小时）' : ''}` : '夏令时校正';
  const note = `${what}：${hh(birth.hour)}:${hh(minute)} → ${hh(t.getUTCHours())}:${hh(t.getUTCMinutes())}（${offset >= 0 ? '+' : ''}${Math.round(offset)} 分）${t.getUTCDate() !== d ? '，跨到相邻一天' : ''}`;
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate(), hour: t.getUTCHours(), minute: t.getUTCMinutes(), note };
}

/** 这一年闰几月；没有闰月返回 0 */
export function leapMonthOf(year: number): number {
  return LunarYear.fromYear(year).getLeapMonth();
}

/** 生日 → 公历 Solar（农历生日按出生年换算） */
export function birthToSolar(birth: Birth & { year: number }): Solar {
  const hour = birth.hour ?? 0;
  const minute = birth.minute ?? 0;
  if (birth.isLunar) {
    let day = birth.day;
    // 闰月在历法库里用负数表示；那一年没有这个闰月就按平月
    const month = birth.isLeap && leapMonthOf(birth.year) === birth.month ? -birth.month : birth.month;
    for (; day >= 28; day--) {
      try {
        return Lunar.fromYmdHms(birth.year, month, day, hour, minute, 0).getSolar();
      } catch {
        // 该农历日不存在则退一天
      }
    }
    return Lunar.fromYmdHms(birth.year, month, day, hour, minute, 0).getSolar();
  }
  return Solar.fromYmdHms(birth.year, birth.month, birth.day, hour, minute, 0);
}

function pillarFromGanZhi(gz: string): Pillar {
  const gan = gz[0];
  const zhi = gz[1];
  return { gan, zhi, ganWuXing: LunarUtil.WU_XING_GAN[gan] as WuXing, zhiWuXing: LunarUtil.WU_XING_ZHI[zhi] as WuXing };
}

export const GAN_LIST = LunarUtil.GAN.filter(Boolean);
export const ZHI_LIST = LunarUtil.ZHI.filter(Boolean);

/** 手动填的四柱 → 排盘信息（生肖取年柱地支） */
export function baziFromManual(mp: ManualPillars): BaziInfo {
  const year = pillarFromGanZhi(mp.year);
  const month = pillarFromGanZhi(mp.month);
  const day = pillarFromGanZhi(mp.day);
  const hour = mp.hour ? pillarFromGanZhi(mp.hour) : null;
  return finishBazi(year, month, day, hour, LunarUtil.NAYIN[mp.year] ?? '', '手动排盘', undefined, true);
}

export function shengXiaoOfZhi(zhi: string): string {
  const idx = LunarUtil.ZHI.indexOf(zhi);
  return idx > 0 ? LunarUtil.SHENGXIAO[idx] : '';
}

function finishBazi(year: Pillar, month: Pillar, day: Pillar, hour: Pillar | null, naYin: string, lunarText: string, jieQi: string | undefined, manual: boolean, trueSolarNote?: string): BaziInfo {
  const wuxing: Record<WuXing, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const p of [year, month, day, hour]) {
    if (!p) continue;
    wuxing[p.ganWuXing]++;
    wuxing[p.zhiWuXing]++;
  }
  const max = Math.max(...Object.values(wuxing));
  const keys = Object.keys(wuxing) as WuXing[];
  return {
    year,
    month,
    day,
    hour,
    wuxing,
    missing: keys.filter((k) => wuxing[k] === 0),
    strongest: keys.filter((k) => wuxing[k] === max),
    dayMaster: day.gan,
    dayMasterWuXing: day.ganWuXing,
    naYin,
    lunarText,
    jieQi,
    manual: manual || undefined,
    trueSolarNote,
  };
}

export function baziOf(birth: Birth & { year: number }, hasHour: boolean): BaziInfo {
  if (birth.manualPillars) return baziFromManual(birth.manualPillars);
  const ts = hasHour ? applyTrueSolar(birth) : null;
  const solar = ts ? Solar.fromYmdHms(ts.year, ts.month, ts.day, ts.hour, ts.minute, 0) : birthToSolar(birth);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  // 子时按 23:00 换日：23 点以后出生，日柱算第二天（早子时、晚子时不再区分）
  ec.setSect(1);
  const year = pillar(ec.getYear(), ec.getYearWuXing());
  const month = pillar(ec.getMonth(), ec.getMonthWuXing());
  const day = pillar(ec.getDay(), ec.getDayWuXing());
  const hour = hasHour ? pillar(ec.getTime(), ec.getTimeWuXing()) : null;
  const jq = lunar.getJieQi();
  return finishBazi(year, month, day, hour, ec.getYearNaYin(), `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`, jq || undefined, false, ts?.note);
}

export function completenessOf(birth?: Birth): CompletenessLevel {
  if (!birth) return 0;
  if (birth.manualPillars) return birth.manualPillars.hour ? 3 : 2;
  if (!birth.year) return 1;
  if (birth.hour == null) return 2;
  return 3;
}

export const LEVEL_LABELS: Record<CompletenessLevel, string> = {
  0: '没有生日',
  1: '只有月日：能看星座',
  2: '有年月日：星座、生肖、灵数、八字三柱、五行',
  3: '有时辰：完整四柱、本命盘各行星星座；再填出生地可看上升与十二宫',
};

export function buildChart(birth: Birth | undefined, today = new Date()): Chart {
  const level = completenessOf(birth);
  const chart: Chart = { level, levelLabel: LEVEL_LABELS[level] };
  if (!birth || level === 0) return chart;

  // 星座按公历月日；农历生日先换算到今年公历
  let sm = birth.month;
  let sd = birth.day;
  if (birth.isLunar) {
    const y = birth.year ?? today.getFullYear();
    const s = birthToSolar({ ...birth, year: y });
    sm = s.getMonth();
    sd = s.getDay();
  }
  chart.zodiac = zodiacOf(sm, sd);
  chart.solarText = `${sm} 月 ${sd} 日`;
  if (birth.isLunar) chart.lunarInputNote = `按农历${birth.isLeap ? '闰' : ''} ${birth.month} 月 ${birth.day} 日换算为公历 ${sm} 月 ${sd} 日${birth.year ? '' : '（按今年）'}`;
  if (birth.manualPillars && !birth.year) {
    // 没有年份但手动填了四柱：生肖与八字都以手动值为准
    chart.bazi = baziFromManual(birth.manualPillars);
    chart.shengXiao = shengXiaoOfZhi(birth.manualPillars.year[1]);
    if (birth.manualPillars.hour) chart.shiChen = `${birth.manualPillars.hour[1]}时`;
    return chart;
  }
  if (!birth.year) return chart;

  const full = { ...birth, year: birth.year };
  const solar = birthToSolar(full);
  const lunar = solar.getLunar();
  // 生肖：按农历年切换（春节当天换）
  chart.shengXiao = lunar.getYearShengXiao();
  // 年柱：按立春切换（EightChar 内部按节气），它对应的生肖单独记
  chart.pillarShengXiao = lunar.getYearShengXiaoByLiChun();
  chart.numerology = numerologyOf(solar.getYear(), solar.getMonth(), solar.getDay());
  chart.bazi = baziOf(full, level === 3);
  if (birth.manualPillars) {
    chart.shengXiao = shengXiaoOfZhi(birth.manualPillars.year[1]);
    chart.pillarShengXiao = chart.shengXiao;
    if (birth.manualPillars.hour) chart.shiChen = `${birth.manualPillars.hour[1]}时`;
  } else if (level === 3 && birth.hour != null) chart.shiChen = shiChenOf(birth.hour);
  chart.natal = natalImpl ? natalImpl.build(birth) : null;
  // 本命年：今年农历年的生肖 == 出生农历年的生肖（同样按春节切换）
  const nowLunar = Solar.fromYmd(today.getFullYear(), today.getMonth() + 1, today.getDate()).getLunar();
  chart.benMingNian = nowLunar.getYearShengXiao() === chart.shengXiao;
  return chart;
}

/** 给 AI 看的排盘文字（结构化，缺时辰要明说） */
export function chartToText(chart: Chart): string {
  const lines: string[] = [`完整度：L${chart.level}（${chart.levelLabel}）`];
  if (chart.zodiac) lines.push(`星座：${chart.zodiac.name}（${chart.zodiac.element}象，守护星${chart.zodiac.planet}）`);
  if (chart.lunarInputNote) lines.push(`生日：${chart.lunarInputNote}`);
  if (chart.shengXiao) lines.push(`生肖：${chart.shengXiao}（按农历年）${chart.benMingNian ? '，今年本命年' : ''}${chart.pillarShengXiao && chart.pillarShengXiao !== chart.shengXiao ? `；年柱按立春为${chart.pillarShengXiao}年` : ''}`);
  if (chart.numerology) lines.push(`生命灵数：主数 ${chart.numerology.master}${chart.numerology.master !== chart.numerology.reduced ? `（化简 ${chart.numerology.reduced}）` : ''}，计算：${chart.numerology.steps}`);
  if (chart.bazi) {
    const b = chart.bazi;
    const p = (x: Pillar | null) => (x ? `${x.gan}${x.zhi}（${x.ganWuXing}${x.zhiWuXing}）` : '未知');
    lines.push(`八字：年柱 ${p(b.year)}，月柱 ${p(b.month)}，日柱 ${p(b.day)}，时柱 ${p(b.hour)}${b.hour ? '' : '（时辰未知，时柱缺失）'}`);
    lines.push(`日主：${b.dayMaster}（${b.dayMasterWuXing}）；年柱纳音：${b.naYin}；${b.manual ? '八字为用户手动填写' : `农历 ${b.lunarText}`}`);
    if (b.trueSolarNote) lines.push(`时柱已按${b.trueSolarNote}`);
    lines.push(`五行分布：${(Object.keys(b.wuxing) as WuXing[]).map((k) => `${k}${b.wuxing[k]}`).join(' ')}；最旺：${b.strongest.join('、')}；缺：${b.missing.length ? b.missing.join('、') : '无'}`);
  }
  if (chart.natal && natalImpl) lines.push(natalImpl.toText(chart.natal));
  return lines.join('\n');
}
