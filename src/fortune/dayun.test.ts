import { describe, expect, it } from 'vitest';
import { daYunOf, daYunToText, ganZhiWuXing } from './dayun';
import { baziOf } from './chart';
import { askBlocker, buildAskPrompt, buildBodyParts, buildHeadPart, sectionPlan, topicDef } from './askCore';
import { daYunOf as dy } from './dayun';

const birth = { year: 1998, month: 3, day: 12, hour: 9, minute: 20 };
const today = new Date(2026, 11, 20);

describe('大运', () => {
  it('女命 1998 戊寅年（阳年）逆排；九步大运十年一步，标出现在这一步', () => {
    const d = daYunOf(birth, 'female', today)!;
    expect(d.forward).toBe(false);
    expect(d.steps.length).toBe(9);
    for (const s of d.steps) expect(s.endYear - s.startYear).toBe(9);
    const cur = d.steps.filter((s) => s.current);
    expect(cur.length).toBe(1);
    expect(cur[0].startYear).toBeLessThanOrEqual(2026);
    expect(cur[0].endYear).toBeGreaterThanOrEqual(2026);
    expect(d.liuNian.map((l) => l.year)).toEqual([2026, 2027, 2028]);
    expect(d.liuNian[0].ganZhi).toBe('丙午');
  });

  it('男命同一天顺排，和女命方向相反', () => {
    const m = daYunOf(birth, 'male', today)!;
    expect(m.forward).toBe(true);
    expect(m.steps[0].ganZhi).not.toBe(daYunOf(birth, 'female', today)!.steps[0].ganZhi);
  });

  it('没有年份、没有性别排不了', () => {
    expect(daYunOf({ month: 3, day: 12 }, 'male', today)).toBeNull();
    expect(daYunOf(birth, undefined, today)).toBeNull();
    expect(daYunOf({ month: 3, day: 12, manualPillars: { year: '戊寅', month: '乙卯', day: '甲子' } }, 'male', today)).toBeNull();
  });

  it('手填四柱也能排：手填和自动排一样时，结果和自动排对得上', () => {
    const auto = daYunOf(birth, 'female', today)!;
    const ec = baziOf({ ...birth }, true);
    const manual = daYunOf({ ...birth, manualPillars: { year: ec.year.gan + ec.year.zhi, month: ec.month.gan + ec.month.zhi, day: ec.day.gan + ec.day.zhi, hour: ec.hour ? ec.hour.gan + ec.hour.zhi : undefined } }, 'female', today)!;
    expect(manual.manual).toBe(true);
    expect(manual.forward).toBe(auto.forward);
    expect(manual.steps.map((x) => x.ganZhi)).toEqual(auto.steps.map((x) => x.ganZhi));
    expect(Math.abs(manual.steps[0].startYear - auto.steps[0].startYear)).toBeLessThanOrEqual(1);
    expect(manual.liuNian.map((l) => l.ganZhi)).toEqual(auto.liuNian.map((l) => l.ganZhi));
  });

  it('手填的月柱不一样时，大运跟着手填的月柱走', () => {
    const m = daYunOf({ ...birth, manualPillars: { year: '戊寅', month: '丙辰', day: '甲子' } }, 'male', today)!;
    expect(m.forward).toBe(true);
    expect(m.steps[0].ganZhi).toBe('丁巳');
    expect(m.steps[1].ganZhi).toBe('戊午');
    const f = daYunOf({ ...birth, manualPillars: { year: '戊寅', month: '丙辰', day: '甲子' } }, 'female', today)!;
    expect(f.steps[0].ganZhi).toBe('乙卯');
  });

  it('文字里有每一步的年龄和年份，干支五行对得上', () => {
    const d = daYunOf(birth, 'female', today)!;
    const t = daYunToText(d, 1998);
    expect(t).toContain('现在走的这一步');
    expect(t).toMatch(/\d+–\d+ 岁，\d{4}–\d{4} 年/);
    expect(ganZhiWuXing('甲寅')).toBe('木木');
    expect(ganZhiWuXing('丙午')).toBe('火火');
  });
});

describe('一生详批的提示词', () => {
  it('看一生：带大运、命局两节、每个方面、眼下这步大运、近三年流年，走势按大运逐步写', () => {
    const { user, dayun } = buildAskPrompt({ name: '小美', birth, topic: 'love', period: 'life', gender: 'female' }, today);
    expect(dayun).not.toBeNull();
    expect(user).toContain('「命局：日主与五行」');
    expect(user).toContain('「性情底色与一生的主线」');
    for (const a of topicDef('love').aspects) expect(user).toContain(`「${a.replace(/（.*?）/g, '')}」`);
    expect(user).toContain('「眼下这步大运」');
    expect(user).toContain('「2026 丙午年」');
    expect(user).toContain(`一共 ${dayun!.steps.length} 条`);
    expect(user).toContain('大运（逆排');
    expect(user).toContain('性别：女');
  });

  it('看今年也把大运带上，流年放在大运底下看', () => {
    const { user } = buildAskPrompt({ name: 'x', birth, topic: 'wealth', period: 'year', gender: 'male' }, today);
    expect(user).toContain('大运（顺排');
    expect(user).toContain('流年流月要放在现在这步大运底下看');
  });

  it('看一生缺年份或性别时说清原因', () => {
    expect(askBlocker({ month: 3, day: 12 }, 'life', 'male')).toMatch(/出生年份/);
    expect(askBlocker(birth, 'life', undefined)).toMatch(/性别/);
    expect(askBlocker(birth, 'life', 'female')).toBeNull();
    expect(askBlocker({ ...birth, manualPillars: { year: '戊寅', month: '乙卯', day: '甲子' } }, 'life', 'female')).toBeNull();
    expect(askBlocker({ month: 3, day: 12 }, 'month', undefined)).toBeNull();
  });
});

describe('拆成几路同时写', () => {
  const head = { sign: '花开', summary: '一句话', ratings: [{ aspect: '桃花', stars: 4, note: '旺' }] };
  it('签头只写签头字段，不写小节和走势', () => {
    const { part } = buildHeadPart({ name: '小美', birth, topic: 'love', period: 'life', gender: 'female' }, today);
    expect(part.user).toContain('这一次只写签头');
    expect(part.user).toContain(`一共 ${topicDef('love').aspects.length} 条`);
  });
  it('一生·全面详批：小节三节一组，所有小节都分到了，外加一路走势；签头结论带进每一路', () => {
    const input = { name: '小美', birth, topic: 'overall' as const, period: 'life' as const, gender: 'female' as const };
    const plan = sectionPlan(input, dy(birth, 'female', today));
    const { parts } = buildBodyParts(input, head, today);
    const sec = parts.filter((p) => p.kind === 'sections');
    expect(sec.every((p) => (p.titles?.length ?? 0) <= 3)).toBe(true);
    expect(sec.flatMap((p) => p.titles)).toEqual(plan.map((x) => x.title));
    expect(parts.filter((p) => p.kind === 'timeline').length).toBe(1);
    for (const p of parts) expect(p.user).toContain('签名「花开」');
    expect(parts.length).toBeGreaterThanOrEqual(5);
  });
  it('看这个月：四节一组，走势按周', () => {
    const { parts } = buildBodyParts({ name: 'x', birth, topic: 'wealth', period: 'month' }, head, today);
    expect(parts.filter((p) => p.kind === 'sections').every((p) => (p.titles?.length ?? 0) <= 4)).toBe(true);
    expect(parts.find((p) => p.kind === 'timeline')!.user).toContain('走势按「周」写，一共 4 个');
  });
});
