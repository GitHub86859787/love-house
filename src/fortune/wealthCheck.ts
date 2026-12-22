/**
 * 财运的校验层：模型写完，代码核对，不靠模型自查。
 * 星级、label、方位等直接用代码的值覆盖；文字里有行话、说错或编出来的年份、金额，标出来让那几段重写。
 */
import { CHONG, GAN_CHONG, GAN_HE, HAI, HE6, SANHE, XING, pairKey } from './baziData';
import type { AskResult } from './askCore';
import { leaksIn, plainRating } from './wealthPlain';
import type { WealthPromptOut } from './wealthPrompt';

const Z = '[子丑寅卯辰巳午未申酉戌亥]';
const G = '[甲乙丙丁戊己庚辛壬癸]';
const LABEL = '(?:[年月日时]支|大运支|运支|流年支|流月支|流年|流月|大运)?';
const GLABEL = '(?:[年月日时]干|大运干|运干|流年干|流月干)?';
const RE_Z1 = new RegExp(`(${Z})(冲|合|刑|害)${LABEL}(${Z})`, 'g');
const RE_Z2 = new RegExp(`(${Z})(${Z})相?(冲|合|刑|害)`, 'g');
const RE_G1 = new RegExp(`(${G})(冲|合)${GLABEL}(${G})`, 'g');
const RE_G2 = new RegExp(`(${G})(${G})相?(冲|合)`, 'g');

function zhiOk(a: string, b: string, rel: string): boolean {
  const k = pairKey(a, b);
  if (rel === '冲') return CHONG.has(k);
  if (rel === '害') return HAI.has(k);
  if (rel === '刑') return a === b ? '辰午酉亥'.includes(a) : XING.has(k);
  return Boolean(HE6[k]) || SANHE.some(([set]) => set.includes(a) && set.includes(b) && a !== b);
}

function ganOk(a: string, b: string, rel: string): boolean {
  const k = pairKey(a, b);
  return rel === '冲' ? GAN_CHONG.has(k) : Boolean(GAN_HE[k]);
}

/** 文字里写到的冲合刑害，有没有写错的 */
export function badRelations(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(RE_Z1)) if (!zhiOk(m[1], m[3], m[2])) out.push(m[0]);
  for (const m of text.matchAll(RE_Z2)) if (!zhiOk(m[1], m[2], m[3])) out.push(m[0]);
  for (const m of text.matchAll(RE_G1)) if (!ganOk(m[1], m[3], m[2])) out.push(m[0]);
  for (const m of text.matchAll(RE_G2)) if (!ganOk(m[1], m[2], m[3])) out.push(m[0]);
  return [...new Set(out)];
}

const FORBIDDEN: [RegExp, string][] = [
  [/小富|中富|大富大贵|温饱线/, '写了财富档次'],
  [/\d+(?:\.\d+)?\s*(?:万|千)\s*[元块]?|\d{3,}\s*[元块]/, '写了具体金额'],
  [/星座|灵数|生命数字/, '混进了别的体系'],
  [/程序|系统|模型|数据/, '提到了程序 / 系统 / 模型 / 数据'],
];

export interface SectionIssue {
  index: number;
  title: string;
  problems: string[];
}

/** 不在小节里的两段，编号从这里起，和小节一起返修 */
export const SUMMARY_INDEX = 1000;
export const VERSE_INDEX = 1001;

function problemsIn(text: string, w: WealthPromptOut): string[] {
  const P = w.plan.picks;
  const PP = w.plan.past;
  const marked: Record<string, (number | undefined)[]> = {
    变动最大: [P.shakiest?.year, PP.shakiest?.year],
    最难: [P.hardest?.year],
    最顺: [P.smoothest?.year, PP.smoothest?.year],
  };
  const problems: string[] = [];
  const bad = badRelations(text);
  const leaks = leaksIn(text);
  if (bad.length || leaks.length) problems.push(`有行话或打分：${[...new Set([...leaks, ...bad])].join('、')}`);
  for (const [re, why] of FORBIDDEN) if (re.test(text)) problems.push(why);
  for (const sentence of text.split(/[。！？\n]/)) {
    const years = sentence.match(/(?:19|20|21)\d{2}(?=\s*年)/g) ?? [];
    for (const [word, right] of Object.entries(marked)) {
      if (sentence.includes(word) && years.length && !years.some((y) => right.includes(Number(y)))) problems.push(`「${word}」说错了年份：${sentence.slice(0, 30)}`);
    }
  }
  // 没给过的年份就是自己编的
  const given = new Set(w.user.match(/(?:19|20|21)\d{2}/g) ?? []);
  const made = (text.match(/(?:19|20|21)\d{2}(?=\s*年)/g) ?? []).filter((y) => !given.has(y));
  if (made.length) problems.push(`这些年份没看过，不能说：${[...new Set(made)].join('、')}`);
  return [...new Set(problems)];
}

/** 逐段核对；返回有问题的段落 */
export function checkWealth(r: AskResult, w: WealthPromptOut): SectionIssue[] {
  const all = [
    ...r.sections.map((s, index) => ({ index, title: s.title, text: `${s.title}\n${s.body}` })),
    { index: SUMMARY_INDEX, title: '一句话', text: r.summary },
    { index: VERSE_INDEX, title: '签诗白话', text: r.verseExplain },
  ];
  return all.flatMap(({ index, title, text }) => {
    const problems = problemsIn(text, w);
    return problems.length ? [{ index, title, problems }] : [];
  });
}

/** 星级、点评、走势、开运都由代码定，直接盖上去 */
export function applyWealthOverrides(r: AskResult, w: WealthPromptOut): AskResult {
  const { plan } = w;
  const best = plan.steps.filter((s) => s.step.current || s.step.startYear > (plan.steps.find((x) => x.step.current)?.step.startYear ?? 0)).sort((a, c) => c.stars - a.stars)[0];
  return {
    ...r,
    overallStars: plan.overallStars,
    ratings: plan.ratings.map((x, i) => ({ aspect: x.aspect, stars: x.stars, note: i === 5 ? (best ? `往后最有劲的是${best.step.startAge}–${best.step.endAge}岁，方位${plan.lucky.direction}` : `方位${plan.lucky.direction}`) : plainRating(x).replace(/^.*?。(?=.)/, '').replace(/长处：/g, '').replace(/短处：/g, '留心：') })),
    timeline: w.timeline.map((t) => ({ label: t.label, stars: t.stars, text: t.text })),
    // 给本人看的签不列依据，全是行话
    basis: [],
    lucky: { ...r.lucky, colors: plan.lucky.colors, numbers: plan.lucky.numbers, direction: plan.lucky.direction },
  };
}
