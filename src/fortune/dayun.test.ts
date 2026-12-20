import { describe, expect, it } from 'vitest';
import { daYunOf, daYunToText, ganZhiWuXing } from './dayun';
import { askBlocker, buildAskPrompt, topicDef } from './askCore';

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

  it('没有年份、没有性别、手填八字都排不了', () => {
    expect(daYunOf({ month: 3, day: 12 }, 'male', today)).toBeNull();
    expect(daYunOf(birth, undefined, today)).toBeNull();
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
    expect(askBlocker({ month: 3, day: 12 }, 'month', undefined)).toBeNull();
  });
});
