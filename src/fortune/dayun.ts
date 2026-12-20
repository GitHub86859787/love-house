/**
 * 大运与流年：按出生时刻（有时辰时用真太阳时）和性别排大运，十年一步。
 * 程序算好喂给 AI，AI 不自己推算。年龄是虚岁。
 */
import { Solar } from 'lunar-typescript';
import type { Birth } from '@/db/types';
import { applyTrueSolar, birthToSolar } from './chart';

export type Gender = 'male' | 'female';

export interface DaYunStep {
  ganZhi: string;
  startYear: number;
  endYear: number;
  startAge: number;
  endAge: number;
  current: boolean;
}

export interface LiuNianItem {
  year: number;
  ganZhi: string;
  age: number;
}

export interface DaYunInfo {
  /** 起运：出生后几年几个月几天 */
  startText: string;
  /** 起运那天（公历） */
  startDate: string;
  forward: boolean;
  steps: DaYunStep[];
  /** 今年起三年的流年 */
  liuNian: LiuNianItem[];
  /** 按手填四柱排的 */
  manual?: boolean;
}

const GAN = '甲乙丙丁戊己庚辛壬癸';
const GAN_WX = '木木火火土土金金水水';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const ZHI_WX = '水土木木土火火土金金土水';
export function ganZhiWuXing(gz: string): string {
  const g = GAN.indexOf(gz[0]);
  const z = ZHI.indexOf(gz[1]);
  return g < 0 || z < 0 ? '' : `${GAN_WX[g]}${ZHI_WX[z]}`;
}

const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12]);
const isYangGan = (g: string) => '甲丙戊庚壬'.includes(g);

/** 出生时刻（有时辰用真太阳时） */
function birthSolar(birth: Birth & { year: number }) {
  const hasHour = birth.hour !== undefined;
  const ts = hasHour ? applyTrueSolar(birth) : null;
  return ts ? Solar.fromYmdHms(ts.year, ts.month, ts.day, ts.hour, ts.minute, 0) : birthToSolar(birth);
}

function liuNianFor(thisYear: number, birthYear: number): LiuNianItem[] {
  const out: LiuNianItem[] = [];
  for (let y = thisYear; y < thisYear + 3; y++) {
    // 年干支按立春切换；流年习惯上按整年标，用年中那天取
    const gz = Solar.fromYmd(y, 7, 1).getLunar().getYearInGanZhiByLiChun();
    out.push({ year: y, ganZhi: gz, age: y - birthYear + 1 });
  }
  return out;
}

/**
 * 手填四柱时：干支顺序和顺逆按手填的年柱、月柱走；起运时间仍按出生日期离节气多远算
 * （三天折一年、一天折四个月、一个时辰折十天）。
 */
function daYunManual(birth: Birth & { year: number }, gender: Gender, today: Date, steps: number): DaYunInfo | null {
  const mp = birth.manualPillars!;
  const mi = JIAZI.indexOf(mp.month);
  if (mi < 0 || !mp.year) return null;
  const forward = isYangGan(mp.year[0]) === (gender === 'male');
  const solar = birthSolar(birth);
  const lunar = solar.getLunar();
  const jie = (forward ? lunar.getNextJie(false) : lunar.getPrevJie(false)).getSolar();
  const toDate = (x: typeof solar) => new Date(x.getYear(), x.getMonth() - 1, x.getDay(), x.getHour(), x.getMinute());
  const born = toDate(solar);
  const mins = Math.abs(toDate(jie).getTime() - born.getTime()) / 60000;
  const years = Math.floor(mins / 4320);
  const months = Math.floor((mins % 4320) / 360);
  const days = Math.floor(((mins % 4320) % 360) / 12);
  const start = new Date(born.getFullYear() + years, born.getMonth() + months, born.getDate() + days);
  const thisYear = today.getFullYear();
  const firstYear = start.getFullYear();
  const out: DaYunStep[] = Array.from({ length: steps }, (_, k) => {
    const gz = JIAZI[(((mi + (forward ? k + 1 : -(k + 1))) % 60) + 60) % 60];
    const sy = firstYear + k * 10;
    return { ganZhi: gz, startYear: sy, endYear: sy + 9, startAge: sy - birth.year + 1, endAge: sy - birth.year + 10, current: thisYear >= sy && thisYear <= sy + 9 };
  });
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    startText: `出生后 ${years} 年 ${months} 个月 ${days} 天起运`,
    startDate: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    forward,
    steps: out,
    liuNian: liuNianFor(thisYear, birth.year),
    manual: true,
  };
}

/** 排大运：没有年份或没有性别时返回 null；手填四柱也能排（要有出生年份） */
export function daYunOf(birth: Birth | undefined, gender: Gender | undefined, today = new Date(), steps = 9): DaYunInfo | null {
  if (!birth || !birth.year || !gender) return null;
  const b = { ...birth, year: birth.year };
  if (birth.manualPillars) return daYunManual(b, gender, today, steps);
  const solar = birthSolar(b);
  const ec = solar.getLunar().getEightChar();
  const yun = ec.getYun(gender === 'male' ? 1 : 0);
  const thisYear = today.getFullYear();
  const list = yun.getDaYun(steps + 1).filter((d) => d.getGanZhi());
  const out: DaYunStep[] = list.map((d) => ({
    ganZhi: d.getGanZhi(),
    startYear: d.getStartYear(),
    endYear: d.getEndYear(),
    startAge: d.getStartAge(),
    endAge: d.getEndAge(),
    current: thisYear >= d.getStartYear() && thisYear <= d.getEndYear(),
  }));
  // 流年：今年起三年（跨大运时到下一步里取）
  const liuNian: LiuNianItem[] = [];
  for (const d of yun.getDaYun(steps + 1)) {
    for (const l of d.getLiuNian(10)) {
      if (l.getYear() >= thisYear && l.getYear() < thisYear + 3 && !liuNian.some((x) => x.year === l.getYear())) liuNian.push({ year: l.getYear(), ganZhi: l.getGanZhi(), age: l.getAge() });
    }
  }
  liuNian.sort((a, c) => a.year - c.year);
  return {
    startText: `出生后 ${yun.getStartYear()} 年 ${yun.getStartMonth()} 个月 ${yun.getStartDay()} 天起运`,
    startDate: yun.getStartSolar().toYmd(),
    forward: yun.isForward(),
    steps: out,
    liuNian,
  };
}

export function daYunToText(info: DaYunInfo, birthYear: number): string {
  const lines = [`大运（${info.forward ? '顺排' : '逆排'}${info.manual ? '，按手填四柱排' : ''}，${info.startText}，约 ${info.startDate} 交运；年龄为虚岁）：`];
  for (const s of info.steps) lines.push(`- ${s.ganZhi}运（${ganZhiWuXing(s.ganZhi)}）：${s.startAge}–${s.endAge} 岁，${s.startYear}–${s.endYear} 年${s.current ? '  ← 现在走的这一步' : ''}`);
  if (info.liuNian.length) lines.push(`流年：${info.liuNian.map((l) => `${l.year} ${l.ganZhi}年（${ganZhiWuXing(l.ganZhi)}，${l.age} 岁）`).join('；')}`);
  lines.push(`出生年：${birthYear}`);
  return lines.join('\n');
}
