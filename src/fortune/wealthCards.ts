/**
 * 财运：事实层 + 结论层，全部在代码里算完。
 * 模型只拿到「结论卡」，负责把结论写成大白话；星级、类别、喜用、方位、最晃最难最顺都由这里定死。
 *
 * 规则（固定，同一张盘每次结果一样）：
 * - 晃（动荡）：冲 2；三刑全 2；其它刑 1；害 1；天干冲日主 2、冲其它干 1；岁运天克地冲再加 2；伏吟 1。
 * - 支撑：干支里（天干 + 地支藏干）喜用五行占几个，如「3/4」。
 * - 财显：财透干、财坐支（本气）、食伤生财、财库被引动。
 * - 星级：基础 3；有财显 +1；支撑 ≥2 +1、为 0 −1；晃 3–4 −1、≥5 −2；限 1–5。
 */
import { Solar } from 'lunar-typescript';
import type { BaziInfo, Pillar, WuXing } from './chart';
import type { DaYunInfo, DaYunStep } from './dayun';
import { gejuOf, palaceOf, type GejuCard, type PalaceCard } from './wealthGeju';
import { CHONG, CTRL, GAN_CHONG, GAN_HE, GEN, HAI, HE6, KU, SANHE, XING, ZHI_HIDE, pairKey, strengthOf, tenGod, wxOfGan, yearGanZhi, yongShen, type YongShen } from './baziData';

const SANXING_SETS = ['丑戌未', '寅巳申'];
const WX_DIR: Record<WuXing, string> = { 木: '东', 火: '南', 土: '中（本地、居中）', 金: '西', 水: '北' };
const WX_COLOR: Record<WuXing, string> = { 木: '绿', 火: '红', 土: '黄', 金: '白', 水: '黑' };
const WX_NUM: Record<WuXing, string[]> = { 木: ['3', '8'], 火: ['2', '7'], 土: ['5', '0'], 金: ['4', '9'], 水: ['1', '6'] };
/** 各月建大致从哪天起（按「节」，年年差一两天，所以写「约」） */
const MONTH_START: Record<string, string> = { 寅: '2/4', 卯: '3/6', 辰: '4/5', 巳: '5/6', 午: '6/6', 未: '7/7', 申: '8/8', 酉: '9/8', 戌: '10/8', 亥: '11/7', 子: '12/7', 丑: '1/6' };
const NEXT_ZHI = (z: string) => '子丑寅卯辰巳午未申酉戌亥'['子丑寅卯辰巳午未申酉戌亥'.indexOf(z) + 1] ?? '子';

interface Target {
  label: string;
  gz: string;
}

export interface Facts {
  gz: string;
  /** 和原局、大运（、流年）的全部关系，已写成短句 */
  rels: string[];
  shake: number;
  support: number;
  supportOf: number;
  caiXian: string[];
  /** 岁运天克地冲 */
  tkdc: boolean;
  /** 冲 / 刑 开了财库 */
  kuOpened: boolean;
  /** 比劫当头 */
  biJie: boolean;
  fuyin: string[];
  stars: number;
  category: string;
  conclusions: string[];
}

function natalTargets(b: BaziInfo): Target[] {
  const out: Target[] = [
    { label: '年', gz: b.year.gan + b.year.zhi },
    { label: '月', gz: b.month.gan + b.month.zhi },
    { label: '日', gz: b.day.gan + b.day.zhi },
  ];
  if (b.hour) out.push({ label: '时', gz: b.hour.gan + b.hour.zhi });
  return out;
}

/** 一个干支对着若干目标算全部事实 */
export function factsOf(gz: string, b: BaziInfo, ys: YongShen, targets: Target[]): Facts {
  const dg = b.day.gan;
  const dm = wxOfGan(dg);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const g = gz[0];
  const z = gz[1];
  const rels: string[] = [];
  let shake = 0;
  const fuyin: string[] = [];
  // 三刑全：所有目标地支 + 这一支凑齐三个字，且这一支是其中之一
  const allZhi = new Set([z, ...targets.map((t) => t.gz[1])]);
  const quan = SANXING_SETS.find((set) => set.includes(z) && [...set].every((c) => allZhi.has(c)));
  if (quan) {
    rels.push(`${[...quan].join('')}三刑全`);
    shake += 2;
  }
  for (const t of targets) {
    const tz = t.gz[1];
    const tg = t.gz[0];
    if (t.gz === gz) {
      fuyin.push(`伏吟${t.label}`);
      rels.push(`${gz}伏吟${t.label}柱`);
      shake += 1;
    }
    const k = pairKey(z, tz);
    if (z !== tz) {
      if (CHONG.has(k)) { rels.push(`${z}冲${t.label}支${tz}`); shake += 2; }
      if (HE6[k]) rels.push(`${z}合${t.label}支${tz}（化${HE6[k]}）`);
      for (const [set, wx] of SANHE) if (set.includes(z) && set.includes(tz)) rels.push(`${z}与${t.label}支${tz}半合${wx}局`);
      if (XING.has(k) && !(quan && quan.includes(z) && quan.includes(tz))) { rels.push(`${z}刑${t.label}支${tz}`); shake += 1; }
      if (HAI.has(k)) { rels.push(`${z}害${t.label}支${tz}`); shake += 1; }
    } else if ('辰午酉亥'.includes(z) && t.gz !== gz) {
      rels.push(`${z}${tz}自刑（${t.label}支）`);
      shake += 1;
    }
    if (g !== tg) {
      const gk = pairKey(g, tg);
      if (GAN_CHONG.has(gk)) {
        rels.push(`${g}冲${t.label}干${tg}`);
        shake += t.label === '日' ? 2 : 1;
      }
      if (GAN_HE[gk]) rels.push(`${g}合${t.label}干${tg}（化${GAN_HE[gk]}）`);
    }
  }
  const yun = targets.find((t) => t.label === '大运');
  const tkdc = Boolean(yun && GAN_CHONG.has(pairKey(g, yun.gz[0])) && CHONG.has(pairKey(z, yun.gz[1])));
  if (tkdc) { rels.push('岁运天克地冲'); shake += 2; }

  const hide = ZHI_HIDE[z];
  const good = (w: WuXing) => ys.yong.includes(w) || ys.xi.includes(w);
  const support = [wxOfGan(g), ...hide.map(wxOfGan)].filter(good).length;
  const supportOf = 1 + hide.length;

  const caiXian: string[] = [];
  const tg = tenGod(dg, g);
  const tz = tenGod(dg, hide[0]);
  if (wxOfGan(g) === caiWx) caiXian.push(`${g}${tg}透干`);
  if (wxOfGan(hide[0]) === caiWx) caiXian.push(`${z}坐${tz}`);
  const natalHasCai = [b.year, b.month, b.hour].some((p) => p && wxOfGan(p.gan) === caiWx) || [b.year, b.month, b.day, b.hour].some((p) => p && ZHI_HIDE[p.zhi].some((h) => wxOfGan(h) === caiWx));
  if ((wxOfGan(g) === shiWx || wxOfGan(hide[0]) === shiWx) && (natalHasCai || caiXian.length)) caiXian.push('食伤生财');
  const ku = KU[caiWx];
  const natalZhi = [b.year.zhi, b.month.zhi, b.day.zhi, b.hour?.zhi].filter(Boolean) as string[];
  let kuOpened = false;
  for (const k of ku) {
    if (natalZhi.includes(k) && (CHONG.has(pairKey(z, k)) || XING.has(pairKey(z, k)) || (quan?.includes(k) ?? false))) {
      caiXian.push(`财库${k}被${CHONG.has(pairKey(z, k)) ? '冲' : '刑'}开`);
      kuOpened = true;
    } else if (z === k) caiXian.push(`财库${k}到`);
  }
  const biJie = wxOfGan(g) === dm || wxOfGan(hide[0]) === dm;

  let stars = 3;
  if (caiXian.length) stars += 1;
  if (support >= 2) stars += 1;
  else if (support === 0) stars -= 1;
  if (shake >= 5) stars -= 2;
  else if (shake >= 3) stars -= 1;
  stars = Math.max(1, Math.min(5, stars));

  const has = caiXian.length > 0;
  const category =
    shake >= 3 && support === 0 ? '真难'
    : shake >= 5 && support >= 2 ? '动荡，但撑得住'
    : has && support === 0 ? '机会多但人累'
    : has && support >= 2 && shake <= 1 ? '顺，接得住'
    : shake >= 3 ? '偏动荡'
    : has ? '有财机'
    : support >= 2 ? '平稳'
    : '平淡';

  const conclusions: string[] = [];
  if (tkdc) conclusions.push('岁运天克地冲：这一年变动最大');
  if (kuOpened) conclusions.push('财库被冲开：钱的进出变大，不等于进财');
  if (has && support === 0) conclusions.push('机会多但人累，量要控制');
  if (has && support >= 2 && shake <= 1) conclusions.push('财来得顺，也接得住');
  if (shake >= 3 && support === 0) conclusions.push('撑的力量不够，宜守不宜攻');
  if (shake >= 5 && support >= 2) conclusions.push('动得厉害，但有喜用撑着，扛得住');
  if (biJie) conclusions.push('比劫当头：防分财（只在「合伙与借贷」里展开）');
  return { gz, rels, shake, support, supportOf, caiXian, tkdc, kuOpened, biJie, fuyin, stars, category, conclusions };
}

export interface YearCard extends Facts {
  year: number;
  age: number;
  step?: string;
  similar: number[];
}

export interface MonthCard extends Facts {
  label: string;
}

export interface StepCard extends Facts {
  step: DaYunStep;
}

export interface AspectRating {
  aspect: string;
  stars: number;
  why: string[];
}

export interface WealthPlan {
  ys: YongShen;
  structure: string[];
  steps: StepCard[];
  years: YearCard[];
  /** 未来三年（含今年）的卡 */
  focusYears: YearCard[];
  months: Record<number, MonthCard[]>;
  monthPick: Record<number, { hard: string[]; good: string[] }>;
  ratings: AspectRating[];
  overallStars: number;
  picks: { shakiest?: YearCard; hardest?: YearCard; smoothest?: YearCard; kuYears: number[] };
  /** 过去对照：成年以后已经过去的年份里，最晃、最顺、财库被冲开的 */
  past: { shakiest?: YearCard; smoothest?: YearCard; ku: YearCard[] };
  geju: GejuCard;
  palace: PalaceCard;
  lucky: { colors: string[]; numbers: string[]; direction: string };
}

function stepOfYear(dy: DaYunInfo | null, y: number): DaYunStep | undefined {
  return dy?.steps.find((s) => y >= s.startYear && y <= s.endYear);
}

export function yearCard(y: number, b: BaziInfo, ys: YongShen, dy: DaYunInfo | null, birthYear: number): YearCard {
  const step = stepOfYear(dy, y);
  const targets = natalTargets(b);
  if (step) targets.push({ label: '大运', gz: step.ganZhi });
  const gz = yearGanZhi(y);
  return { ...factsOf(gz, b, ys, targets), year: y, age: y - birthYear + 1, step: step?.ganZhi, similar: [] };
}

/** 一个流年的十二个流月（立春起），对着原局 + 大运 + 流年算 */
export function monthCards(y: number, b: BaziInfo, ys: YongShen, dy: DaYunInfo | null): MonthCard[] {
  const yearGz = yearGanZhi(y);
  const out: MonthCard[] = [];
  for (let k = 0; k < 12; k++) {
    const d = new Date(y, 1 + k, 20);
    const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getMonthInGanZhiExact();
    const step = stepOfYear(dy, d.getFullYear()) ?? stepOfYear(dy, y);
    const targets = natalTargets(b);
    if (step) targets.push({ label: '大运', gz: step.ganZhi });
    targets.push({ label: '流年', gz: yearGz });
    const f = factsOf(gz, b, ys, targets);
    // 流月合住流年的冲：这个月反而好用
    const yz = yearGz[1];
    const yearHasChong = natalTargets(b).some((t) => CHONG.has(pairKey(yz, t.gz[1]))) || Boolean(step && CHONG.has(pairKey(yz, step.ganZhi[1])));
    const heYear = gz[1] !== yz && (Boolean(HE6[pairKey(gz[1], yz)]) || SANHE.some(([set]) => set.includes(gz[1]) && set.includes(yz)));
    if (yearHasChong && heYear) {
      f.conclusions.push(`${gz[1]}合住流年${yz}，把这一年的冲缓一缓`);
      f.shake = Math.max(0, f.shake - 2);
    }
    out.push({ ...f, label: `${gz}月（约 ${MONTH_START[gz[1]]}–${MONTH_START[NEXT_ZHI(gz[1])]}）` });
  }
  return out;
}

/** 挑出最难的两个月、好用的几个月（相邻的连成一段） */
export function pickMonths(ms: MonthCard[]): { hard: string[]; good: string[] } {
  const hardScore = (m: MonthCard) => (m.fuyin.some((x) => x.includes('流年')) ? 100 : 0) + m.shake * 2 - m.support - (m.stars - 3) * 3;
  const hard = [...ms].map((m, i) => ({ m, i })).sort((a, c) => hardScore(c.m) - hardScore(a.m) || a.i - c.i).slice(0, 2).filter((x) => x.m.stars <= 3).sort((a, c) => a.i - c.i);
  const hardIdx = new Set(hard.map((x) => x.i));
  const goodIdx = ms.map((m, i) => ({ m, i })).filter(({ m, i }) => !hardIdx.has(i) && m.stars >= 4 && m.shake <= 2).map((x) => x.i);
  const good: string[] = [];
  for (let k = 0; k < goodIdx.length; k++) {
    let e = k;
    while (e + 1 < goodIdx.length && goodIdx[e + 1] === goodIdx[e] + 1) e++;
    const a = ms[goodIdx[k]], c = ms[goodIdx[e]];
    good.push(k === e ? a.label : `${a.gz}到${c.gz}（约 ${a.label.match(/约 ([\d/]+)/)?.[1]}–${c.label.match(/–([\d/]+)）/)?.[1]}）`);
    k = e;
  }
  return { hard: hard.map((x) => x.m.label), good };
}

function aspectRatings(b: BaziInfo, ys: YongShen, steps: StepCard[], thisYear: number): AspectRating[] {
  const dg = b.day.gan;
  const dm = wxOfGan(dg);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const st = strengthOf(b);
  const ps = [b.year, b.month, b.day, b.hour].filter(Boolean) as Pillar[];
  const touGans = [b.year, b.month, b.hour].filter(Boolean).map((p) => (p as Pillar).gan);
  const weak = ys.state === '身弱' || ys.state === '偏弱';
  const tou = (god: string) => touGans.some((gg) => tenGod(dg, gg) === god);
  const mainRoot = (god: string) => ps.some((p) => tenGod(dg, ZHI_HIDE[p.zhi][0]) === god);
  const caiRoot = ps.some((p) => wxOfGan(ZHI_HIDE[p.zhi][0]) === caiWx);
  const ku = KU[caiWx].filter((k) => ps.some((p) => p.zhi === k));
  const natalZhi = ps.map((p) => p.zhi);
  const kuHurt = ku.some((k) => natalZhi.some((nz) => nz !== k && (CHONG.has(pairKey(k, nz)) || XING.has(pairKey(k, nz)))));
  const shiTou = touGans.some((gg) => wxOfGan(gg) === shiWx);
  const hasShi = st.percent[shiWx] > 0;
  const hasCai = st.percent[caiWx] > 0;
  const biTou = touGans.some((gg) => wxOfGan(gg) === dm);
  const rate = (aspect: string, base: number, items: [boolean, number, string][]) => {
    let s = base;
    const why: string[] = [];
    for (const [ok, n, w] of items) if (ok) { s += n; why.push(`${n > 0 ? '+' : ''}${n} ${w}`); }
    return { aspect, stars: Math.max(1, Math.min(5, s)), why };
  };
  const later = steps.filter((s) => s.step.endYear >= thisYear);
  const avgLater = later.length ? Math.round(later.reduce((a, c) => a + c.stars, 0) / later.length) : 3;
  return [
    rate('财运的势头', 2, [[shiTou || st.percent[shiWx] >= 25, 1, '食伤透干或占比 ≥25%'], [caiRoot, 1, '财有本气根'], [ku.length > 0, 1, `有财库${ku.join('')}`], [weak, -1, '身弱']]),
    rate('正财运', 2, [[tou('正财'), 1, '正财透干'], [mainRoot('正财'), 1, '正财在地支本气'], [ku.length > 0, 1, '有财库']]),
    rate('偏财运', 2, [[tou('偏财'), 1, '偏财透干'], [mainRoot('偏财'), 1, '偏财有本气根'], [hasShi && hasCai, 1, '食伤生财'], [weak, -1, '身弱']]),
    rate('聚财与破财', 3, [[ku.length > 0, 1, '有财库'], [kuHurt, -1, '财库在原局被刑冲']]),
    rate('合伙与借贷', 3, [[biTou, -1, '比劫透干'], [st.percent[dm] >= 30, -1, '比劫占比 ≥30%']]),
    { aspect: '旺财的时机与方位', stars: avgLater, why: [`眼下及往后各步大运财运星级的平均`] },
  ];
}

export function buildWealthPlan(b: BaziInfo, dy: DaYunInfo | null, birthYear: number | undefined, today: Date): WealthPlan {
  const ys = yongShen(b);
  const dm = wxOfGan(b.day.gan);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const st = strengthOf(b);
  const thisYear = today.getFullYear();
  const natal = natalTargets(b);
  const steps: StepCard[] = (dy?.steps ?? []).map((s) => ({ ...factsOf(s.ganZhi, b, ys, natal), step: s }));
  const years: YearCard[] = [];
  if (birthYear) {
    const end = Math.min(birthYear + 90, dy?.steps.at(-1)?.endYear ?? birthYear + 90);
    for (let y = birthYear + 1; y <= end; y++) years.push(yearCard(y, b, ys, dy, birthYear));
    // 结构相似的过去年份：同一个地支、已经过去的，取最近两个
    for (const c of years) c.similar = years.filter((o) => o.year < thisYear && o.year < c.year && o.gz[1] === c.gz[1]).map((o) => o.year).slice(-2);
  }
  const focusYears = birthYear ? [0, 1, 2].map((k) => years.find((c) => c.year === thisYear + k) ?? yearCard(thisYear + k, b, ys, dy, birthYear)) : [];
  const months: Record<number, MonthCard[]> = {};
  const monthPick: Record<number, { hard: string[]; good: string[] }> = {};
  for (const y of [thisYear, thisYear + 1, thisYear + 2]) {
    months[y] = monthCards(y, b, ys, dy);
    monthPick[y] = pickMonths(months[y]);
  }
  // 最晃 / 最难 / 最顺：只在今后二十年里比，各选一个
  const future = years.filter((c) => c.year >= thisYear && c.year < thisYear + 20);
  const shakiest = [...future].sort((a, c) => c.shake - a.shake || a.year - c.year)[0];
  const hardCands = future.filter((c) => c.category === '真难');
  const hardest = (hardCands.length ? hardCands : future).slice().sort((a, c) => (hardCands.length ? c.shake - a.shake : a.stars - c.stars || a.support - c.support) || a.year - c.year)[0];
  const smoothest = future.filter((c) => c.shake <= 1).sort((a, c) => c.stars - a.stars || c.support - a.support || a.year - c.year)[0];
  const kuYears = years.filter((c) => c.kuOpened).map((c) => c.year);
  // 过去对照：虚岁 18 以后、去年为止，取最近二十年
  const pastYears = years.filter((c) => c.age >= 18 && c.year < thisYear && c.year >= thisYear - 20);
  const past = {
    shakiest: [...pastYears].sort((a, c) => c.shake - a.shake || c.year - a.year)[0],
    smoothest: pastYears.filter((c) => c.shake <= 1).sort((a, c) => c.stars - a.stars || c.support - a.support || c.year - a.year)[0],
    ku: pastYears.filter((c) => c.kuOpened).slice(-2),
  };

  const ps = [b.year, b.month, b.day, b.hour].filter(Boolean) as Pillar[];
  const caiPos = ps.flatMap((p) => {
    const o: string[] = [];
    if (p !== b.day && wxOfGan(p.gan) === caiWx) o.push(`${p.gan}${tenGod(b.day.gan, p.gan)}透`);
    if (wxOfGan(ZHI_HIDE[p.zhi][0]) === caiWx) o.push(`${p.zhi}本气${ZHI_HIDE[p.zhi][0]}（财根）`);
    return o;
  });
  const shiPos = ps.flatMap((p) => {
    const o: string[] = [];
    if (p !== b.day && wxOfGan(p.gan) === shiWx) o.push(`${p.gan}${tenGod(b.day.gan, p.gan)}透`);
    if (wxOfGan(ZHI_HIDE[p.zhi][0]) === shiWx) o.push(`${p.zhi}本气${ZHI_HIDE[p.zhi][0]}`);
    return o;
  });
  const biPos = ps.filter((p) => p !== b.day && wxOfGan(p.gan) === dm).map((p) => `${p.gan}${tenGod(b.day.gan, p.gan)}透`);
  const ku = KU[caiWx].filter((k) => ps.some((p) => p.zhi === k));
  const structure = [
    `身：日主${b.day.gan}${dm}，${ys.state}（生扶约 ${st.supportPct}%）`,
    `食伤（生财的本事，${shiWx}）：${shiPos.join('、') || '原局没有'}，约 ${st.percent[shiWx]}%`,
    `财（${caiWx}）：${caiPos.join('、') || '原局没有'}，约 ${st.percent[caiWx]}%；财在这张盘里为${ys.caiRole}`,
    `财库：${ku.length ? `原局有${ku.join('、')}` : '原局没有'}`,
    `比劫（分财）：${biPos.join('、') || '天干不透'}，约 ${st.percent[dm]}%`,
  ];
  const fav = [...ys.yong, ...ys.xi];
  const lucky = {
    colors: fav.slice(0, 2).map((w) => WX_COLOR[w]),
    numbers: WX_NUM[ys.yong[0]],
    direction: WX_DIR[ys.yong[0]],
  };
  const cur = steps.find((s) => s.step.current);
  const ratings = aspectRatings(b, ys, steps, thisYear);
  return { ys, structure, steps, years, focusYears, months, monthPick, ratings, overallStars: cur?.stars ?? ratings[0].stars, picks: { shakiest, hardest, smoothest, kuYears }, past, geju: gejuOf(b, ys), palace: palaceOf(b), lucky };
}

/* ------------------------------ 给模型的结论卡（紧凑文字） ------------------------------ */
const sup = (f: Facts) => `支撑${f.support}/${f.supportOf}`;

export function stepCardText(s: StepCard): string {
  return `${s.step.ganZhi}运 ${s.step.startAge}–${s.step.endAge}岁（${s.step.startYear}–${s.step.endYear}）${s.step.current ? '【现在】' : ''}｜${s.stars}星｜${s.category}｜依据：${[...s.rels, sup(s), ...s.caiXian].join('、') || '无冲合'}｜结论：${s.conclusions.join('；') || '无'}`;
}

export function yearCardText(c: YearCard): string {
  return `${c.year}${c.gz}（${c.age}岁，${c.step ?? ''}运）｜${c.stars}星｜${c.category}｜依据：${[...c.rels, sup(c), ...c.caiXian].join('、') || '无冲合'}｜结论：${c.conclusions.join('；') || '无'}${c.similar.length ? `｜结构相似的过去年份：${c.similar.join('、')}` : ''}`;
}

export function monthLine(m: MonthCard): string {
  return `${m.label} ${m.stars}星 ${m.category}${m.rels.length ? `（${m.rels.slice(0, 4).join('、')}）` : ''}`;
}

/* ------------------------------ 按时段取卡：今年按月、这个月按周、这一周按天 ------------------------------ */
function lunarOf(d: Date) {
  return Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar();
}

export function monthCardAt(d: Date, b: BaziInfo, ys: YongShen, dy: DaYunInfo | null): Facts {
  const l = lunarOf(d);
  const targets = natalTargets(b);
  const step = stepOfYear(dy, d.getFullYear());
  if (step) targets.push({ label: '大运', gz: step.ganZhi });
  targets.push({ label: '流年', gz: l.getYearInGanZhiExact() });
  return factsOf(l.getMonthInGanZhiExact(), b, ys, targets);
}

export function dayCardAt(d: Date, b: BaziInfo, ys: YongShen, dy: DaYunInfo | null): Facts {
  const l = lunarOf(d);
  const targets = natalTargets(b);
  const step = stepOfYear(dy, d.getFullYear());
  if (step) targets.push({ label: '大运', gz: step.ganZhi });
  targets.push({ label: '流年', gz: l.getYearInGanZhiExact() }, { label: '流月', gz: l.getMonthInGanZhiExact() });
  return factsOf(l.getDayInGanZhiExact(), b, ys, targets);
}

export interface TimelineSlot {
  label: string;
  stars: number;
  /** 给模型的事实 */
  facts: string;
  /** 详写还是略写 */
  detail: boolean;
}

const factsBrief = (f: Facts) => `${f.gz}｜${f.stars}星｜${f.category}｜${[...f.rels, sup(f), ...f.caiXian].join('、') || '无冲合'}${f.conclusions.length ? `｜${f.conclusions.join('；')}` : ''}`;

export function wealthTimeline(plan: WealthPlan, period: 'life' | 'year' | 'month' | 'week', b: BaziInfo, dy: DaYunInfo | null, today: Date): TimelineSlot[] {
  const ys = plan.ys;
  if (period === 'life') return plan.steps.map((s) => ({ label: `${s.step.ganZhi}运 ${s.step.startAge}–${s.step.endAge}岁（${s.step.startYear}–${s.step.endYear}）`, stars: s.stars, facts: stepCardText(s), detail: s.step.current }));
  if (period === 'year') {
    return Array.from({ length: 12 }, (_, k) => {
      const d = new Date(today.getFullYear(), today.getMonth() + k, 20);
      const f = monthCardAt(d, b, ys, dy);
      return { label: `${d.getFullYear()}年${d.getMonth() + 1}月（${f.gz}月）`, stars: f.stars, facts: factsBrief(f), detail: k === 0 };
    });
  }
  if (period === 'week') {
    return Array.from({ length: 7 }, (_, k) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + k);
      const f = dayCardAt(d, b, ys, dy);
      return { label: `${d.getMonth() + 1}月${d.getDate()}日周${'日一二三四五六'[d.getDay()]}`, stars: f.stars, facts: factsBrief(f), detail: k === 0 };
    });
  }
  return Array.from({ length: 4 }, (_, w) => {
    const days = Array.from({ length: 7 }, (_, k) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + w * 7 + k));
    const fs = days.map((d) => dayCardAt(d, b, ys, dy));
    const stars = Math.max(1, Math.min(5, Math.round(fs.reduce((a, c) => a + c.stars, 0) / fs.length)));
    const a = days[0], c = days[6];
    const best = fs.map((f, i) => ({ f, d: days[i] })).sort((x, y) => y.f.stars - x.f.stars)[0];
    const worst = fs.map((f, i) => ({ f, d: days[i] })).sort((x, y) => x.f.stars - y.f.stars || y.f.shake - x.f.shake)[0];
    const dd = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`;
    return { label: `${a.getMonth() + 1}月${a.getDate()}日–${c.getMonth() + 1}月${c.getDate()}日`, stars, facts: `这一周平均 ${stars} 星；最好用 ${dd(best.d)}（${factsBrief(best.f)}）；最要留神 ${dd(worst.d)}（${factsBrief(worst.f)}）`, detail: w === 0 };
  });
}
