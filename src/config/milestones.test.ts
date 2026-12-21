import { describe, expect, it } from 'vitest';
import { MILESTONES, fullHeartTitle, milestoneFor } from './milestones';
import { RELATION_ORDER } from './relations';

describe('里程碑按关系换说法', () => {
  it('每种关系五档都有名字和文字，同一关系里名字不重复', () => {
    for (const r of RELATION_ORDER) {
      const titles = MILESTONES.map((m) => milestoneFor(m, r).title);
      expect(new Set(titles).size).toBe(5);
      for (const m of MILESTONES) expect(milestoneFor(m, r).description.length).toBeGreaterThan(5);
    }
  });

  it('家人不叫「初识」「挚友」，恋爱、同事也各有自己的叫法', () => {
    const fam = MILESTONES.map((m) => milestoneFor(m, 'family').title);
    expect(fam).not.toContain('初识');
    expect(fam).not.toContain('挚友');
    expect(milestoneFor(MILESTONES[4], 'romance').title).toBe('心上人');
    expect(milestoneFor(MILESTONES[0], 'colleague').title).toBe('共事');
    expect(milestoneFor(MILESTONES[0], 'friend').title).toBe('初识');
  });

  it('解锁的任务不变；满心称号按关系走', () => {
    for (const m of MILESTONES) expect(milestoneFor(m, 'family').unlocks).toEqual(m.unlocks);
    expect(fullHeartTitle('family')).toBe('至亲');
    expect(fullHeartTitle('friend')).toBe('挚友殿堂');
  });
});

describe('同学', () => {
  it('有同学这个关系，里程碑和满心称号都有', async () => {
    const { RELATIONS, RELATION_ORDER } = await import('./relations');
    expect(RELATIONS.classmate.label).toBe('同学');
    expect(RELATION_ORDER).toContain('classmate');
    expect(milestoneFor(MILESTONES[0], 'classmate').title).toBe('同窗');
    expect(fullHeartTitle('classmate')).toBe('同窗知己');
  });
});
