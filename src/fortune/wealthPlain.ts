/**
 * 财运的「翻译层」：把结论卡里的术语全部换成大白话，再交给写作层。
 * 写作时看不到任何干支、十神、加减分，也就没有术语可抄；写完 wealthCheck 再查一遍漏网的。
 */
import type { YongShen } from './baziData';
import type { AspectRating, Facts, MonthCard, StepCard, YearCard } from './wealthCards';
import type { GejuCard, PalaceCard } from './wealthGeju';

/** 出现就算漏网的术语 */
const JARGON = /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]|[年月日时]柱|[年月日时]支[子丑寅卯辰巳午未申酉戌亥]|[年月日时]干[甲乙丙丁戊己庚辛壬癸]|天干|地支|干支|日主|月令|用神|喜神|忌神|喜用|食神|伤官|食伤|正官|七杀|官杀|正印|偏印|印星|比劫|比肩|劫财|财库|财星|财根|正财|偏财|透干|通根|得令|身弱|身强|格局|成格|格成|流月|流年|大运|岁运|三刑|六合|半合|伏吟|五行|八字|做功|宫位/g;
/** 打分的痕迹 */
const SCORING = /[+＋]\s*[12]|加分|减分|扣分|基础分|[1-5]\s*(?:颗)?星|支撑\s*\d/g;

/** 一段话里漏出来的术语和打分痕迹 */
export function leaksIn(text: string): string[] {
  // 「自己未来」「知己」里的「己」不是天干
  const t = text.replace(/[自知]己/g, '　');
  return [...new Set([...(t.match(JARGON) ?? []), ...(t.match(SCORING) ?? [])])];
}

const CATEGORY: Record<string, string> = {
  真难: '难，宜守不宜攻',
  '动荡，但撑得住': '变动大，但撑得过去',
  机会多但人累: '机会多，但人累，量要控制',
  '顺，接得住': '顺，钱来了也接得住',
  偏动荡: '起伏偏多',
  有财机: '有赚钱的机会',
  平稳: '平稳',
  平淡: '平淡，没有大机会也没有大坎',
};

/** 一句话好坏 */
export const plainCategory = (f: Facts) => CATEGORY[f.category] ?? f.category;

/** 签上走势那一行：好坏 + 最要紧的两点 */
export const plainLine = (f: Facts, ys: YongShen) =>
  `${plainFacts(f, ys).split('；').filter((x) => !x.startsWith('容易有变动')).slice(0, 3).join('；')}。`;

/** 变动落在生活的哪一块 */
const AREA: Record<string, string> = {
  年: '家里和老底子',
  月: '工作、平台和给钱的人',
  日: '自己的生活节奏和身边最近的人',
  时: '手上正做的事和往后的打算',
};

/** 一步运 / 一年 / 一月 / 一天：只留对钱有用的几句 */
export function plainFacts(f: Facts, ys: YongShen): string {
  const out: string[] = [CATEGORY[f.category] ?? f.category];
  if (f.tkdc) out.push('变动特别大');
  const areas = new Set<string>();
  for (const r of f.rels) {
    const m = r.match(/^.(?:冲|刑|害)(年|月|日|时)[干支]/);
    if (m) areas.add(AREA[m[1]]);
  }
  if (areas.size) out.push(`容易有变动的地方：${[...areas].slice(0, 2).join('、')}`);
  if (f.support === 0) out.push('没什么助力，得靠自己扛');
  else if (f.support >= 2) out.push('有助力，心里有底');
  if (f.caiXian.some((x) => /透干|坐/.test(x))) out.push(ys.caiRole === '忌' ? '赚钱的机会看得见，但赚得费神' : '赚钱的机会看得见，也实在');
  if (f.caiXian.includes('食伤生财')) out.push('靠本事和点子能换到钱');
  if (f.kuOpened) out.push('大笔进、大笔出，不等于赚到');
  else if (f.caiXian.some((x) => /到$/.test(x))) out.push('适合攒钱');
  if (f.biJie) out.push('留心有人来分钱');
  return out.join('；');
}

const MONTH_RANGE: Record<string, string> = {
  寅: '2月初到3月初', 卯: '3月初到4月初', 辰: '4月初到5月初', 巳: '5月初到6月初', 午: '6月初到7月初', 未: '7月初到8月初',
  申: '8月初到9月初', 酉: '9月初到10月初', 戌: '10月初到11月初', 亥: '11月初到12月初', 子: '12月初到次年1月初', 丑: '次年1月初到2月初',
};
const monthRange = (zhi: string) => MONTH_RANGE[zhi] ?? '';

export function plainStep(s: StepCard, ys: YongShen): string {
  return `${s.step.startAge}–${s.step.endAge}岁（${s.step.startYear}–${s.step.endYear}）${s.step.current ? '【现在】' : ''}：${plainFacts(s, ys)}`;
}

export function plainYear(c: YearCard, ys: YongShen): string {
  return `${c.year}年（${c.age}岁）：${plainFacts(c, ys)}`;
}

/** 月份只要一句：好坏，加上变动在哪 */
function briefMonth(m: MonthCard): string {
  const a = m.rels.map((r) => r.match(/^.(?:冲|刑|害)(年|月|日|时)[干支]/)?.[1]).find(Boolean);
  return `${CATEGORY[m.category] ?? m.category}${a ? `，多半在${AREA[a]}上` : ''}`;
}

/** 一年里难的月份、好用的月份；相邻的连成一段 */
export function plainMonths(ms: MonthCard[], hard: string[]): string {
  const isHard = (m: MonthCard) => hard.includes(m.label);
  const hards = ms.filter(isHard).map((m) => `${monthRange(m.gz[1])}（${briefMonth(m)}）`);
  const goods: string[] = [];
  for (let i = 0; i < ms.length; i++) {
    const ok = (m?: MonthCard) => Boolean(m && !isHard(m) && m.stars >= 4 && m.shake <= 2);
    if (!ok(ms[i])) continue;
    let e = i;
    while (ok(ms[e + 1])) e++;
    goods.push(`${monthRange(ms[i].gz[1]).split('到')[0]}到${monthRange(ms[e].gz[1]).split('到')[1]}`);
    i = e;
  }
  return `要留神的月份：${hards.join('、') || '没有特别的'}；好用的月份：${goods.join('、') || '没有特别突出的'}`;
}

const WHY: [RegExp, string][] = [
  [/^食伤透干/, '有本事、有点子，拿得出手'],
  [/^财有本气根/, '赚钱的底子扎实'],
  [/^有财库/, '存得住一部分钱'],
  [/^身弱/, '精力跟不上，接多了会累'],
  [/^正财透干/, '稳定进账的路子清楚'],
  [/^正财在地支/, '稳定收入有底子'],
  [/^偏财透干/, '外面的活钱和机会看得见'],
  [/^偏财有本气根/, '活钱拿得到手'],
  [/^食伤生财/, '本事能直接换成钱'],
  [/^财库在原局/, '存下的钱容易被突然的事打散'],
  [/^比劫透干/, '身边容易有人来分钱'],
  [/^比劫占比/, '来分钱的人还不止一个'],
];

/** 一项的长处和短处 */
export function plainRating(r: AspectRating): string {
  const good: string[] = [];
  const bad: string[] = [];
  for (const w of r.why) {
    const m = w.match(/^([+-]?\d+)\s+(.*)$/);
    if (!m) continue;
    const t = WHY.find(([re]) => re.test(m[2]))?.[1];
    if (t) (m[1].startsWith('-') ? bad : good).push(t);
  }
  const level = r.stars >= 4 ? '强项' : r.stars === 3 ? '中等' : '弱项';
  return `${level}。${good.length ? `长处：${good.join('；')}。` : ''}${bad.length ? `短处：${bad.join('；')}。` : ''}`;
}

const STATE: Record<YongShen['state'], string> = {
  身弱: '精力和底气偏弱，一次接太多会垮，适合少而精',
  偏弱: '精力稍欠，别把自己排得太满',
  中和: '不强不弱，稳着来最合适',
  偏强: '扛得住事，机会来了接得动',
  身强: '精力足、主意正，闲着反而容易乱花',
  从弱: '顺着大势走最省力，硬扛反而费劲',
  专旺: '主意很正，按自己的路走最顺，被人管着就别扭',
};

const FLAW: [RegExp, string][] = [
  [/枭神/, '顾虑太多，本事使不痛快'],
  [/食神泄身/, '太拼的时候会把自己掏空'],
  [/伤官见官/, '容易跟规矩或上面的人顶着来'],
  [/财多身弱/, '机会比精力多，接多了扛不住'],
  [/分财|被分/, '钱露在外面，容易被人分走'],
  [/官杀混杂/, '同时被几头的要求拉扯'],
  [/财生杀/, '钱越多压力越大'],
  [/七杀无制/, '压力大，缺个出口'],
  [/杀重难化/, '压力重，又少人托底'],
  [/财破印/, '忙着赚钱时容易丢了学习和靠山'],
  [/无官无财/, '劲头足，但缺方向'],
  [/月令被冲/, '做事的环境老在变'],
];

const NOTE: [RegExp, string][] = [
  [/^财坐日支/, '钱在自己手边，自己拿得到'],
  [/^日支.合/, '能把外面的钱拉到自己身边'],
  [/^偏印透干/, '想得太多，会耽误出手'],
  [/被冲/, '钱来得急，走得也急'],
  [/^比劫透干/, '到手的钱容易分出去一些'],
];

const FROM: Record<string, string> = { 年: '家里和早年攒下的底子', 月: '工作、平台和给钱的人', 日: '自己手里', 时: '自己做出来的东西，越往后越明显' };

/** 这个人和钱的关系：底子、来路、毛病 */
export function plainBase(ys: YongShen, g: GejuCard, p: PalaceCard): string[] {
  const from = [...new Set(p.cai.map((c) => FROM[c[0]]).filter(Boolean))];
  const flaws = g.flaws.map((x) => FLAW.find(([re]) => re.test(x))?.[1]).filter(Boolean);
  const notes = p.notes.map((x) => NOTE.find(([re]) => re.test(x))?.[1]).filter(Boolean);
  const level = g.level === '格成而清' ? '有一条清楚的赚钱主路，没什么大毛病' : g.level === '格成但有病' ? '赚钱的主路是对的，但有一处卡着' : '没有一条现成的主路，要靠自己拼，也看赶上什么时候';
  return [
    `本人的状态：${STATE[ys.state]}`,
    `主路：${level}`,
    `适合怎么赚：${g.earn.replace(/财是[正偏]财，/, '')}`,
    ...(flaws.length ? [`卡在哪：${flaws.join('；')}`] : []),
    `钱从哪来：${from.join('、') || '没有现成的来路，要靠后天遇上的机会'}`,
    `本事换钱：${p.efficiency === '高' ? '很直接' : p.efficiency === '中' ? '换得到，但要绕一道' : '本事和钱不直接挂钩，要借平台或别人的路子'}`,
    ...notes.map((n) => `还有：${n}`),
    `钱和人的关系：${ys.caiRole === '忌' ? '钱越多越操心，得先顾好人，钱才留得住' : ys.caiRole === '喜' ? '钱对本人是助力，机会来了可以主动些' : '钱来不来都不太影响状态，平常心就好'}`,
  ];
}
