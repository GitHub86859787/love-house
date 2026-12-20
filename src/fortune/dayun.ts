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

/** 排大运：没有年份、手填八字或没有性别时返回 null */
export function daYunOf(birth: Birth | undefined, gender: Gender | undefined, today = new Date(), steps = 9): DaYunInfo | null {
  if (!birth || !birth.year || !gender || birth.manualPillars) return null;
  const hasHour = birth.hour !== undefined;
  const b = { ...birth, year: birth.year };
  const ts = hasHour ? applyTrueSolar(b) : null;
  const solar = ts ? Solar.fromYmdHms(ts.year, ts.month, ts.day, ts.hour, ts.minute, 0) : birthToSolar(b);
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
  const lines = [`大运（${info.forward ? '顺排' : '逆排'}，${info.startText}，约 ${info.startDate} 交运；年龄为虚岁）：`];
  for (const s of info.steps) lines.push(`- ${s.ganZhi}运（${ganZhiWuXing(s.ganZhi)}）：${s.startAge}–${s.endAge} 岁，${s.startYear}–${s.endYear} 年${s.current ? '  ← 现在走的这一步' : ''}`);
  if (info.liuNian.length) lines.push(`流年：${info.liuNian.map((l) => `${l.year} ${l.ganZhi}年（${ganZhiWuXing(l.ganZhi)}，${l.age} 岁）`).join('；')}`);
  lines.push(`出生年：${birthYear}`);
  return lines.join('\n');
}
