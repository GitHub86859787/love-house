/**
 * 财运的写作层：提示词只有身份和几句底线，写什么、怎么写都由它。
 * 判断（星级、好坏、哪年最难最顺）在 wealthCards 里算定，用大白话给它；写完由 wealthCheck 核对。
 */
import type { BaziInfo } from './chart';
import type { DaYunInfo } from './dayun';
import { plainBase, plainCategory, plainMonths, plainRating, plainStep, plainYear } from './wealthPlain';
import { buildWealthPlan, wealthTimeline, type TimelineSlot, type WealthPlan } from './wealthCards';

export const WEALTH_SYSTEM = `你是「人情村」里的占卜师星婆婆，一位看过很多人的老奶奶。有人来问财运，你当面跟他说。

他的底子和往后的好坏已经看好了，写在下面，照这个说，别改；没写的就是看不出来，直说就好。想讲什么、讲多少、怎么讲，都随你。

他不懂命理，听不得行话。病灾寿命、具体金额、买哪只股票、借钱去赌，这些不说。`;

export interface WealthPromptOut {
  system: string;
  user: string;
  plan: WealthPlan;
  timeline: TimelineSlot[];
}

export function buildWealthPrompt(o: { name: string; self?: boolean; job?: string; pastCheck?: boolean; period: 'life' | 'year' | 'month' | 'week'; bazi: BaziInfo; dayun: DaYunInfo | null; birthYear?: number; today: Date }): WealthPromptOut {
  const { bazi: b, dayun: dy, today } = o;
  const plan = buildWealthPlan(b, dy, o.birthYear, today);
  const timeline = wealthTimeline(plan, o.period, b, dy, today);
  const ys = plan.ys;
  const P = plan.picks;
  const PP = plan.past;
  const name = o.name.trim() || (o.self ? '我' : '这位朋友');
  const L: string[] = [];
  L.push(`今天是${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日。来的人叫「${name}」，想看${{ life: '一辈子', year: '往后一年', month: '往后四周', week: '往后七天' }[o.period]}的财运。`);
  if (o.job?.trim()) L.push(`他说自己：${o.job.trim().slice(0, 30)}`);

  L.push('', '他和钱：', ...plainBase(ys, plan.geju, plan.palace));
  L.push('', '分开看：', ...plan.ratings.slice(0, 5).map((r) => `${r.aspect}：${plainRating(r)}`));

  const first = plan.focusYears[0]?.year ?? today.getFullYear();

  if (o.pastCheck && o.birthYear && (PP.shakiest || PP.smoothest)) {
    L.push('', '他想先听听过去说得对不对：');
    if (PP.shakiest) L.push(`过去变动最大：${plainYear(PP.shakiest, ys)}`);
    if (PP.smoothest) L.push(`过去最顺：${plainYear(PP.smoothest, ys)}`);
    for (const c of PP.ku) if (c.year !== PP.shakiest?.year && c.year !== PP.smoothest?.year) L.push(plainYear(c, ys));
  }

  if (o.period === 'life') {
    L.push('', '一辈子：', ...plan.steps.map((s) => plainStep(s, ys)));
    if (o.birthYear) {
      L.push('', '往后十年：', ...plan.years.filter((c) => c.year >= first && c.year < first + 10).map((c) => `${c.year}年（${c.age}岁）：${plainCategory(c)}`));
      L.push('', '今后二十年里：');
      if (P.shakiest) L.push(`变动最大：${plainYear(P.shakiest, ys)}`);
      if (P.hardest) L.push(`${P.hardest.category === '真难' ? '最难' : '相对吃力'}：${plainYear(P.hardest, ys)}`);
      if (P.smoothest) L.push(`最顺：${plainYear(P.smoothest, ys)}`);
      L.push('', '近三年：', ...plan.focusYears.map((c) => `${plainYear(c, ys)}。${plainMonths(plan.months[c.year] ?? [], plan.monthPick[c.year]?.hard ?? [])}`));
    }
  } else {
    L.push('', '往后：', ...timeline.map((t) => `${t.label}：${t.facts}`));
  }
  if (!b.hour) L.push('', '他不知道自己几点生的，上面的只能看个大概。');
  return { system: WEALTH_SYSTEM, user: L.join('\n'), plan, timeline };
}
