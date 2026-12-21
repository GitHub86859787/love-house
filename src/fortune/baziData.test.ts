import { describe, expect, it } from 'vitest';
import { baziFromManual } from './chart';
import { baziDetailText, fixYearGanZhi, strengthOf, tenGod, yearGanZhi, zhiRelations } from './baziData';
import { daYunOf } from './dayun';
import { buildAskPrompt } from './askCore';

// 丁丑 庚戌 丙申 戊子，女命
const mp = { year: '丁丑', month: '庚戌', day: '丙申', hour: '戊子' };
const bazi = baziFromManual(mp);
const birth = { year: 1997, month: 10, day: 12, hour: 23, manualPillars: mp };
const today = new Date(2026, 11, 21);

describe('流年干支', () => {
  it('按年份算对', () => {
    expect(yearGanZhi(2026)).toBe('丙午');
    expect(yearGanZhi(2029)).toBe('己酉');
    expect(yearGanZhi(2030)).toBe('庚戌');
    expect(yearGanZhi(2033)).toBe('癸丑');
    expect(yearGanZhi(2034)).toBe('甲寅');
    expect(yearGanZhi(1997)).toBe('丁丑');
  });
});

describe('冲合刑害', () => {
  it('上次写错的几处：卯申不算害、申申不相冲；丑未相冲、卯辰相害', () => {
    expect(zhiRelations('卯', '申')).toEqual([]);
    expect(zhiRelations('申', '申')).toEqual([]);
    expect(zhiRelations('丑', '未')).toContain('相冲');
    expect(zhiRelations('卯', '辰')).toContain('相害');
    expect(zhiRelations('子', '丑')).toContain('六合（化土）');
    expect(zhiRelations('申', '子').join()).toContain('半合');
    expect(zhiRelations('午', '午')).toEqual(['自刑']);
  });
  it('十神', () => {
    expect(tenGod('丙', '庚')).toBe('偏财');
    expect(tenGod('丙', '辛')).toBe('正财');
    expect(tenGod('丙', '癸')).toBe('正官');
    expect(tenGod('丙', '戊')).toBe('食神');
    expect(tenGod('丙', '甲')).toBe('偏印');
    expect(tenGod('丙', '丁')).toBe('劫财');
  });
});

describe('五行力量与旺衰依据', () => {
  it('丙生戌月不得令，木为零，生扶日主的力量偏少', () => {
    const s = strengthOf(bazi);
    expect(s.deLing).toBe(false);
    expect(s.percent['木']).toBe(0);
    expect(s.supportPct).toBeLessThan(40);
    expect(s.deShi).toContain('年干丁');
  });
});

describe('命盘细节表', () => {
  it('一生：整张流年表、大运与原局关系都在；表里的年份干支是对的', () => {
    const dy = daYunOf(birth, 'female', today);
    const t = baziDetailText(bazi, { birthYear: 1997, dayun: dy, period: 'life', today });
    expect(t).toContain('2033 癸丑 37岁');
    expect(t).toContain('2027 丁未');
    expect(t).toMatch(/2027 丁未[^\n]*未与年支丑相冲/);
    expect(t).not.toContain('暗害');
    expect(t).toContain('日柱 丙申：天干丙（日主），地支申藏庚偏财、壬七杀、戊食神');
    const lines = t.split('\n').filter((l) => /^\d{4} /.test(l));
    expect(lines.length).toBeGreaterThan(60);
  });
  it('求签提示词带上命盘细节和新规矩', () => {
    const { user, system } = buildAskPrompt({ name: 'baby', birth, topic: 'wealth', period: 'life', gender: 'female' }, today);
    expect(user).toContain('命盘细节（程序已算好');
    expect(system).toMatch(/冲合刑害只说表里标出来的/);
    expect(system).toMatch(/不说放在谁身上都成立的话/);
    expect(system).toMatch(/全篇照这个说/);
  });
  it('看今年带流月，看这一周带流日', () => {
    const y = baziDetailText(bazi, { birthYear: 1997, dayun: null, period: 'year', today });
    expect(y).toContain('流月');
    const w = baziDetailText(bazi, { birthYear: 1997, dayun: null, period: 'week', today });
    expect(w.split('\n').filter((l) => /^\d+月\d+日周/.test(l)).length).toBe(7);
  });
});

describe('写完校对', () => {
  it('把年份和干支对不上的改对，对的不动', () => {
    expect(fixYearGanZhi('2033甲寅、2034乙卯印最旺')).toBe('2033癸丑、2034甲寅印最旺');
    expect(fixYearGanZhi('2029 己亥、2030 庚子两年')).toBe('2029 己酉、2030 庚戌两年');
    expect(fixYearGanZhi('甲寅年（2034）')).toBe('甲寅年（2034）');
    expect(fixYearGanZhi('乙卯年（2034）')).toBe('甲寅年（2034）');
    expect(fixYearGanZhi('2026 丙午年火旺')).toBe('2026 丙午年火旺');
  });
});

describe('专项看点', () => {
  it('财运：财星、食伤、比劫、财库位置，和引动年份', async () => {
    const { topicFocusText } = await import('./baziData');
    const dy = daYunOf(birth, 'female', today);
    const t = topicFocusText(bazi, 'wealth', { birthYear: 1997, dayun: dy, period: 'life', today, gender: 'female' });
    expect(t).toMatch(/财星（日主所克，钱）：[^\n]*月干庚偏财（透出）/);
    expect(t).toContain('日支申藏庚偏财（本气）');
    expect(t).toContain('财库（金的库在丑）：原局有丑');
    expect(t).toMatch(/2027 丁未：[^\n]*比劫当头/);
    expect(t).toMatch(/2030 庚戌：[^\n]*财星透干/);
    expect(t).not.toContain('桃花');
  });
  it('感情：女命配偶星看官杀，夫妻宫、桃花', async () => {
    const { topicFocusText } = await import('./baziData');
    const t = topicFocusText(bazi, 'love', { birthYear: 1997, dayun: null, period: 'year', today, gender: 'female' });
    expect(t).toContain('配偶星（女命看官杀，夫）');
    expect(t).toContain('夫妻宫：日支申');
    expect(t).toContain('咸池桃花');
    expect(t).not.toContain('财库');
  });
  it('看一生·财运：开头两节是讲财的，不是泛泛的命局和性格；并要求只谈这一题', () => {
    const { user, system } = buildAskPrompt({ name: 'baby', birth, topic: 'wealth', period: 'life', gender: 'female' }, today);
    expect(user).toContain('「财富格局与层次：这辈子是什么级别的财」');
    expect(user).not.toContain('「性情底色与一生的主线」');
    expect(user).toContain('这一题的专项看点');
    expect(system).toMatch(/只谈这一题/);
  });
});

describe('财富层次', () => {
  it('财运看点里列出判断层次用的事实；一生财运第一节要求给出明确层次', async () => {
    const { topicFocusText } = await import('./baziData');
    const dy = daYunOf(birth, 'female', today);
    const t = topicFocusText(bazi, 'wealth', { birthYear: 1997, dayun: dy, period: 'life', today, gender: 'female' });
    expect(t).toContain('判断财富层次用的几样');
    expect(t).toContain('日主身弱');
    expect(t).toContain('财星透干 1 个');
    expect(t).toMatch(/一生大运里财运 4 星以上的有 \d 步/);
    expect(t).toMatch(/每年财运（/);
    const { user, system } = buildAskPrompt({ name: 'baby', birth, topic: 'wealth', period: 'life', gender: 'female' }, today);
    expect(user).toContain('「财富格局与层次：这辈子是什么级别的财」');
    expect(user).toContain('温饱、小康、小富、中富、大富');
    expect(system).toMatch(/summary 里要点明这辈子的财富层次/);
  });
});

describe('财富参考档', () => {
  it('不同的盘落在不同的档，不会全挤在小富', async () => {
    const { wealthTierScore } = await import('./baziData');
    const charts = [
      { year: '丁丑', month: '庚戌', day: '丙申', hour: '戊子' },
      { year: '甲寅', month: '丙寅', day: '甲寅', hour: '丙寅' }, // 木旺无财
      { year: '戊辰', month: '丙辰', day: '甲寅', hour: '戊辰' }, // 财多有根
      { year: '庚申', month: '甲申', day: '甲申', hour: '庚午' }, // 官杀重身弱
      { year: '癸亥', month: '乙卯', day: '丙午', hour: '辛卯' },
    ];
    const tiers = charts.map((c) => wealthTierScore(baziFromManual(c), null).tier);
    expect(new Set(tiers).size).toBeGreaterThanOrEqual(3);
    expect(wealthTierScore(baziFromManual(charts[1]), null).tier).toBe('温饱');
  });
  it('提示词不再用「小富偏上」当例子，并要求以参考档为准', () => {
    const { user } = buildAskPrompt({ name: 'baby', birth, topic: 'wealth', period: 'life', gender: 'female' }, today);
    expect(user).not.toContain('小富偏上');
    expect(user).toContain('以「程序参考档」为准');
    expect(user).toMatch(/程序参考档：(温饱|小康|小富|中富|大富)/);
  });
});

describe('格局提醒', () => {
  it('从财：日主无根、生扶极少，按从财论，不按财多身弱扣分', async () => {
    const { patternFlags, wealthTierScore, yongShen } = await import('./baziData');
    // 甲木日主生于戌月，四柱土为主，地支无木无水
    const b = baziFromManual({ year: '戊戌', month: '戊戌', day: '甲戌', hour: '己巳' });
    const pf = patternFlags(b);
    expect(pf.cong ?? '').toMatch(/^从财倾向/);
    const ws = wealthTierScore(b, null);
    expect(ws.items.join()).toContain('从财倾向');
    expect(ws.items.join()).not.toContain('财多身弱');
    expect(yongShen(b).yong).toEqual(['土']);
    expect(yongShen(b).caiRole).toBe('喜');
  });
  it('调候：冬生缺火要标出来', async () => {
    const { patternFlags } = await import('./baziData');
    const b = baziFromManual({ year: '壬子', month: '壬子', day: '癸亥', hour: '庚申' });
    expect(patternFlags(b).tiaohou ?? '').toMatch(/调候急需火/);
  });
  it('财星受破：财星被冲、被合', async () => {
    const { patternFlags } = await import('./baziData');
    // 丙日主，申金财被寅冲；庚财被乙合
    const b = baziFromManual({ year: '乙卯', month: '庚寅', day: '丙申', hour: '戊子' });
    const d = patternFlags(b).caiDamage.join();
    expect(d).toContain('被年干乙合住');
    expect(d).toContain('月支寅与日支申相冲，财星受冲');
    expect(d).not.toContain('受日干');
  });
  it('普通盘写「普通格局」，命盘细节里有格局提醒', () => {
    const t = baziDetailText(bazi, { birthYear: 1997, dayun: null, period: 'year', today });
    expect(t).toContain('格局提醒：普通格局');
  });
});

describe('喜用神', () => {
  it('水一气独旺按专旺论，不硬套调候', async () => {
    const { yongShen } = await import('./baziData');
    const ys = yongShen(baziFromManual({ year: '壬子', month: '壬子', day: '癸亥', hour: '庚申' }));
    expect(ys.state).toBe('专旺');
    expect(ys.yong).toEqual(['水']);
  });
  it('冬生缺火：调候先取火', async () => {
    const { yongShen } = await import('./baziData');
    const ys = yongShen(baziFromManual({ year: '辛丑', month: '庚子', day: '甲寅', hour: '乙亥' }));
    expect(ys.yong[0]).toBe('火');
    expect(ys.method).toMatch(/调候为先/);
    expect(ys.ji).not.toContain('火');
  });
  it('身旺比劫多、官杀有力：用官杀，忌比劫印', async () => {
    const { yongShen } = await import('./baziData');
    const ys = yongShen(baziFromManual({ year: '庚寅', month: '戊寅', day: '甲寅', hour: '丙寅' }));
    expect(ys.state).toBe('身强');
    expect(ys.yong[0]).toBe('金');
    expect(ys.ji).toContain('木');
  });
  it('身弱官杀重：用印化杀', async () => {
    const { yongShen } = await import('./baziData');
    const ys = yongShen(baziFromManual({ year: '庚申', month: '甲申', day: '甲申', hour: '庚午' }));
    expect(ys.state).toBe('身弱');
    expect(ys.yong[0]).toBe('水');
    expect(ys.ji[0]).toBe('金');
  });
  it('财为忌时，财星年份星级不高；财为喜时，财星年份加星', async () => {
    const { yongShen, wealthReading } = await import('./baziData');
    const b = baziFromManual({ year: '甲寅', month: '丙寅', day: '甲寅', hour: '丙寅' });
    const ys = yongShen(b);
    expect(ys.caiRole).not.toBe('忌');
    const r = wealthReading('戊辰', b, ys);
    expect(r.stars).toBeGreaterThanOrEqual(3);
  });
  it('命盘细节里写明喜用神，大运和流年标顺逆', () => {
    const { user } = buildAskPrompt({ name: 'baby', birth, topic: 'wealth', period: 'life', gender: 'female' }, today);
    expect(user).toContain('喜用神（程序按');
    expect(user).toMatch(/对这张盘(大顺|顺|平|逆|大逆)/);
    expect(user).toMatch(/财运参考 \d 星/);
  });
});
