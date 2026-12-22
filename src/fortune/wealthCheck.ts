/**
 * 财运的校验层：模型写完，代码核对，不靠模型自查。
 * 星级、label、方位等直接用代码的值覆盖；文字里写错的关系、禁用词、乱用「最」、漏写年份，标出来让那几节重写。
 */
import { CHONG, GAN_CHONG, GAN_HE, HAI, HE6, SANHE, XING, pairKey } from './baziData';
import type { AskResult } from './askCore';
import { leaksIn, plainRating } from './wealthPlain';
import type { AspectRating } from './wealthCards';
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
  [/上半年|下半年/, '用了「上半年 / 下半年」，要按流月说'],
  [/第一次|头一回|唯一|一辈子最|这辈子最|一生中最/, '用了「第一次 / 唯一 / 一辈子最」'],
  [/小富|中富|大富|温饱|小康/, '写了财富档次'],
  [/\d+(?:\.\d+)?\s*(?:万|千)\s*元?|\d{3,}\s*元/, '写了具体金额'],
  [/先说结论|白话说|盘上看/, '用了套话开头，换个自然的说法'],
  [/星座|灵数|生命数字/, '混进了八字以外的体系'],
  [/程序|系统|模型|数据/, '提到了程序 / 系统 / 模型 / 数据'],
];

export interface SectionIssue {
  index: number;
  title: string;
  problems: string[];
}

/** 逐节核对；返回有问题的小节 */
export function checkWealth(r: AskResult, w: WealthPromptOut): SectionIssue[] {
  const P = w.plan.picks;
  const PP = w.plan.past;
  const marked: Record<string, number[]> = {
    变动最大: [P.shakiest?.year, PP.shakiest?.year].filter((y): y is number => Boolean(y)),
    最难: [P.hardest?.year].filter((y): y is number => Boolean(y)),
    最顺: [P.smoothest?.year, PP.smoothest?.year].filter((y): y is number => Boolean(y)),
  };
  const issues: SectionIssue[] = [];
  r.sections.forEach((s, i) => {
    const problems: string[] = [];
    const text = s.body;
    const bad = badRelations(text);
    if (bad.length) problems.push(`这些关系写错了（盘上没有这种关系）：${bad.join('、')}`);
    const leaks = leaksIn(text);
    if (leaks.length) problems.push(`有命理术语或打分（${leaks.join('、')}），删掉，直接用大白话说意思`);
    for (const [re, why] of FORBIDDEN) if (re.test(text)) problems.push(why);
    for (const sentence of text.split(/[。！？\n]/)) {
      for (const [word, year] of Object.entries(marked)) {
        if (!sentence.includes(word)) continue;
        const years: string[] = sentence.match(/(?:19|20|21)\d{2}/g) ?? [];
        if (years.length && !years.some((y) => year.includes(Number(y)))) problems.push(`「${word}」只能用在 ${year.join(' / ') || '标出的'} 年上：${sentence.slice(0, 30)}`);
      }
    }
    const plan = w.sectionPlan[i];
    if (plan?.mustYear && !text.includes(String(plan.mustYear))) problems.push(`这一节没写到 ${plan.mustYear} 年`);
    if (problems.length) issues.push({ index: i, title: s.title, problems: [...new Set(problems)] });
  });
  return issues;
}

/** 一句话点评里漏了术语，就换成代码写好的大白话 */
function cleanNote(note: string | undefined, x: AspectRating): string {
  return note && !leaksIn(note).length ? note : plainRating(x).replace(/^.*?。(?=.)/, '');
}

/** 星级、label、各方面、开运这些由代码定的值，直接盖上去 */
export function applyWealthOverrides(r: AskResult, w: WealthPromptOut): AskResult {
  const plan = w.plan;
  const ratings = plan.ratings.map((x, i) => ({ aspect: x.aspect, stars: x.stars, note: cleanNote(r.ratings[i]?.note, x) }));
  const timeline = w.timeline.map((t, i) => ({ label: t.label, stars: t.stars, text: r.timeline[i]?.text ?? '' }));
  const sections = r.sections.length === w.sectionPlan.length ? r.sections.map((s, i) => ({ ...s, title: w.sectionPlan[i].title })) : r.sections;
  return {
    ...r,
    overallStars: plan.overallStars,
    ratings,
    timeline,
    sections,
    // 给本人看的签不列依据，全是术语
    basis: [],
    lucky: { ...r.lucky, colors: plan.lucky.colors, numbers: plan.lucky.numbers, direction: plan.lucky.direction },
  };
}

/** 走势里漏了术语的，从 1000 起编号，和小节一起返修 */
export const TIMELINE_BASE = 1000;
export function checkTimeline(r: AskResult): SectionIssue[] {
  return r.timeline.flatMap((t, i) => {
    const leaks = leaksIn(t.text);
    return leaks.length ? [{ index: TIMELINE_BASE + i, title: t.label, problems: [`有命理术语或打分（${leaks.join('、')}），删掉，直接用大白话说意思`] }] : [];
  });
}
