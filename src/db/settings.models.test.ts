import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, migrateModels } from './settings';

describe('模型设置迁移', () => {
  it('旧默认存下的 Opus 5 换成默认模型，只换一次', () => {
    const s = migrateModels({ ...DEFAULT_SETTINGS, fortuneModel: 'claude-opus-5', fortuneModelCheap: undefined });
    expect(s.fortuneModel).toBe('claude-sonnet-5-5');
    expect(s.fortuneModelCheap).toBe(true);
  });
  it('换过之后用户再选 Opus 就保留', () => {
    const s = migrateModels({ ...DEFAULT_SETTINGS, fortuneModel: 'claude-opus-5', fortuneModelCheap: true });
    expect(s.fortuneModel).toBe('claude-opus-5');
  });
  it('下架的旧 id 换成新模型', () => {
    const s = migrateModels({ ...DEFAULT_SETTINGS, aiModel: 'claude-haiku-4-5', fortuneModel: 'claude-sonnet-5', fortuneModelCheap: true });
    expect(s.aiModel).toBe('claude-haiku-5-5');
    expect(s.fortuneModel).toBe('claude-sonnet-5-5');
  });
});
