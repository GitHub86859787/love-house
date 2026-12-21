import { describe, expect, it } from 'vitest';
import { AI_MODELS } from '@/ai/client';
import { DEFAULT_SETTINGS, migrateModels } from './settings';

describe('模型设置迁移', () => {
  it('列表里没有 Opus', () => {
    expect(AI_MODELS.map((m) => m.id)).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5']);
  });
  it('存着的 Opus 5 一律换成 Sonnet 5.5', () => {
    expect(migrateModels({ ...DEFAULT_SETTINGS, fortuneModel: 'claude-opus-5' }).fortuneModel).toBe('claude-sonnet-5-5');
    expect(migrateModels({ ...DEFAULT_SETTINGS, aiModel: 'claude-opus-5' }).aiModel).toBe('claude-sonnet-5-5');
  });
  it('下架的旧 id 换成新模型，Haiku 5.5 保留', () => {
    const s = migrateModels({ ...DEFAULT_SETTINGS, aiModel: 'claude-haiku-4-5', fortuneModel: 'claude-haiku-5-5' });
    expect(s.aiModel).toBe('claude-haiku-5-5');
    expect(s.fortuneModel).toBe('claude-haiku-5-5');
  });
});
