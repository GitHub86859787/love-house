/**
 * 命盘细节：藏干、十神、五行力量、旺衰依据、冲合刑害、整张流年表 / 流月 / 流日。
 * 全部由程序算好喂给 AI，AI 只引用不自己推；写完再用它校对文中的年份干支。
 */
import { Solar } from 'lunar-typescript';
import type { BaziInfo, Pillar, WuXing } from './chart';
import type { DaYunInfo } from './dayun';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN_WX: WuXing[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12]);

/** 地支藏干：本气在前 */
export const ZHI_HIDE: Record<string, string[]> = {
  子: ['癸'], 丑: ['己', '癸', '辛'], 寅: ['甲', '丙', '戊'], 卯: ['乙'], 辰: ['戊', '乙', '癸'], 巳: ['丙', '庚', '戊'],
  午: ['丁', '己'], 未: ['己', '丁', '乙'], 申: ['庚', '壬', '戊'], 酉: ['辛'], 戌: ['戊', '辛', '丁'], 亥: ['壬', '甲'],
};

const wxOfGan = (g: string) => GAN_WX[GAN.indexOf(g)];
const yang = (g: string) => GAN.indexOf(g) % 2 === 0;
const GEN: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const CTRL: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

/** 以日干看某天干的十神 */
export function tenGod(dayGan: string, g: string): string {
  const a = wxOfGan(dayGan), b = wxOfGan(g);
  const same = yang(dayGan) === yang(g);
  if (a === b) return same ? '比肩' : '劫财';
  if (GEN[a] === b) return same ? '食神' : '伤官';
  if (CTRL[a] === b) return same ? '偏财' : '正财';
  if (CTRL[b] === a) return same ? '七杀' : '正官';
  return same ? '偏印' : '正印';
}

/** 流年干支：按公历年标（以立春后为准） */
export function yearGanZhi(y: number): string {
  return JIAZI[(((y - 4) % 60) + 60) % 60];
}

/* ------------------------------ 冲合刑害 ------------------------------ */
const pairKey = (a: string, b: string) => [a, b].sort().join('');
const CHONG = new Set(['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥'].map((x) => pairKey(x[0], x[1])));
const HE6: Record<string, string> = Object.fromEntries([['子丑', '土'], ['寅亥', '木'], ['卯戌', '火'], ['辰酉', '金'], ['巳申', '水'], ['午未', '土']].map(([k, v]) => [pairKey(k[0], k[1]), v]));
const HAI = new Set(['子未', '丑午', '寅巳', '卯辰', '申亥', '酉戌'].map((x) => pairKey(x[0], x[1])));
const XING = new Set(['寅巳', '巳申', '申寅', '丑戌', '戌未', '未丑', '子卯'].map((x) => pairKey(x[0], x[1])));
const ZI_XING = new Set(['辰', '午', '酉', '亥']);
const SANHE: [string, WuXing][] = [['申子辰', '水'], ['亥卯未', '木'], ['寅午戌', '火'], ['巳酉丑', '金']];
const GAN_HE: Record<string, string> = Object.fromEntries([['甲己', '土'], ['乙庚', '金'], ['丙辛', '水'], ['丁壬', '木'], ['戊癸', '火']].map(([k, v]) => [pairKey(k[0], k[1]), v]));
const GAN_CHONG = new Set(['甲庚', '乙辛', '丙壬', '丁癸'].map((x) => pairKey(x[0], x[1])));

/** 两个地支之间的关系（可能不止一种） */
export function zhiRelations(a: string, b: string): string[] {
  const k = pairKey(a, b);
  const out: string[] = [];
  if (a === b) {
    if (ZI_XING.has(a)) out.push('自刑');
    return out;
  }
  if (CHONG.has(k)) out.push('相冲');
  if (HE6[k]) out.push(`六合（化${HE6[k]}）`);
  for (const [set, wx] of SANHE) if (set.includes(a) && set.includes(b)) out.push(`半合（${set}${wx}局）`);
  if (XING.has(k)) out.push('相刑');
  if (HAI.has(k)) out.push('相害');
  return out;
}

export function ganRelations(a: string, b: string): string[] {
  if (a === b) return [];
  const k = pairKey(a, b);
  const out: string[] = [];
  if (GAN_HE[k]) out.push(`相合（化${GAN_HE[k]}）`);
  if (GAN_CHONG.has(k)) out.push('相冲');
  return out;
}

interface Slot {
  label: string;
  gz: string;
}

function relText(gz: string, targets: Slot[]): string {
  const parts: string[] = [];
  for (const t of targets) {
    for (const r of ganRelations(gz[0], t.gz[0])) parts.push(`${gz[0]}与${t.label}干${t.gz[0]}${r}`);
    for (const r of zhiRelations(gz[1], t.gz[1])) parts.push(`${gz[1]}与${t.label}支${t.gz[1]}${r}`);
  }
  return parts.join('，') || '与原局无冲合刑害';
}

function pillars(b: BaziInfo): Slot[] {
  const out: Slot[] = [
    { label: '年', gz: b.year.gan + b.year.zhi },
    { label: '月', gz: b.month.gan + b.month.zhi },
    { label: '日', gz: b.day.gan + b.day.zhi },
  ];
  if (b.hour) out.push({ label: '时', gz: b.hour.gan + b.hour.zhi });
  return out;
}

/* ------------------------------ 五行力量 / 旺衰依据 ------------------------------ */
export interface Strength {
  /** 各五行占比（%） */
  percent: Record<WuXing, number>;
  /** 生扶日主（比劫 + 印）的占比 */
  supportPct: number;
  deLing: boolean;
  deDi: string[];
  deShi: string[];
}

export function strengthOf(b: BaziInfo): Strength {
  const score: Record<WuXing, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const ps: (Pillar | null)[] = [b.year, b.month, b.day, b.hour];
  ps.forEach((p, i) => {
    if (!p) return;
    score[wxOfGan(p.gan)] += 1;
    const hide = ZHI_HIDE[p.zhi];
    const w = hide.length === 3 ? [0.6, 0.3, 0.1] : hide.length === 2 ? [0.7, 0.3] : [1];
    const monthBoost = i === 1 ? 2 : 1; // 月令当令，分量加倍
    hide.forEach((g, k) => (score[wxOfGan(g)] += w[k] * monthBoost));
  });
  const total = Object.values(score).reduce((a, c) => a + c, 0) || 1;
  const percent = Object.fromEntries(Object.entries(score).map(([k, v]) => [k, Math.round((v / total) * 100)])) as Record<WuXing, number>;
  const dm = wxOfGan(b.day.gan);
  const yin = (Object.keys(GEN) as WuXing[]).find((k) => GEN[k] === dm)!;
  const supportPct = percent[dm] + percent[yin];
  const monthMain = wxOfGan(ZHI_HIDE[b.month.zhi][0]);
  const deLing = monthMain === dm || monthMain === yin;
  const deDi = ps.flatMap((p, i) => (p && ZHI_HIDE[p.zhi].some((g) => wxOfGan(g) === dm) ? [`${['年', '月', '日', '时'][i]}支${p.zhi}`] : []));
  const deShi = ps.flatMap((p, i) => (p && i !== 2 && (wxOfGan(p.gan) === dm || wxOfGan(p.gan) === yin) ? [`${['年', '月', '日', '时'][i]}干${p.gan}`] : []));
  return { percent, supportPct, deLing, deDi, deShi };
}

/* ------------------------------ 格局提醒：从格、调候、财星受破 ------------------------------ */
export interface PatternFlags {
  /** 从格 / 专旺倾向（null 表示普通格局） */
  cong: string | null;
  /** 调候 */
  tiaohou: string | null;
  /** 财星在原局里被冲、被合、被比劫克 */
  caiDamage: string[];
}

const SEASON: Record<string, '春' | '夏' | '秋' | '冬'> = { 寅: '春', 卯: '春', 辰: '春', 巳: '夏', 午: '夏', 未: '夏', 申: '秋', 酉: '秋', 戌: '秋', 亥: '冬', 子: '冬', 丑: '冬' };

export function patternFlags(b: BaziInfo): PatternFlags {
  const dm = wxOfGan(b.day.gan);
  const st = strengthOf(b);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const guanWx = (Object.keys(CTRL) as WuXing[]).find((k) => CTRL[k] === dm)!;
  let cong: string | null = null;
  if (st.supportPct <= 15 && st.deDi.length === 0) {
    const others: [string, WuXing][] = [['从财', caiWx], ['从杀', guanWx], ['从儿', shiWx]];
    const top = others.sort((a, c) => st.percent[c[1]] - st.percent[a[1]])[0];
    cong = `${top[0]}倾向（日主生扶只有约 ${st.supportPct}%、地支无根，${top[1]}最旺）：这种盘不按身弱论，顺着最旺的那股走反而好`;
  } else if (st.supportPct >= 80) cong = `专旺倾向（生扶日主约 ${st.supportPct}%）：这种盘不按身强论，顺着旺势走`;
  const season = SEASON[b.month.zhi];
  let tiaohou: string | null = null;
  if (season === '冬') tiaohou = st.percent['火'] < 10 ? `冬生寒，调候急需火，原局火只有约 ${st.percent['火']}%：火是这张盘的命根子之一` : `冬生寒，原局有火（约 ${st.percent['火']}%）调候`;
  else if (season === '夏') tiaohou = st.percent['水'] < 10 ? `夏生燥，调候急需水，原局水只有约 ${st.percent['水']}%：水是这张盘的命根子之一` : `夏生燥，原局有水（约 ${st.percent['水']}%）调候`;
  const caiDamage: string[] = [];
  const ps: [string, Pillar | null][] = [['年', b.year], ['月', b.month], ['日', b.day], ['时', b.hour]];
  ps.forEach(([lab, p], i) => {
    if (!p) return;
    if (lab !== '日' && wxOfGan(p.gan) === caiWx) {
      ps.forEach(([l2, q], j) => {
        if (!q || j === i || l2 === '日') return;
        if (GAN_HE[pairKey(p.gan, q.gan)]) caiDamage.push(`${lab}干财星${p.gan}被${l2}干${q.gan}合住`);
        if (wxOfGan(q.gan) === dm) caiDamage.push(`${lab}干财星${p.gan}受${l2}干${q.gan}比劫克`);
      });
    }
    ps.forEach(([l2, q], j) => {
      if (!q || j <= i || !CHONG.has(pairKey(p.zhi, q.zhi))) return;
      const pc = wxOfGan(ZHI_HIDE[p.zhi][0]) === caiWx, qc = wxOfGan(ZHI_HIDE[q.zhi][0]) === caiWx;
      if (pc || qc) caiDamage.push(`${lab}支${p.zhi}与${l2}支${q.zhi}相冲，财星受冲`);
    });
  });
  return { cong, tiaohou, caiDamage: [...new Set(caiDamage)] };
}

/* ------------------------------ 喜用神：调候 → 从格 → 扶抑 → 通关，程序定死 ------------------------------ */
export interface YongShen {
  /** 主要取法 */
  method: string;
  /** 日主状态 */
  state: '身弱' | '偏弱' | '中和' | '偏强' | '身强' | '从弱' | '专旺';
  /** 用神（最要紧的，按先后） */
  yong: WuXing[];
  /** 喜神（辅助的） */
  xi: WuXing[];
  /** 忌神（按害处大小） */
  ji: WuXing[];
  reasons: string[];
  /** 财星在这张盘里是喜是忌 */
  caiRole: '喜' | '忌' | '闲';
  /** 喜忌不明显时为 true */
  lowConfidence: boolean;
}

const WX5: WuXing[] = ['木', '火', '土', '金', '水'];

export function yongShen(b: BaziInfo): YongShen {
  const dm = wxOfGan(b.day.gan);
  const st = strengthOf(b);
  const pf = patternFlags(b);
  const pct = st.percent;
  const yin = WX5.find((k) => GEN[k] === dm)!;
  const shi = GEN[dm];
  const cai = CTRL[dm];
  const guan = WX5.find((k) => CTRL[k] === dm)!;
  const name: Record<WuXing, string> = { [dm]: '比劫', [yin]: '印', [shi]: '食伤', [cai]: '财', [guan]: '官杀' } as Record<WuXing, string>;
  const tag = (w: WuXing) => `${w}（${name[w]}）`;
  const reasons: string[] = [];
  let yong: WuXing[] = [];
  let xi: WuXing[] = [];
  let ji: WuXing[] = [];
  let state: YongShen['state'];
  let method = '扶抑';
  let lowConfidence = false;
  const sup = st.supportPct;

  if (pf.cong?.startsWith('专旺')) {
    state = '专旺';
    method = '专旺格';
    yong = [dm];
    xi = [yin, shi];
    ji = [guan, cai];
    reasons.push(`生扶日主约 ${sup}%，一气独旺，顺其旺势：喜比劫、印，食伤泄秀也好；最忌官杀来逆、财星耗身`);
  } else if (pf.cong) {
    state = '从弱';
    const kind = pf.cong.slice(0, 2);
    method = `${kind}格`;
    if (kind === '从财') { yong = [cai]; xi = [shi, guan]; ji = [dm, yin]; }
    else if (kind === '从杀') { yong = [guan]; xi = [cai]; ji = [shi, dm, yin]; }
    else { yong = [shi]; xi = [cai]; ji = [yin, guan, dm]; }
    reasons.push(`日主生扶只有约 ${sup}%、地支无根，弃命相从：顺着最旺的${tag(yong[0])}走，最忌比劫、印来扶起日主（扶起来反而和大势作对）`);
  } else {
    // 旺衰不只看五行占比：得令、通根要另算（得令 +8、不得令 -5；每处地支通根 +3，最多 +9；完全无根 -5）
    const roots = st.deDi.length;
    const eff = Math.round(sup + (st.deLing ? 8 : -5) + Math.min(roots, 3) * 3 - (roots === 0 ? 5 : 0));
    state = eff < 32 ? '身弱' : eff < 40 ? '偏弱' : eff <= 50 ? '中和' : eff <= 60 ? '偏强' : '身强';
    const weakSide = eff < 45;
    reasons.push(`五行占比里生扶日主约 ${sup}%，${st.deLing ? '得令' : '不得令'}，地支通根 ${roots} 处，合起来看${state}`);
    if (state === '中和') {
      lowConfidence = true;
      reasons.push(`接近中和，喜忌没有身强身弱那么分明；按${weakSide ? '略弱' : '略强'}取，好坏的落差也小一些`);
    }
    if (weakSide) {
      const enemies = [cai, guan, shi].sort((a, c) => pct[c] - pct[a]);
      const top = enemies[0];
      if (top === guan) { yong = [yin]; xi = [dm]; reasons.push(`身${state === '身弱' ? '弱' : '偏弱'}而官杀最重（${pct[guan]}%），杀重用印化杀生身：用${tag(yin)}，比劫为辅`); }
      else if (top === cai) { yong = [dm]; xi = [yin]; reasons.push(`身${state === '身弱' ? '弱' : '偏弱'}而财最重（${pct[cai]}%），财多身弱用比劫帮身担财：用${tag(dm)}，印为辅（印遇财易被坏，所以先比劫）`); }
      else { yong = [yin]; xi = [dm]; reasons.push(`身${state === '身弱' ? '弱' : '偏弱'}而食伤最重（${pct[shi]}%），泄气太过用印制食伤、生身：用${tag(yin)}，比劫为辅`); }
      ji = enemies;
    } else {
      if (pct[dm] >= pct[yin]) {
        if (pct[guan] >= 5) { yong = [guan]; xi = [cai, shi]; reasons.push(`身${state === '身强' ? '强' : '偏强'}而比劫多（${pct[dm]}%），用${tag(guan)}制比劫，财生官为辅，食伤泄秀也可`); }
        else { yong = [shi]; xi = [cai]; reasons.push(`身${state === '身强' ? '强' : '偏强'}而比劫多（${pct[dm]}%），原局官杀几乎没有，用${tag(shi)}泄秀，食伤再生财`); }
      } else {
        yong = [cai]; xi = [shi, guan];
        reasons.push(`身${state === '身强' ? '强' : '偏强'}而印多（${pct[yin]}%），用${tag(cai)}破印，食伤生财为辅`);
      }
      ji = [yin, dm].sort((a, c) => pct[c] - pct[a]);
    }
  }

  // 调候：冬生无火、夏生无水，调候优先（从格、专旺不改）
  const season = SEASON[b.month.zhi];
  if (!pf.cong) {
    const need: WuXing | null = season === '冬' && pct['火'] < 10 ? '火' : season === '夏' && pct['水'] < 10 ? '水' : null;
    if (need) {
      method = `调候为先，${method}为辅`;
      yong = [need, ...yong.filter((w) => w !== need)];
      xi = xi.filter((w) => w !== need);
      ji = ji.filter((w) => w !== need);
      reasons.unshift(`${season}月生，原局${need}只有约 ${pct[need]}%，${season === '冬' ? '寒' : '燥'}气当头，先取${tag(need)}调候，再论强弱`);
    } else if (season === '冬' || season === '夏') {
      const helper: WuXing = season === '冬' ? '火' : '水';
      if (!yong.includes(helper) && !ji.includes(helper) && !xi.includes(helper)) xi.push(helper);
    }
  }

  // 通关：两股势力都在三成上下、又相克，取中间那一行化解
  if (!pf.cong) {
    for (const a of WX5) {
      const bb = CTRL[a];
      if (pct[a] >= 28 && pct[bb] >= 28) {
        const bridge = GEN[a];
        if (!ji.includes(bridge) && !yong.includes(bridge)) {
          xi = [bridge, ...xi.filter((w) => w !== bridge)];
          reasons.push(`${a}（${pct[a]}%）与${bb}（${pct[bb]}%）两强相克，${bridge}能通关（${a}生${bridge}、${bridge}生${bb}），见${bridge}能化解`);
        }
      }
    }
  }
  xi = xi.filter((w) => !yong.includes(w));
  ji = ji.filter((w) => !yong.includes(w) && !xi.includes(w));
  const caiRole: YongShen['caiRole'] = yong.includes(cai) || xi.includes(cai) ? '喜' : ji.includes(cai) ? '忌' : '闲';
  return { method, state, yong, xi, ji, reasons, caiRole, lowConfidence };
}

/** 一个干支对这张盘的顺逆：天干 1 份、地支本气 1.5 份、中气 0.5 份 */
export function luckScore(gz: string, ys: YongShen): number {
  const f = (w: WuXing) => (ys.yong.includes(w) ? 2 : ys.xi.includes(w) ? 1 : ys.ji[0] === w ? -2 : ys.ji.includes(w) ? -1.5 : 0);
  const hide = ZHI_HIDE[gz[1]];
  return f(wxOfGan(gz[0])) + 1.5 * f(wxOfGan(hide[0])) + (hide[1] ? 0.5 * f(wxOfGan(hide[1])) : 0);
}

export function luckWord(score: number): string {
  return score >= 3.5 ? '大顺' : score >= 1.5 ? '顺' : score > -1.5 ? '平' : score > -3.5 ? '逆' : '大逆';
}

export function yongShenText(ys: YongShen): string {
  const role = (w: WuXing) => w;
  return [
    `喜用神（程序按「调候 → 从格专旺 → 扶抑 → 通关」定好，全篇的喜忌、好坏年份、补什么避什么都照这里，不要自己另定）：`,
    `- 日主状态：${ys.state}；取法：${ys.method}${ys.lowConfidence ? '（接近中和，喜忌落差小，说话留余地）' : ''}`,
    `- 用神：${ys.yong.map(role).join('、')}；喜神：${ys.xi.map(role).join('、') || '无'}；忌神：${ys.ji.map(role).join('、') || '无'}`,
    ...ys.reasons.map((r) => `- 依据：${r}`),
    `- 财星在这张盘里为${ys.caiRole}${ys.caiRole === '忌' ? '：财来时多是钱过手、为钱劳碌，得财要靠比劫印的年份把身扶起来' : ys.caiRole === '喜' ? '：财星到的年份是真进财' : ''}`,
  ].join('\n');
}

/** 财运专用：这一步运 / 这一年在钱上的具体意思 + 参考星级 */
export function wealthReading(gz: string, b: BaziInfo, ys: YongShen): { stars: number; notes: string[] } {
  const dg = b.day.gan;
  const dm = wxOfGan(dg);
  const g = tenGod(dg, gz[0]);
  const z = tenGod(dg, ZHI_HIDE[gz[1]][0]);
  const hit = (grp: string) => GROUP[grp].includes(g) || GROUP[grp].includes(z);
  const roleOf = (w: WuXing) => (ys.yong.includes(w) || ys.xi.includes(w) ? '喜' : ys.ji.includes(w) ? '忌' : '闲');
  const yinWx = WX5.find((k) => GEN[k] === dm)!;
  const notes: string[] = [];
  let adj = 0;
  if (hit('财')) {
    if (ys.caiRole === '喜') { notes.push('财星为喜，进财实在'); adj += 1; }
    else if (ys.caiRole === '忌') { notes.push('财星为忌，钱多过手难留，为钱奔波或因财惹事，宜守'); adj -= 1; }
    else notes.push('财星到，有进账机会');
  }
  if (hit('比劫')) {
    if (roleOf(dm) === '喜') { notes.push('比劫为喜，靠朋友、同行、合伙得财，身担得起财'); adj += 0.5; }
    else { notes.push('比劫为忌，防借钱不还、合伙分利、被抢生意'); adj -= 1; }
  }
  if (hit('食伤')) {
    if (roleOf(GEN[dm]) === '喜') notes.push('食伤为喜，靠手艺、点子、表达生财');
    else notes.push('食伤为忌，想法多、花销大，投资易冲动');
  }
  if (hit('印')) {
    if (roleOf(yinWx) === '喜') notes.push('印为喜，有长辈、贵人、平台托底');
    else if (ys.caiRole === '喜') notes.push('印为忌，求财的劲头弱，机会容易拖过去');
  }
  const ku = KU[CTRL[dm]];
  const natal = [b.year.zhi, b.month.zhi, b.day.zhi, b.hour?.zhi];
  for (const k of ku) {
    if (natal.includes(k) && zhiRelations(gz[1], k).includes('相冲')) {
      notes.push(ys.caiRole === '忌' ? `冲开财库${k}，大进大出，守不住反而破财` : `冲开财库${k}，有一笔大的进账或置产机会`);
      adj += ys.caiRole === '忌' ? -0.5 : 1;
    }
  }
  const score = luckScore(gz, ys);
  const stars = Math.max(1, Math.min(5, Math.round(3 + score / 2 + adj)));
  return { stars, notes };
}

/* ------------------------------ 文字表 ------------------------------ */
function pillarLine(label: string, p: Pillar, dayGan: string, isDay: boolean): string {
  const hide = ZHI_HIDE[p.zhi].map((g) => `${g}${tenGod(dayGan, g)}`).join('、');
  return `${label}柱 ${p.gan}${p.zhi}：天干${p.gan}${isDay ? '（日主）' : tenGod(dayGan, p.gan)}，地支${p.zhi}藏${hide}`;
}

/** 流年行 */
function yearLine(y: number, birthYear: number, dayGan: string, natal: Slot[], dy: DaYunInfo | null): string {
  const gz = yearGanZhi(y);
  const step = dy?.steps.find((s) => y >= s.startYear && y <= s.endYear);
  const targets = step ? [...natal, { label: '大运', gz: step.ganZhi }] : natal;
  return `${y} ${gz} ${y - birthYear + 1}岁${step ? ` ${step.ganZhi}运` : ''}｜${gz[0]}${tenGod(dayGan, gz[0])}、${gz[1]}本气${tenGod(dayGan, ZHI_HIDE[gz[1]][0])}｜${relText(gz, targets)}`;
}

export interface DetailOptions {
  birthYear?: number;
  dayun: DaYunInfo | null;
  period: 'life' | 'year' | 'month' | 'week';
  today: Date;
}

/** 喂给 AI 的命盘细节 */
export function baziDetailText(b: BaziInfo, o: DetailOptions): string {
  const dg = b.day.gan;
  const st = strengthOf(b);
  const natal = pillars(b);
  const lines: string[] = ['命盘细节（程序已算好，提到的干支、十神、藏干、冲合刑害、五行力量一律以这里为准，不要自己推）：'];
  lines.push(pillarLine('年', b.year, dg, false), pillarLine('月', b.month, dg, false), pillarLine('日', b.day, dg, true));
  if (b.hour) lines.push(pillarLine('时', b.hour, dg, false));
  else lines.push('时柱：未知');
  lines.push(`五行力量（天干 1 分，地支按藏干本气中气余气分配，月令加倍）：${(Object.keys(st.percent) as WuXing[]).map((k) => `${k}${st.percent[k]}%`).join('、')}`);
  lines.push(`旺衰依据：日主${dg}${wxOfGan(dg)}；${st.deLing ? '得令' : '不得令'}（月令${b.month.zhi}本气${ZHI_HIDE[b.month.zhi][0]}）；得地：${st.deDi.join('、') || '无根'}；得势：${st.deShi.join('、') || '无'}；生扶日主的力量合计约 ${st.supportPct}%`);
  const pf = patternFlags(b);
  lines.push(`格局提醒：${pf.cong ?? '普通格局，按身强身弱论'}${pf.tiaohou ? `；调候：${pf.tiaohou}` : ''}`);
  const ys = yongShen(b);
  lines.push(yongShenText(ys));
  const inner: string[] = [];
  for (let i = 0; i < natal.length; i++) for (let j = i + 1; j < natal.length; j++) {
    for (const r of ganRelations(natal[i].gz[0], natal[j].gz[0])) inner.push(`${natal[i].label}干${natal[i].gz[0]}与${natal[j].label}干${natal[j].gz[0]}${r}`);
    for (const r of zhiRelations(natal[i].gz[1], natal[j].gz[1])) inner.push(`${natal[i].label}支${natal[i].gz[1]}与${natal[j].label}支${natal[j].gz[1]}${r}`);
  }
  lines.push(`原局内部：${inner.join('，') || '无冲合刑害'}`);
  if (o.dayun) {
    lines.push('大运与原局：');
    for (const s of o.dayun.steps) lines.push(`- ${s.ganZhi}运 ${s.startAge}–${s.endAge}岁（${s.startYear}–${s.endYear}）｜${s.ganZhi[0]}${tenGod(dg, s.ganZhi[0])}、${s.ganZhi[1]}本气${tenGod(dg, ZHI_HIDE[s.ganZhi[1]][0])}｜${relText(s.ganZhi, natal)}｜对这张盘${luckWord(luckScore(s.ganZhi, ys))}`);
  }
  const thisYear = o.today.getFullYear();
  if (o.birthYear) {
    const from = o.period === 'life' ? o.birthYear + 1 : thisYear - 1;
    const to = o.period === 'life' ? Math.min(o.birthYear + 90, (o.dayun?.steps.at(-1)?.endYear ?? o.birthYear + 90)) : thisYear + 3;
    lines.push(`流年表（${from}–${to}，提到哪一年就用这里那一年的干支）：`);
    for (let y = from; y <= to; y++) lines.push(`${yearLine(y, o.birthYear, dg, natal, o.dayun)}｜${luckWord(luckScore(yearGanZhi(y), ys))}`);
  }
  if (o.period === 'year') {
    lines.push('流月（按节气换月，从本月起十二个月）：');
    for (let k = 0; k < 12; k++) {
      const d = new Date(o.today.getFullYear(), o.today.getMonth() + k, 15);
      const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getMonthInGanZhiExact();
      lines.push(`${d.getFullYear()}年${d.getMonth() + 1}月 ${gz}｜${gz[0]}${tenGod(dg, gz[0])}｜${relText(gz, natal)}`);
    }
  }
  if (o.period === 'month' || o.period === 'week') {
    const n = o.period === 'week' ? 7 : 28;
    lines.push(`流日（从今天起 ${n} 天）：`);
    for (let k = 0; k < n; k++) {
      const d = new Date(o.today.getFullYear(), o.today.getMonth(), o.today.getDate() + k);
      const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getDayInGanZhiExact();
      const wk = '日一二三四五六'[d.getDay()];
      lines.push(`${d.getMonth() + 1}月${d.getDate()}日周${wk} ${gz}｜${gz[0]}${tenGod(dg, gz[0])}｜${relText(gz, natal)}`);
    }
  }
  return lines.join('\n');
}

/* ------------------------------ 写完校对 ------------------------------ */
const GZ = '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]';
const RE_YEAR_GZ = new RegExp(`((?:19|20|21)\\d{2})(\\s*年?\\s*)(${GZ})`, 'g');
const RE_GZ_YEAR = new RegExp(`(${GZ})(年?\\s*[（(]\\s*)((?:19|20|21)\\d{2})`, 'g');

/** 把「2033 甲寅」这类年份和干支对不上的地方改对；返回改后的文字 */
export function fixYearGanZhi(s: string): string {
  return s
    .replace(RE_YEAR_GZ, (m, y: string, sep: string, gz: string) => {
      const right = yearGanZhi(Number(y));
      return gz === right ? m : `${y}${sep}${right}`;
    })
    .replace(RE_GZ_YEAR, (m, gz: string, sep: string, y: string) => {
      const right = yearGanZhi(Number(y));
      return gz === right ? m : `${right}${sep}${y}`;
    });
}

/** 对整个结果里的每一段文字做校对 */
export function fixDeep<T>(v: T): T {
  if (typeof v === 'string') return fixYearGanZhi(v) as T;
  if (Array.isArray(v)) return v.map((x) => fixDeep(x)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fixDeep(x)])) as T;
  return v;
}

/* ------------------------------ 专项看点：每个题目看盘里哪几样 ------------------------------ */
export type FocusTopic = 'wealth' | 'love' | 'career' | 'health' | 'people' | 'study' | 'family' | 'overall';

const KU: Record<WuXing, string[]> = { 金: ['丑'], 木: ['未'], 水: ['辰'], 火: ['戌'], 土: ['辰', '戌'] };
/** 咸池桃花：按年支或日支的三合局 */
const TAOHUA: Record<string, string> = { 申: '酉', 子: '酉', 辰: '酉', 寅: '卯', 午: '卯', 戌: '卯', 巳: '午', 酉: '午', 丑: '午', 亥: '子', 卯: '子', 未: '子' };

/** 十神分组 */
const GROUP: Record<string, string[]> = {
  财: ['正财', '偏财'],
  官杀: ['正官', '七杀'],
  印: ['正印', '偏印'],
  食伤: ['食神', '伤官'],
  比劫: ['比肩', '劫财'],
};

function positions(b: BaziInfo, gods: string[]): string[] {
  const dg = b.day.gan;
  const out: string[] = [];
  const ps: [string, Pillar | null][] = [['年', b.year], ['月', b.month], ['日', b.day], ['时', b.hour]];
  for (const [lab, p] of ps) {
    if (!p) continue;
    if (lab !== '日' && gods.includes(tenGod(dg, p.gan))) out.push(`${lab}干${p.gan}${tenGod(dg, p.gan)}（透出）`);
    ZHI_HIDE[p.zhi].forEach((g, k) => {
      if (gods.includes(tenGod(dg, g))) out.push(`${lab}支${p.zhi}藏${g}${tenGod(dg, g)}${k === 0 ? '（本气）' : '（中余气）'}`);
    });
  }
  return out;
}

/** 某个干支对这一题的引动标签 */
function triggers(gz: string, b: BaziInfo, topic: FocusTopic, gender: 'male' | 'female' | undefined): string[] {
  const dg = b.day.gan;
  const dm = wxOfGan(dg);
  const g = tenGod(dg, gz[0]);
  const z = tenGod(dg, ZHI_HIDE[gz[1]][0]);
  const caiWx = CTRL[dm];
  const tags: string[] = [];
  const has = (grp: string) => GROUP[grp].includes(g) || GROUP[grp].includes(z);
  const natalZhi = [b.year.zhi, b.month.zhi, b.day.zhi, b.hour?.zhi].filter(Boolean) as string[];
  if (topic === 'wealth' || topic === 'overall') {
    if (GROUP['财'].includes(g)) tags.push(`财星透干（${g}）`);
    if (GROUP['财'].includes(z)) tags.push(`财星坐支（${z}）`);
    if (has('食伤')) tags.push('食伤生财');
    if (has('比劫')) tags.push('比劫当头，防分财夺财');
    for (const k of KU[caiWx]) {
      if (gz[1] === k) tags.push(`财库${k}到`);
      for (const nz of natalZhi) if (nz === k && zhiRelations(gz[1], k).includes('相冲')) tags.push(`冲开原局财库${k}`);
    }
  }
  if (topic === 'love' || topic === 'overall') {
    const spouse = gender === 'male' ? '财' : '官杀';
    if (gender && has(spouse)) tags.push(`配偶星${GROUP[spouse].includes(g) ? '透干' : '坐支'}（${GROUP[spouse].includes(g) ? g : z}）`);
    const dayZhi = b.day.zhi;
    const rel = zhiRelations(gz[1], dayZhi);
    if (rel.length) tags.push(`夫妻宫${dayZhi}被${rel.join('、')}`);
    const th = new Set([TAOHUA[b.year.zhi], TAOHUA[b.day.zhi]]);
    if (th.has(gz[1])) tags.push(`桃花${gz[1]}到`);
  }
  if (topic === 'career' || topic === 'overall') {
    if (has('官杀')) tags.push(`官杀动（${GROUP['官杀'].includes(g) ? g : z}），职位、管束、压力`);
    if (has('印')) tags.push('印星动，名分、资历、贵人');
    if (has('食伤')) tags.push('食伤动，才艺、产出、跳槽念头');
    if (zhiRelations(gz[1], b.month.zhi).includes('相冲')) tags.push(`冲月柱${b.month.zhi}，环境变动`);
  }
  if (topic === 'health') {
    if (g === '七杀' || z === '七杀') tags.push('七杀攻身，劳累耗神');
    if (zhiRelations(gz[1], b.day.zhi).includes('相冲')) tags.push(`冲日支${b.day.zhi}，作息和身体容易乱`);
    if (has('印')) tags.push('印星护身');
  }
  if (topic === 'people') {
    if (has('比劫')) tags.push('比劫动，朋友同辈多，也多分利');
    if (has('印')) tags.push('印星动，贵人、长辈帮扶');
    if (has('官杀')) tags.push('官杀动，上司、规矩、口舌压力');
  }
  if (topic === 'study') {
    if (has('印')) tags.push('印星动，读书、考试、证书顺');
    if (has('食伤')) tags.push('食伤动，悟性、表达好，也易分心');
  }
  if (topic === 'family') {
    if (has('印')) tags.push('印星动，母亲、长辈事');
    if (GROUP['财'].includes(g) || GROUP['财'].includes(z)) tags.push('财星动，父亲事、家用开支');
    const rel = zhiRelations(gz[1], b.day.zhi);
    if (rel.length) tags.push(`夫妻宫${b.day.zhi}被${rel.join('、')}`);
    if (b.hour && zhiRelations(gz[1], b.hour.zhi).length) tags.push(`子女宫${b.hour.zhi}被${zhiRelations(gz[1], b.hour.zhi).join('、')}`);
    if (zhiRelations(gz[1], b.year.zhi).includes('相冲')) tags.push(`冲年支${b.year.zhi}，祖上、搬动`);
  }
  return tags;
}

/** 这一题的专项看点：盘里的关键位置 + 每步大运、每一年对这一题的引动 */
export function topicFocusText(b: BaziInfo, topic: FocusTopic, o: DetailOptions & { gender?: 'male' | 'female' }): string {
  const dg = b.day.gan;
  const dm = wxOfGan(dg);
  const st = strengthOf(b);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const guanWx = (Object.keys(CTRL) as WuXing[]).find((k) => CTRL[k] === dm)!;
  const yinWx = (Object.keys(GEN) as WuXing[]).find((k) => GEN[k] === dm)!;
  const lines: string[] = ['这一题的专项看点（程序已算好，这一题主要就看这些）：'];
  const ys = yongShen(b);
  const isWealth = topic === 'wealth';
  const show = (name: string, grp: string) => {
    const pos = positions(b, GROUP[grp]);
    lines.push(`${name}：${pos.join('；') || '原局没有'}`);
  };
  if (topic === 'wealth' || topic === 'overall') {
    show('财星（日主所克，钱）', '财');
    show('食伤（生财之源）', '食伤');
    show('比劫（分财夺财，朋友同辈、合伙）', '比劫');
    const ku = KU[caiWx];
    const natal = [b.year.zhi, b.month.zhi, b.day.zhi, b.hour?.zhi];
    lines.push(`财库（${caiWx}的库在${ku.join('、')}）：${natal.some((z) => z && ku.includes(z)) ? `原局有${natal.filter((z) => z && ku.includes(z)).join('、')}` : '原局没有'}`);
    lines.push(`身财对比：生扶日主约 ${st.supportPct}%，财星${caiWx}约 ${st.percent[caiWx]}%，食伤${shiWx}约 ${st.percent[shiWx]}%`);
    lines.push(...wealthLevelFactors(b, o.dayun));
  }
  if (topic === 'love' || topic === 'overall') {
    if (o.gender) show(o.gender === 'male' ? '配偶星（男命看财星，妻）' : '配偶星（女命看官杀，夫）', o.gender === 'male' ? '财' : '官杀');
    else lines.push('配偶星：没填性别，按男命看财、女命看官杀，这里没法定');
    lines.push(`夫妻宫：日支${b.day.zhi}，藏${ZHI_HIDE[b.day.zhi].map((g) => `${g}${tenGod(dg, g)}`).join('、')}`);
    lines.push(`咸池桃花：按年支${b.year.zhi}在${TAOHUA[b.year.zhi]}，按日支${b.day.zhi}在${TAOHUA[b.day.zhi]}`);
  }
  if (topic === 'career' || topic === 'overall') {
    show(`官杀（${guanWx}，职位、上司、规矩）`, '官杀');
    show(`印星（${yinWx}，名分、资历、学历、靠山）`, '印');
    if (topic === 'career') show(`食伤（${shiWx}，手艺、产出、表达）`, '食伤');
    lines.push(`月柱（事业环境）：${b.month.gan}${b.month.zhi}`);
  }
  if (topic === 'health') {
    const sorted = (Object.keys(st.percent) as WuXing[]).sort((a, c) => st.percent[c] - st.percent[a]);
    lines.push(`五行偏枯：最旺${sorted[0]}${st.percent[sorted[0]]}%，最弱${sorted[4]}${st.percent[sorted[4]]}%；日主${dg}${dm}，生扶约 ${st.supportPct}%`);
    show('七杀（攻身）', '官杀');
    show('印星（护身）', '印');
  }
  if (topic === 'people') {
    show('比劫（朋友、同辈、竞争者）', '比劫');
    show('印星（贵人、长辈）', '印');
    show('官杀（上司、规矩）', '官杀');
  }
  if (topic === 'study') {
    show('印星（读书、考试、证书）', '印');
    show('食伤（悟性、表达）', '食伤');
  }
  if (topic === 'family') {
    show('印星（母亲、长辈）', '印');
    show('财星（父亲、家用）', '财');
    lines.push(`夫妻宫：日支${b.day.zhi}；子女宫：${b.hour ? `时支${b.hour.zhi}` : '时柱未知'}；祖上：年柱${b.year.gan}${b.year.zhi}`);
  }
  if (o.dayun) {
    lines.push('每步大运对这一题的引动：');
    for (const s of o.dayun.steps) {
      const base = triggers(s.ganZhi, b, topic, o.gender);
      if (isWealth) {
        const wr = wealthReading(s.ganZhi, b, ys);
        lines.push(`- ${s.ganZhi}运（${s.startYear}–${s.endYear}，${s.startAge}–${s.endAge}岁）：财运参考 ${wr.stars} 星；${[...base, ...wr.notes].join('；') || '钱上平'}`);
      } else lines.push(`- ${s.ganZhi}运（${s.startYear}–${s.endYear}）：${base.join('；') || '这一题上平'}`);
    }
  }
  if (o.birthYear) {
    const thisYear = o.today.getFullYear();
    const from = o.period === 'life' ? o.birthYear + 1 : thisYear - 1;
    const to = o.period === 'life' ? Math.min(o.birthYear + 90, o.dayun?.steps.at(-1)?.endYear ?? o.birthYear + 90) : thisYear + 3;
    const hits: string[] = [];
    for (let y = from; y <= to; y++) {
      const t = triggers(yearGanZhi(y), b, topic, o.gender);
      if (isWealth) {
        const wr = wealthReading(yearGanZhi(y), b, ys);
        if (t.length || wr.notes.length || wr.stars !== 3) hits.push(`${y} ${yearGanZhi(y)}：${wr.stars} 星；${[...t, ...wr.notes].join('；') || '平'}`);
      } else if (t.length) hits.push(`${y} ${yearGanZhi(y)}：${t.join('；')}`);
    }
    if (hits.length) lines.push(isWealth ? `每年财运（${from}–${to}，星级是程序按喜用神和引动算的参考，没列出的年份是平平的 3 星）：` : `这一题被引动的年份（${from}–${to}）：`, ...hits);
  }
  if (isWealth && o.period === 'year') {
    lines.push('每月财运参考（按节气换月）：');
    for (let k = 0; k < 12; k++) {
      const d = new Date(o.today.getFullYear(), o.today.getMonth() + k, 15);
      const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getMonthInGanZhiExact();
      const wr = wealthReading(gz, b, ys);
      lines.push(`${d.getFullYear()}年${d.getMonth() + 1}月 ${gz}：${wr.stars} 星；${wr.notes.join('；') || '平'}`);
    }
  }
  if (isWealth && (o.period === 'month' || o.period === 'week')) {
    const n = o.period === 'week' ? 7 : 28;
    lines.push('每日财运参考（一周取每天，一个月按周看时取那一周里的多数）：');
    for (let k = 0; k < n; k++) {
      const d = new Date(o.today.getFullYear(), o.today.getMonth(), o.today.getDate() + k);
      const gz = Solar.fromYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()).getLunar().getDayInGanZhiExact();
      const wr = wealthReading(gz, b, ys);
      lines.push(`${d.getMonth() + 1}月${d.getDate()}日 ${gz}：${wr.stars} 星${wr.notes.length ? `；${wr.notes.join('；')}` : ''}`);
    }
  }
  return lines.join('\n');
}

export const WEALTH_TIERS = ['温饱', '小康', '小富', '中富', '大富'] as const;

/**
 * 财富层次参考档：按几项打分（不是古书原法，是把常用的判断依据量化，免得 AI 一律往中间靠）。
 * 身能担财、财有根有库、食伤生财、财官相生加分；财多身弱、身旺无财、比劫重、好运少扣分。
 */
export function wealthTierScore(b: BaziInfo, dy: DaYunInfo | null): { score: number; tier: (typeof WEALTH_TIERS)[number]; items: string[]; unreliable: boolean } {
  const dm = wxOfGan(b.day.gan);
  const st = strengthOf(b);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const guanWx = (Object.keys(CTRL) as WuXing[]).find((k) => CTRL[k] === dm)!;
  const ps = [b.year, b.month, b.day, b.hour].filter(Boolean) as Pillar[];
  const caiTou = ps.filter((p) => p !== b.day && wxOfGan(p.gan) === caiWx).length;
  const caiRoot = ps.filter((p) => wxOfGan(ZHI_HIDE[p.zhi][0]) === caiWx).length;
  const cai = st.percent[caiWx], shi = st.percent[shiWx], sup = st.supportPct;
  const ys = yongShen(b);
  const good = (dy?.steps ?? []).filter((s) => luckScore(s.ganZhi, ys) >= 1.5);
  const items: string[] = [];
  let score = 0;
  const add = (n: number, why: string) => {
    score += n;
    items.push(`${n > 0 ? '+' : ''}${n} ${why}`);
  };
  const pf = patternFlags(b);
  const congCai = pf.cong?.startsWith('从财') ?? false;
  if (congCai) add(2, '从财倾向，顺财而行');
  else if (sup >= 35 && sup <= 60 && cai >= 15) add(2, '身财大致平衡，担得起财');
  else if (sup < 35 && cai + shi > 55) add(-1, '财多身弱，钱多过手、难守');
  else if (sup > 60 && cai < 10) add(-1, '身旺财轻，有力气没财可抓');
  if (caiTou >= 1) add(1, `财星透干 ${caiTou} 个`);
  if (caiRoot >= 2) add(2, `财星在地支本气 ${caiRoot} 处，根深`);
  else if (caiRoot === 1) add(1, '财星在地支本气 1 处，有根');
  else add(-1, '财星在地支本气无根');
  if (pf.caiDamage.length) add(-Math.min(2, pf.caiDamage.length), `财星受破（${pf.caiDamage.join('；')}）`);
  if (pf.tiaohou?.includes('急需')) add(-1, '调候不足');
  if (!pf.cong) {
    if (ys.caiRole === '喜') add(1, '财星是喜用');
    else if (ys.caiRole === '忌') add(-1, '财星是忌神');
  }
  const ku = KU[caiWx];
  if (ps.some((p) => ku.includes(p.zhi))) add(1, `原局有财库${ku.join('、')}`);
  if (shi > 0 && cai > 0) add(1, '食伤生财成链');
  if (cai > 0 && st.percent[guanWx] > 0) add(1, '财官相生');
  if (st.percent[dm] > 25) add(-1, `比劫约 ${st.percent[dm]}%，分财的多`);
  if (dy) {
    // 大运按引动算：走喜用、并且引动了财星或财库的才算真正的财运
    const wealthy = good.filter((st2) => wealthReading(st2.ganZhi, b, ys).stars >= 4);
    if (wealthy.length >= 3) add(2, `一生财运 4 星以上的大运 ${wealthy.length} 步`);
    else if (wealthy.length >= 1) add(1, `一生财运 4 星以上的大运 ${wealthy.length} 步`);
    else add(-1, '一生没有财运 4 星以上的大运');
    if (wealthy.filter((x) => x.endAge >= 25 && x.startAge <= 55).length >= 2) add(1, '其中至少两步落在 25–55 岁的当打之年');
  }
  const tier = score <= 1 ? '温饱' : score <= 3 ? '小康' : score <= 5 ? '小富' : score <= 7 ? '中富' : '大富';
  return { score, tier, items, unreliable: false };
}

/** 判断财富层次要用的几样：程序列事实并给参考档 */
function wealthLevelFactors(b: BaziInfo, dy: DaYunInfo | null): string[] {
  const dm = wxOfGan(b.day.gan);
  const st = strengthOf(b);
  const caiWx = CTRL[dm];
  const shiWx = GEN[dm];
  const guanWx = (Object.keys(CTRL) as WuXing[]).find((k) => CTRL[k] === dm)!;
  const ps = [b.year, b.month, b.day, b.hour].filter(Boolean) as Pillar[];
  const caiTou = ps.filter((p) => p !== b.day && wxOfGan(p.gan) === caiWx).length;
  const caiRoot = ps.filter((p) => wxOfGan(ZHI_HIDE[p.zhi][0]) === caiWx).length;
  const has = (wx: WuXing) => st.percent[wx] > 0;
  const ys = yongShen(b);
  const goodSteps = (dy?.steps ?? []).filter((s) => wealthReading(s.ganZhi, b, ys).stars >= 4);
  const ws = wealthTierScore(b, dy);
  const out = [
    '判断财富层次用的几样（程序列的事实）：',
    `- 日主${ys.state}（生扶约 ${st.supportPct}%）；用神${ys.yong.join('、')}，财星为${ys.caiRole}`,
    `- 财星透干 ${caiTou} 个，财星在地支本气 ${caiRoot} 处`,
    `- 食伤生财：${has(shiWx) && has(caiWx) ? '原局食伤和财星都有，成链' : '链条不全'}`,
    `- 财官相生：${has(caiWx) && has(guanWx) ? '原局财和官杀都有' : '缺一'}`,
    `- 比劫（分财）约 ${st.percent[dm]}%`,
  ];
  if (dy) out.push(`- 一生大运里财运 4 星以上的有 ${goodSteps.length} 步：${goodSteps.map((s) => `${s.ganZhi}（${s.startAge}–${s.endAge}岁）`).join('、') || '无'}`);
  out.push(`- 程序参考档：${ws.tier}（${ws.items.join('；')}；合计 ${ws.score} 分，≤1 温饱、2–3 小康、4–5 小富、6–7 中富、≥8 大富）`);
  return out;
}
