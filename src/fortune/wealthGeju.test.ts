import { describe, expect, it } from 'vitest';
import { baziFromManual } from './chart';
import { yongShen } from './baziData';
import { gejuOf, palaceOf } from './wealthGeju';

const chart = (y: string, m: string, d: string, h: string) => baziFromManual({ year: y, month: m, day: d, hour: h });

describe('格局', () => {
  it('月令本气透出取本气；有财有七杀', () => {
    const b = chart('庚寅', '戊寅', '甲寅', '丙寅');
    const g = gejuOf(b, yongShen(b));
    // 寅是甲的禄：按建禄论，透丙生戊财
    expect(g.name).toBe('建禄格');
    expect(g.helps).toContain('食伤生财');
    expect(g.level).not.toBe('格局不成');
  });
  it('食神格见财成食神生财；身弱算毛病', () => {
    const b = chart('辛酉', '戊戌', '丙子', '庚寅');
    const ys = yongShen(b);
    const g = gejuOf(b, ys);
    expect(g.name).toBe('食神生财格');
    expect(g.from).toMatch(/月令戌本气戊/);
    if (ys.state === '身弱' || ys.state === '偏弱') expect(g.level).toBe('格成但有病');
  });
  it('七杀格身弱、印不透，记一条毛病', () => {
    const b = chart('庚申', '甲申', '甲申', '庚午');
    const g = gejuOf(b, yongShen(b));
    expect(g.name).toMatch(/七杀|杀印/);
    expect(g.flaws.join()).toMatch(/杀重难化/);
    expect(g.level).toBe('格成但有病');
  });
  it('从格不按普通格局论', () => {
    const b = chart('戊戌', '戊戌', '甲戌', '己巳');
    const g = gejuOf(b, yongShen(b));
    expect(g.name).toBe('从财格');
    expect(g.earn).toMatch(/投资/);
  });
});

describe('宫位与做功', () => {
  it('财坐日支、链通且挨得近', () => {
    const b = chart('辛酉', '戊戌', '丙申', '庚子');
    const p = palaceOf(b);
    expect(p.cai.join()).toMatch(/日支（自己手里/);
    expect(p.notes.join()).toMatch(/财坐日支申/);
    expect(p.chain).toMatch(/链是通的/);
    expect(p.efficiency).toBe('高');
    // 换成寅时，寅冲申：财所在的支被冲，效率降一档
    const q = palaceOf(chart('辛酉', '戊戌', '丙申', '庚寅'));
    expect(q.notes.join()).toMatch(/被冲/);
    expect(q.efficiency).toBe('中');
  });
  it('没有财本气时链是断的', () => {
    const b = chart('庚申', '甲申', '甲申', '庚午');
    const p = palaceOf(b);
    expect(p.chain).toMatch(/断/);
    expect(p.efficiency).toBe('低');
  });
});

describe('建禄只认禄刃月', () => {
  it('己土生辰月不算建禄，取透出的乙木七杀', () => {
    const b = chart('乙亥', '庚辰', '己巳', '己巳');
    const g = gejuOf(b, yongShen(b));
    expect(g.from).toMatch(/月令辰中气乙/);
    expect(g.name).toMatch(/七杀|杀印/);
  });
});
