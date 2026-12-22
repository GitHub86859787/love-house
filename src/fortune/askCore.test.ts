import { describe, expect, it } from 'vitest';
import { ASK_SYSTEM, ASK_TOPICS, QUESTION_MAX, buildAskPrompt, canAsk, topicDef, wrapText } from './askCore';

describe('帮 TA 看看 · 提示词', () => {
  it('财运、感情、健康放开，但只谈倾向：不报金额、不荐买卖、不断言婚恋结果、不预测疾病；寿命灾祸不碰', () => {
    expect(ASK_TOPICS.map((t) => t.key)).toEqual(expect.arrayContaining(['wealth', 'love', 'health', 'career', 'overall']));
    expect(ASK_SYSTEM).toMatch(/不报具体金额/);
    expect(ASK_SYSTEM).toMatch(/不推荐买卖任何具体的股票/);
    expect(ASK_SYSTEM).toMatch(/不断言会不会结婚、离婚、分手、复合/);
    expect(ASK_SYSTEM).toMatch(/不预测任何疾病、手术、意外、寿命/);
    expect(ASK_SYSTEM).toMatch(/去看医生/);
    expect(ASK_SYSTEM).toMatch(/不涉及寿命、灾祸、意外、官司/);
    expect(ASK_SYSTEM).toMatch(/不给负面人格标签/);
  });

  it('感情运逐项看桃花、正缘、异性缘、同性缘', () => {
    const a = topicDef('love').aspects.join('|');
    for (const k of ['桃花', '正缘', '异性缘', '同性缘']) expect(a).toContain(k);
  });

  it('用户消息列出每个方面，走势单位跟时段走；感情状态带上', () => {
    const { user } = buildAskPrompt({ name: '阿岚', birth: { month: 5, day: 1 }, topic: 'love', period: 'year', status: 'single' }, new Date(2026, 11, 20));
    for (const a of topicDef('love').aspects) expect(user).toContain(a);
    expect(user).toContain('走势按「月」写，一共 12 个');
    expect(user).toContain('目前单身');
    const w = buildAskPrompt({ name: 'x', birth: { month: 5, day: 1 }, topic: 'health', period: 'week' }).user;
    expect(w).toContain('走势按「天」写，一共 7 个');
  });

  it('写给本人看：用「你」称呼；替自己求时说明是自己', () => {
    expect(ASK_SYSTEM).toMatch(/用「你」称呼朋友/);
    const { user } = buildAskPrompt({ name: '我', birth: { month: 5, day: 1 }, topic: 'wealth', period: 'month', self: true });
    expect(user).toContain('替自己求一支签');
  });

  it('用户消息带日期、称呼、题目、时段、排盘；具体问题截到上限', () => {
    const today = new Date(2026, 11, 20);
    const long = '问'.repeat(QUESTION_MAX + 20);
    const { user, chart } = buildAskPrompt({ name: '小美', birth: { year: 1998, month: 3, day: 12 }, topic: 'career', period: 'month', question: long }, today);
    expect(user).toContain('2026年12月20日');
    expect(user).toContain('「小美」');
    expect(user).toContain('「事业」');
    expect(user).toContain('「这个月」');
    expect(user).toContain('星座：双鱼座');
    expect(user).toContain('问'.repeat(QUESTION_MAX));
    expect(user).not.toContain('问'.repeat(QUESTION_MAX + 1));
    expect(chart.level).toBeGreaterThanOrEqual(2);
  });

  it('只有月日也能看；没生日不能看', () => {
    expect(canAsk({ month: 5, day: 1 })).toBe(true);
    expect(canAsk(undefined)).toBe(false);
    expect(canAsk({ month: 0, day: 1 })).toBe(false);
  });
});

describe('签卡换行', () => {
  const measure = (t: string) => [...t].length * 10;
  it('按宽度切行，长文不丢字', () => {
    const s = '这段时间适合守成不适合冒进花钱宜紧不宜松';
    const lines = wrapText(s, 50, measure);
    expect(lines.every((l) => measure(l) <= 60)).toBe(true);
    expect(lines.join('')).toBe(s);
  });
  it('标点不落在行首', () => {
    const lines = wrapText('一二三四五，六七八九十。', 50, measure);
    expect(lines.some((l) => /^[，。]/.test(l))).toBe(false);
  });
  it('段末标点挤进上一行时不多出空行', () => {
    expect(wrapText('一二三四五。', 50, measure)).toEqual(['一二三四五。']);
  });
  it('换行符分段', () => {
    expect(wrapText('甲\n乙', 100, measure)).toEqual(['甲', '乙']);
  });
});

describe('复制全文', () => {
  it('签名、签诗、星级、每一节、大运、宜忌、开运都在，顺序和签卡一致', async () => {
    const { askToText } = await import('./askCore');
    const r = {
      sign: '花开', verse: ['一', '二', '三', '四'], verseExplain: '白话', summary: '一句话', overallStars: 4,
      ratings: [{ aspect: '桃花（旺不旺、从哪来）', stars: 3, note: '还行' }],
      sections: [{ title: '桃花', body: '正文A' }, { title: '正缘', body: '正文B' }],
      timeline: [{ label: '甲寅运 3–12 岁', stars: 2, text: '那十年' }],
      dos: ['多出门'], donts: ['别熬夜'], lucky: { colors: ['红'], numbers: ['8'], direction: '东南', item: '手链' }, basis: ['日主乙木'],
    };
    const t = askToText(r, { name: '小美', topic: 'love', period: 'life', date: new Date(2026, 11, 20) });
    for (const k of ['【花开】', '桃花 ★★★☆☆：还行', '■ 桃花', '正文B', '— 一生走势 —', '甲寅运 3–12 岁 ★★☆☆☆', '· 多出门', '幸运色：红', '依据：日主乙木', '2026.12.20']) expect(t).toContain(k);
    expect(t.indexOf('正文A')).toBeLessThan(t.indexOf('正文B'));
  });
});

describe('财运讲运，不预设职业', () => {
  it('方面里没有工资、副业、奖金；规矩里不许预设上班族', () => {
    const a = topicDef('wealth').aspects.join('|');
    for (const k of ['工资', '本职', '副业', '奖金']) expect(a).not.toContain(k);
    expect(a).toContain('财运的势头');
    expect(ASK_SYSTEM).toMatch(/不要预设这个人是上班的、做生意的还是学生/);
  });
});
