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
