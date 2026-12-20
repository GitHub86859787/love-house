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
    expect(milestoneFor(MILESTONES[4], 'romance').title).toBe('认定彼此');
    expect(milestoneFor(MILESTONES[0], 'colleague').title).toBe('说得上话的同事');
    expect(milestoneFor(MILESTONES[0], 'friend').title).toBe('说得上话');
    expect(milestoneFor(MILESTONES[0], 'family', '外婆').description).toContain('外婆');
  });

  it('解锁的任务不变；满心称号按关系走', () => {
    for (const m of MILESTONES) expect(milestoneFor(m, 'family').unlocks).toEqual(m.unlocks);
    expect(fullHeartTitle('family')).toBe('最亲的人');
    expect(fullHeartTitle('friend')).toBe('挚友');
  });
});
