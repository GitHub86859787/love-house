import { describe, expect, it } from 'vitest';
import { SHICHEN_OPTIONS, applyTrueSolar, birthToSolar, buildChart, dstMinutes, leapMonthOf } from './chart';

const day = (hour: number, minute?: number) => buildChart({ year: 2001, month: 9, day: 25, hour, minute }).bazi!.day;

describe('出生时间的几处边界', () => {
  it('子时分零点前后，日柱差一天', () => {
    const [late, early] = ['夜子', '子'].map((z) => SHICHEN_OPTIONS.find((o) => o.zhi === z)!.hour);
    expect(late).toBe(23);
    expect(early).toBe(0);
    expect(day(late)).toEqual(day(23, 40));
    expect(day(late)).not.toEqual(day(early));
  });
  it('夏令时只在 1986–1991 的大陆夏天、填了具体时间时扣一小时', () => {
    const b = { year: 1988, month: 7, day: 1, hour: 15, minute: 20 };
    expect(applyTrueSolar(b)).toMatchObject({ hour: 14, minute: 20 });
    expect(applyTrueSolar({ ...b, minute: undefined })).toBeNull();
    expect(applyTrueSolar({ ...b, year: 1992 })).toBeNull();
    expect(applyTrueSolar({ ...b, month: 12 })).toBeNull();
    const at = (name: string, lon: number, lat: number, tz = 8) => dstMinutes({ ...b, place: { name, lon, lat, tz } }, 1988, 7, 1);
    expect(at('北京', 116.4, 39.9)).toBe(60);
    expect(at('福州', 119.3, 26.1)).toBe(60);
    expect(at('台北', 121.5, 25)).toBe(0);
    expect(at('香港', 114.2, 22.3)).toBe(0);
    expect(at('东京', 139.7, 35.7, 9)).toBe(0);
  });
  it('闰月和平月换出不同的公历日', () => {
    expect(leapMonthOf(2001)).toBe(4);
    const l = { year: 2001, month: 4, day: 10, isLunar: true };
    expect(birthToSolar(l).toYmd()).toBe('2001-05-02');
    expect(birthToSolar({ ...l, isLeap: true }).toYmd()).toBe('2001-06-01');
    expect(birthToSolar({ ...l, year: 2002, isLeap: true }).toYmd()).toBe(birthToSolar({ ...l, year: 2002 }).toYmd());
  });
});
