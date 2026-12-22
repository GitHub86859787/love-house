/**
 * 财运的另外两个角度，全部按固定规则在代码里算：
 * - 格局（子平）：月令定格，看成没成、有没有病，给出层次的三种说法和「钱靠什么来」。
 * - 宫位与做功（盲派）：财落在哪一柱；日主 → 食伤 → 财这条链通不通、隔得远不远。
 * 不出金额、不分富几等。
 */
import type { BaziInfo, Pillar } from './chart';
import { CHONG, HE6, KU, CTRL, ZHI_HIDE, pairKey, tenGod, wxOfGan, type YongShen } from './baziData';

export type GejuLevel = '格成而清' | '格成但有病' | '格局不成';

export interface GejuCard {
  /** 例：食神生财格 */
  name: string;
  /** 依据：月令哪个字、透没透 */
  from: string;
  helps: string[];
  flaws: string[];
  level: GejuLevel;
  levelText: string;
  /** 钱靠什么来 */
  earn: string;
}

export interface PalaceCard {
  /** 财落在哪些宫位 */
  cai: string[];
  ku: string[];
  /** 日主 → 食伤 → 财 */
  chain: string;
  efficiency: '高' | '中' | '低';
  notes: string[];
}

const CAI = ['正财', '偏财'];
const GUAN = ['正官', '七杀'];
const SHI = ['食神', '伤官'];
const YIN = ['正印', '偏印'];
const BI = ['比肩', '劫财'];
/** 日干的禄、阳刃所在的月支 */
const LU: Record<string, string> = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
const REN: Record<string, string> = { 甲: '卯', 丙: '午', 戊: '午', 庚: '酉', 壬: '子' };
const PALACE = ['年柱（祖上、早年，离你远）', '月柱（父母、工作平台）', '日支（自己手里、配偶）', '时柱（晚年、子女、下属、自己的产出）'];

const EARN: Record<string, string> = {
  食神: '靠手艺、判断、眼光和才华',
  伤官: '靠表达、技术、创意，能说会卖',
  正财: '靠稳定的收入、经营和管理',
  偏财: '靠投资、交易、做生意这类流动的钱',
  正官: '靠平台、职位，在规矩里往上走',
  七杀: '靠闯、扛压力，在竞争里抢',
  正印: '靠资质、专业、贵人和平台',
  偏印: '靠偏门的专长、研究和冷门本事',
  建禄: '靠自己打拼，白手起家',
  阳刃: '靠魄力和硬拼',
};

function pillars(b: BaziInfo): (Pillar | null)[] {
  return [b.year, b.month, b.day, b.hour];
}

export function gejuOf(b: BaziInfo, ys: YongShen): GejuCard {
  const dg = b.day.gan;
  const god = (g: string) => tenGod(dg, g);
  const touGans = [b.year, b.month, b.hour].filter(Boolean).map((p) => (p as Pillar).gan);
  const allHidden = pillars(b).filter(Boolean).flatMap((p) => ZHI_HIDE[(p as Pillar).zhi]);
  const tou = (gods: string[]) => touGans.some((g) => gods.includes(god(g)));
  const has = (gods: string[]) => tou(gods) || allHidden.some((g) => gods.includes(god(g)));
  /** 透干或在地支本气，力量够得上 */
  const hasMain = (gods: string[]) => tou(gods) || pillars(b).some((p) => p && gods.includes(god(ZHI_HIDE[p.zhi][0])));
  const weak = ys.state === '身弱' || ys.state === '偏弱';

  const mz = b.month.zhi;
  const hides = ZHI_HIDE[mz];
  // 月令是日干的禄 / 刃，按建禄、阳刃论；否则透出哪个取哪个（比劫除外），都不透取本气
  const isLu = LU[dg] === mz;
  const isRen = REN[dg] === mz;
  const notBi = hides.filter((h) => !BI.includes(god(h)));
  const picked = isLu || isRen ? hides[0] : notBi.find((h) => touGans.includes(h)) ?? (BI.includes(god(hides[0])) ? notBi[0] ?? hides[0] : hides[0]);
  const k = hides.indexOf(picked);
  const ti = [b.year, b.month, b.hour].findIndex((p) => p?.gan === picked);
  const where = ti >= 0 ? `透${'年月时'[ti]}干` : '不透，取本气';
  const from = `月令${mz}${['本气', '中气', '余气'][k]}${picked}（${god(picked)}）${where}`;
  let base = god(picked);
  if (isLu) base = '建禄';
  else if (isRen) base = '阳刃';
  else if (BI.includes(base)) base = '建禄';

  const helps: string[] = [];
  const flaws: string[] = [];
  let formed = false;
  let name = `${base}格`;

  switch (base) {
    case '食神':
      if (has(CAI)) helps.push('食神生财');
      if (hasMain(['七杀'])) helps.push('食神制杀');
      if (!helps.length && !weak) helps.push('身强，食神泄秀');
      if (tou(['偏印']) && !tou(CAI)) flaws.push('偏印透干，枭神夺食');
      if (weak) flaws.push('身弱，食神泄身太过');
      formed = helps.length > 0;
      if (helps[0] === '食神生财' || helps[0] === '食神制杀') name = `${helps[0]}格`;
      break;
    case '伤官':
      if (has(CAI)) helps.push('伤官生财');
      if (has(YIN) && weak) helps.push('伤官配印');
      if (tou(['正官']) && !tou(YIN)) flaws.push('伤官见官');
      formed = helps.length > 0;
      if (helps.length) name = `${helps[0]}格`;
      break;
    case '正财':
    case '偏财':
      if (has(SHI)) helps.push('食伤生财');
      if (has(['正官']) && !weak) helps.push('财旺生官');
      if (!weak) helps.push('身能任财');
      if (weak) flaws.push('财多身弱，担不住');
      if (tou(BI) && !tou(GUAN)) flaws.push('比劫透干又没有官杀管着，分财');
      formed = !weak;
      break;
    case '正官':
      if (has(CAI)) helps.push('财生官');
      if (has(YIN)) helps.push('官印相生');
      if (tou(['伤官']) && !tou(YIN)) flaws.push('伤官见官');
      if (tou(['七杀'])) flaws.push('官杀混杂');
      formed = helps.length > 0 && !flaws.includes('伤官见官');
      break;
    case '七杀':
      if (has(['食神'])) helps.push('食神制杀');
      if (has(YIN)) helps.push('杀印相生');
      if (tou(CAI) && weak) flaws.push('财生杀，身弱难当');
      if (!helps.length) flaws.push('七杀无制');
      if (weak && !tou(YIN)) flaws.push('身弱，印不透，杀重难化');
      formed = helps.length > 0;
      if (helps.length) name = `${helps[0]}格`;
      break;
    case '正印':
    case '偏印':
      if (has(GUAN)) helps.push('官印相生');
      if (!weak && has(SHI)) helps.push('印旺，用食伤泄秀');
      if (tou(CAI) && !tou(BI)) flaws.push('财星透干，财破印');
      if (base === '偏印' && tou(['食神']) && !tou(CAI)) flaws.push('枭神夺食');
      formed = helps.length > 0;
      break;
    default: // 建禄 / 阳刃
      if (tou(GUAN)) helps.push('透官杀，有管束');
      if (has(CAI) && has(SHI)) helps.push('食伤生财');
      if (!helps.length) flaws.push('无官无财，比劫空旺');
      if (tou(CAI) && !tou(GUAN)) flaws.push('比劫多，财露在外容易被分');
      formed = helps.length > 0;
  }
  const chongMonth = pillars(b).filter((p, i) => p && i !== 1 && CHONG.has(pairKey((p as Pillar).zhi, mz))).map((p) => (p as Pillar).zhi);
  if (chongMonth.length) flaws.push(`月令被冲（${chongMonth[0]}冲${mz}），格局受损`);
  const special = ys.method.replace(/调候为先，|为辅/g, '');
  if (/专旺|从/.test(special)) {
    // 从格、专旺格不按普通格局论成败：顺着旺的一方就是成
    return {
      name: special, from: `整张盘一方独旺，按${special}看（${from}）`, helps: ['顺着旺的那一方走'], flaws: [], level: '格成而清',
      levelText: '格局成了，也干净：顺势的时候钱能做大，逆势的运要收着',
      earn: special.includes('财') ? EARN.偏财 : special.includes('杀') || special.includes('官') ? EARN.正官 : special.includes('儿') ? EARN.食神 : EARN.建禄,
    };
  }

  const level: GejuLevel = !formed ? '格局不成' : flaws.length ? '格成但有病' : '格成而清';
  const levelText =
    level === '格成而清' ? '格局成了，也干净：这条路上的钱能做大，关键在把本事放大'
    : level === '格成但有病' ? `格局成了，但有毛病（${flaws.join('；')}）：做得起来，卡在这一处，得补上`
    : '格局没成：钱不是靠一条主线来的，更看大运和自己去拼';

  let earn = EARN[base] ?? '靠自己';
  if (helps.some((h) => /生财/.test(h)) && base !== '偏财' && base !== '正财') {
    earn += tou(['偏财']) ? '；财是偏财，偏向投资、交易、流动的钱' : tou(['正财']) ? '；财是正财，偏向稳定到手的钱' : '';
  }
  return { name, from, helps, flaws, level, levelText, earn };
}

export function palaceOf(b: BaziInfo): PalaceCard {
  const dg = b.day.gan;
  const dm = wxOfGan(dg);
  const caiWx = CTRL[dm];
  const god = (g: string) => tenGod(dg, g);
  const ps = pillars(b);
  const cai: string[] = [];
  const caiIdx: number[] = [];
  const shiIdx: number[] = [];
  const shiTxt: string[] = [];
  const caiTxt: string[] = [];
  const faint: string[] = [];
  ps.forEach((p, i) => {
    if (!p) return;
    if (i !== 2 && CAI.includes(god(p.gan))) { cai.push(`${PALACE[i]}：天干${p.gan}${god(p.gan)}透`); caiIdx.push(i); caiTxt.push(`${p.gan}`); }
    ZHI_HIDE[p.zhi].forEach((h, k) => {
      if (!CAI.includes(god(h))) return;
      if (k === 0) { cai.push(`${PALACE[i]}：${p.zhi}本气${h}${god(h)}`); caiIdx.push(i); caiTxt.push(p.zhi); }
      else faint.push(`${PALACE[i]}：${p.zhi}藏${h}${god(h)}（力量小）`);
    });
    if (i !== 2 && SHI.includes(god(p.gan))) { shiIdx.push(i); shiTxt.push(p.gan); }
    if (SHI.includes(god(ZHI_HIDE[p.zhi][0]))) { shiIdx.push(i); shiTxt.push(p.zhi); }
  });
  if (!cai.length) cai.push(...faint);
  const ku = KU[caiWx].flatMap((z) => ps.map((p, i) => (p?.zhi === z ? `${PALACE[i].replace(/（.*/, '')}的${z}` : '')).filter(Boolean));

  const notes: string[] = [];
  const touGans = [b.year, b.month, b.hour].filter(Boolean).map((p) => (p as Pillar).gan);
  if (CAI.includes(god(ZHI_HIDE[b.day.zhi][0]))) notes.push(`财坐日支${b.day.zhi}：财在自己手里，自己拿得到`);
  const dayHe = ps.filter((p, i) => p && i !== 2 && HE6[pairKey(p.zhi, b.day.zhi)] && CAI.includes(god(ZHI_HIDE[p.zhi][0])));
  if (dayHe.length) notes.push(`日支${b.day.zhi}合${dayHe[0]!.zhi}：把外面的财合到身边`);
  const cut = touGans.some((g) => god(g) === '偏印');
  if (cut) notes.push('偏印透干：截住食伤，本事变成钱要多绕一道');
  const caiChong = caiIdx.filter((i) => ps.some((p, j) => p && j !== i && CHONG.has(pairKey(p.zhi, ps[i]!.zhi))));
  if (caiChong.length) notes.push(`财所在的${ps[caiChong[0]]!.zhi}被冲：财来得急，也走得急`);
  if (touGans.some((g) => BI.includes(god(g)))) notes.push('比劫透干：到手的钱要分一些出去');

  let chain: string;
  let efficiency: PalaceCard['efficiency'];
  if (!shiIdx.length || !caiIdx.length) {
    chain = `日主${dg} → ${shiIdx.length ? `食伤（${shiTxt.join('、')}）` : '食伤（原局没有）'} → ${caiIdx.length ? `财（${caiTxt.join('、')}）` : '财（原局没有本气）'}：链是断的`;
    efficiency = '低';
  } else {
    const gap = Math.min(...shiIdx.flatMap((i) => caiIdx.map((j) => Math.abs(i - j))));
    const toDay = Math.min(...shiIdx.map((i) => Math.abs(i - 2)));
    const near = gap <= 1 && toDay <= 1;
    chain = `日主${dg} → 食伤（${shiTxt.join('、')}）→ 财（${caiTxt.join('、')}）：链是通的，${near ? '挨得近，本事能直接变成钱' : '隔得有点远，要绕一绕'}`;
    efficiency = near && !cut && !caiChong.length ? '高' : '中';
  }
  return { cai, ku, chain, efficiency, notes };
}

export function gejuText(g: GejuCard): string[] {
  return [
    `格局：${g.name}（${g.from}）`,
    `成格的条件：${g.helps.join('、') || '无'}`,
    `毛病：${g.flaws.join('、') || '无'}`,
    `层次（照抄）：${g.level}——${g.levelText}`,
    `钱靠什么来：${g.earn}`,
  ];
}

export function palaceText(p: PalaceCard): string[] {
  return [
    `财落的宫位：${p.cai.join('；') || '原局没有财'}`,
    `财库：${p.ku.join('、') || '原局没有'}`,
    `做功：${p.chain}；效率${p.efficiency}`,
    ...p.notes.map((n) => `- ${n}`),
  ];
}
