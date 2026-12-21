import { describe, expect, it } from 'vitest';
import { CITIES, PROVINCES, provinceOf } from './cities';
import { birthFromDraft, draftFromBirth, EMPTY_BIRTH_DRAFT } from '@/features/persons/BirthSection';

describe('出生地', () => {
  it('按省份分组，四川有全部 21 个市州，经纬度在合理范围', () => {
    const sc = PROVINCES.find((p) => p.name === '四川')!;
    expect(sc.cities.length).toBe(21);
    expect(sc.cities.map((c) => c.name)).toEqual(expect.arrayContaining(['成都', '绵阳', '乐山', '宜宾', '西昌', '康定']));
    for (const p of PROVINCES) {
      if (p.name === '海外') continue;
      for (const c of p.cities) {
        expect(c.lon, c.name).toBeGreaterThan(73);
        expect(c.lon, c.name).toBeLessThan(136);
        expect(c.lat, c.name).toBeGreaterThan(3);
        expect(c.lat, c.name).toBeLessThan(54);
        expect(c.tz).toBe(8);
      }
    }
    expect(CITIES.length).toBeGreaterThan(300);
    expect(provinceOf('绵阳')).toBe('四川');
  });

  it('手动填写：存经纬度和时区，读回来还是手动填写', () => {
    const d = { ...EMPTY_BIRTH_DRAFT, bMonth: '5', bDay: '1', bYear: '1990', placeManual: true, placeManualName: '九寨沟县', placeLon: '103.9', placeLat: '33.3', placeTz: '8' };
    const b = birthFromDraft(d);
    expect(b && b !== 'invalid' && b.place).toEqual({ name: '九寨沟县', lon: 103.9, lat: 33.3, tz: 8 });
    const back = draftFromBirth(b as Exclude<typeof b, 'invalid' | undefined>);
    expect(back.placeManual).toBe(true);
    expect(back.placeLon).toBe('103.9');
    expect(birthFromDraft({ ...d, placeLon: '300' })).toBe('invalid');
  });

  it('选表里的城市：读回来选中省份和城市；老数据里存的城市名照样认得', () => {
    const b = birthFromDraft({ ...EMPTY_BIRTH_DRAFT, bMonth: '5', bDay: '1', placeProvince: '四川', placeName: '绵阳' });
    expect(b && b !== 'invalid' && b.place?.name).toBe('绵阳');
    const back = draftFromBirth({ month: 5, day: 1, place: { name: '北京', lon: 116.4, lat: 39.9, tz: 8 } });
    expect(back.placeProvince).toBe('北京');
    expect(back.placeName).toBe('北京');
    expect(back.placeManual).toBe(false);
  });
});
