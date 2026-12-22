import { describe, expect, it } from 'vitest';
import { AI_MODELS, friendlyError } from '@/ai/client';
import { DEFAULT_SETTINGS, migrateModels } from './settings';

describe('模型设置迁移', () => {
  it('只有 Sonnet 5.6', () => {
    expect(AI_MODELS.map((m) => m.id)).toEqual(['claude-sonnet-5-6']);
  });
  it('存着的 Opus 5 一律换成 Sonnet 5.6', () => {
    expect(migrateModels({ ...DEFAULT_SETTINGS, fortuneModel: 'claude-opus-5' }).fortuneModel).toBe('claude-sonnet-5-6');
    expect(migrateModels({ ...DEFAULT_SETTINGS, aiModel: 'claude-opus-5' }).aiModel).toBe('claude-sonnet-5-6');
  });
  it('存着的 Sonnet 5.5 自动换过来', () => {
    const s = migrateModels({ ...DEFAULT_SETTINGS, aiModel: 'claude-sonnet-5-5' as never, fortuneModel: 'claude-sonnet-5-5' as never });
    expect([s.aiModel, s.fortuneModel]).toEqual(['claude-sonnet-5-6', 'claude-sonnet-5-6']);
  });
  it('报错提示不带接口原文', () => {
    expect(friendlyError({ status: 400, message: 'claude-sonnet-5-6 does not support x' })).not.toMatch(/claude|sonnet/i);
  });
  it('其它旧 id 也换成 Sonnet 5.6', () => {
    const s = migrateModels({ ...DEFAULT_SETTINGS, aiModel: 'claude-haiku-4-5', fortuneModel: 'claude-haiku-5-5' });
    expect(s.aiModel).toBe('claude-sonnet-5-6');
    expect(s.fortuneModel).toBe('claude-sonnet-5-6');
  });
});
