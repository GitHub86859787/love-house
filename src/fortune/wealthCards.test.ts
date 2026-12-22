import { describe, expect, it } from 'vitest';
import { baziFromManual } from './chart';
import { yongShen } from './baziData';
import type { DaYunInfo } from './dayun';
import { buildWealthPlan, factsOf, pickMonths, monthCards } from './wealthCards';
import { buildWealthPrompt } from './wealthPrompt';
import { applyWealthOverrides, badRelations, checkWealth } from './wealthCheck';
import { leaksIn } from './wealthPlain';
import type { AskResult } from './askCore';

// 虚构的盘：乙亥 庚辰 己巳 己巳，身强，用木喜水金，财为喜
const b = baziFromManual({ year: '乙亥', month: '庚辰', day: '己巳', hour: '己巳' });
const ys = yongShen(b);
const natal = [
  { label: '年', gz: '乙亥' },
  { label: '月', gz: '庚辰' },
  { label: '日', gz: '己巳' },
  { label: '时', gz: '己巳' },
];
const step = (gz: string, a: number, y: number, current = false) => ({ ganZhi: gz, startAge: a, endAge: a + 9, startYear: y, endYear: y + 9, current });
const dy: DaYunInfo = {
  startText: '', startDate: '2004-07-28', forward: true, liuNian: [],
  steps: [step('辛巳', 10, 2004), step('壬午', 20, 2014), step('癸未', 30, 2024, true), step('甲申', 40, 2034), step('乙酉', 50, 2044), step('丙戌', 60, 2054), step('丁亥', 70, 2064), step('戊子', 80, 2074), step('己丑', 90, 2084)],
};
const BIRTH_YEAR = 1995;
const today = new Date(2026, 11, 21);

describe('事实层', () => {
  it('喜用：己土身强，用木喜水金，财为喜', () => {
    expect(ys.state).toBe('身强');
    expect(ys.yong).toEqual(['木']);
    expect(ys.xi).toEqual(['水', '金']);
    expect(ys.caiRole).toBe('喜');
  });
  it('庚寅年遇甲申运：三刑全、岁运天克地冲，动荡但有喜用撑着', () => {
    const f = factsOf('庚寅', b, ys, [...natal, { label: '大运', gz: '甲申' }]);
    expect(f.rels).toContain('寅巳申三刑全');
    expect(f.rels).toContain('寅冲大运支申');
    expect(f.rels).toContain('庚冲大运干甲');
    expect(f.rels).toContain('寅害日支巳');
    expect(f.rels).not.toContain('寅刑日支巳');
    expect(f.tkdc).toBe(true);
    expect(f.support).toBe(2);
    expect(f.supportOf).toBe(4);
    expect(f.shake).toBeGreaterThanOrEqual(5);
    expect(f.category).toBe('动荡，但撑得住');
  });
  it('丙午年遇壬子运：岁运天克地冲、支撑为 0，真难', () => {
    const f = factsOf('丙午', b, ys, [...natal, { label: '大运', gz: '壬子' }]);
    expect(f.tkdc).toBe(true);
    expect(f.support).toBe(0);
    expect(f.category).toBe('真难');
    expect(f.stars).toBe(1);
  });
  it('害、半合写明是哪一柱；财库被冲开要标出', () => {
    const f = factsOf('丙申', b, ys, natal);
    expect(f.rels).toContain('申害年支亥');
    expect(f.rels).toContain('申与月支辰半合水局');
    expect(factsOf('丙戌', b, ys, natal).kuOpened).toBe(true);
  });
});

describe('结论层', () => {
  const plan = buildWealthPlan(b, dy, BIRTH_YEAR, today);
  it('各方面星级按固定规则', () => {
    expect(plan.ratings.slice(0, 5).map((r) => r.stars)).toEqual([5, 4, 3, 4, 1]);
  });
  it('最晃、最难、最顺各只选一个，开库年不止一个', () => {
    expect(plan.picks.shakiest?.year).toBe(2034);
    expect(plan.picks.hardest?.year).toBe(2038);
    expect(plan.picks.smoothest?.year).toBe(2032);
    expect(plan.picks.kuYears).toEqual(expect.arrayContaining([2006, 2018, 2030]));
  });
  it('流月从立春起排十二个月，挑出难月和好月', () => {
    const ms = monthCards(2026, b, ys, dy);
    expect(ms.map((m) => m.gz)).toEqual(['庚寅', '辛卯', '壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑']);
    const p = pickMonths(ms);
    expect(p.hard[0]).toMatch(/^己亥月/);
    expect(p.good[0]).toMatch(/^辛卯到癸巳/);
  });
  it('方位、颜色照喜用给', () => {
    expect(plan.lucky.direction).toBe('东');
    expect(plan.lucky.colors).toEqual(['绿', '黑']);
  });
});

describe('写作层与校验层', () => {
  const w = buildWealthPrompt({ name: '小美', period: 'life', bazi: b, dayun: dy, birthYear: BIRTH_YEAR, today });
  it('给写作层的内容里没有一个术语，也没有加减分', () => {
    for (const period of ['life', 'year', 'month', 'week'] as const) {
      const x = buildWealthPrompt({ name: '小美', period, bazi: b, dayun: dy, birthYear: BIRTH_YEAR, today, pastCheck: true });
      expect(leaksIn(x.user)).toEqual([]);
    }
    expect(w.user).toMatch(/变动最大：2034年/);
    expect(w.user).toMatch(/最难：2038年/);
    expect(w.timeline).toHaveLength(9);
    // 十二月求签，从明年讲起
    expect(w.sectionPlan.filter((s) => s.mustYear).map((s) => s.title)).toEqual(['2027年', '2028年', '2029年']);
  });
  it('漏网的术语能抓出来，平常话不误伤', () => {
    expect(leaksIn('食伤透干，+1；3星；辰冲月支戌')).toEqual(expect.arrayContaining(['食伤', '透干', '+1', '3星']));
    expect(leaksIn('你自己未来几年，每月支出多少心里有数，平时干活别太拼，把钱交给自己子女也行。')).toEqual([]);
  });
  it('写错的关系能抓出来', () => {
    expect(badRelations('未冲丑，酉害戌，申亥相害，丁癸冲，卯戌合')).toEqual([]);
    expect(badRelations('酉害申，卯酉合，丙庚冲')).toEqual(['酉害申', '卯酉合', '丙庚冲']);
  });
  it('禁用词、乱用「最」、漏写年份都会被标出来；星级等由代码盖上', () => {
    const base: AskResult = {
      sign: '宜守', verse: ['a', 'b', 'c', 'd'], verseExplain: '', summary: '', overallStars: 5,
      ratings: w.plan.ratings.map((r) => ({ aspect: r.aspect, stars: 5, note: 'n' })),
      sections: w.sectionPlan.map((s) => ({ title: s.title, body: `${s.mustYear ?? ''}正常的话。` })),
      timeline: w.timeline.map(() => ({ label: 'x', stars: 5, text: 't' })),
      dos: [], donts: [], lucky: { colors: ['紫'], numbers: ['9'], direction: '西', item: '' }, basis: [],
    };
    expect(checkWealth(base, w)).toEqual([]);
    const i = w.sectionPlan.findIndex((s) => s.mustYear === 2027);
    const bad = { ...base, sections: base.sections.map((s, k) => (k === i ? { ...s, body: '上半年动，2031 年是最难的一年。' } : s)) };
    const issues = checkWealth(bad, w);
    expect(issues).toHaveLength(1);
    expect(issues[0].problems.join()).toMatch(/上半年/);
    expect(issues[0].problems.join()).toMatch(/最难/);
    expect(issues[0].problems.join()).toMatch(/没写到 2027/);
    const r = applyWealthOverrides(base, w);
    expect(r.ratings.map((x) => x.stars)).toEqual(w.plan.ratings.map((x) => x.stars));
    expect(r.timeline[2].label).toMatch(/^30–39岁/);
    expect(r.lucky.direction).toBe('东');
    expect(r.lucky.colors).toEqual(['绿', '黑']);
  });
});

describe('过去对照（可选）与行业', () => {
  const opts = { name: '小美', period: 'life' as const, bazi: b, dayun: dy, birthYear: BIRTH_YEAR, today };
  it('不勾就没有这一节；勾了放在最前面，并能用「过去变动最大」', () => {
    expect(buildWealthPrompt(opts).sectionPlan[0].title).not.toBe('先对对过去');
    const w = buildWealthPrompt({ ...opts, pastCheck: true, job: '做外贸' });
    expect(w.sectionPlan[0].title).toBe('先对对过去');
    expect(w.sectionPlan[0].mustYear).toBe(2019);
    expect(w.user).toContain('本人做的事：做外贸');
    const base: AskResult = {
      sign: '宜守', verse: ['a', 'b', 'c', 'd'], verseExplain: '', summary: '', overallStars: 5, ratings: [],
      sections: w.sectionPlan.map((s, i) => ({ title: s.title, body: i === 0 ? '2019 年是过去变动最大的一年。' : `${s.mustYear ?? ''}正常。` })),
      timeline: [], dos: [], donts: [], lucky: { colors: [], numbers: [], direction: '', item: '' }, basis: [],
    };
    expect(checkWealth(base, w)).toEqual([]);
  });
});
