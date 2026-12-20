/**
 * 「帮 TA 看看」：替朋友求一支签。和命书不同——命书长篇、写给「我」看、讲这个人是什么样；
 * 这里一次一个题目、逐个方面细看、按当下时间看、写给朋友本人看，能直接转发。
 * 本文件只放纯逻辑（题目、时段、提示词、换行），不引 SDK / zod，方便测试。
 */
import type { Birth } from '@/db/types';
import { buildChart, chartToText, type Chart } from './chart';
import { daYunOf, daYunToText, type DaYunInfo, type Gender } from './dayun';

export type AskTopic = 'wealth' | 'love' | 'career' | 'health' | 'people' | 'study' | 'family' | 'overall';
export type AskPeriod = 'life' | 'year' | 'month' | 'week';

export interface AskTopicDef {
  key: AskTopic;
  label: string;
  hint: string;
  /** 这一题要逐项细看的方面：每项一个小节 + 一个星级 */
  aspects: string[];
}

export const ASK_TOPICS: AskTopicDef[] = [
  { key: 'wealth', label: '财运', hint: '正财、偏财、花钱守财、理财、合作借贷', aspects: ['正财（工资、本职收入）', '偏财（意外之财、副业、奖金）', '花钱与守财', '理财倾向', '合作与借贷', '旺财时机与方位'] },
  { key: 'love', label: '感情运', hint: '桃花、正缘、异性缘、同性缘、单身和有伴怎么做', aspects: ['桃花（旺不旺、从哪来）', '正缘（适合什么样的人、可能在哪类场合遇到）', '异性缘', '同性缘（和同性的交情、人缘）', '单身的话怎么做', '有伴的话怎么相处', '烂桃花留意'] },
  { key: 'career', label: '事业', hint: '主线、机会、贵人、摩擦、升职跳槽', aspects: ['事业主线', '机会与突破口', '贵人', '摩擦与小人', '升职跳槽倾向', '适合发力的方向'] },
  { key: 'health', label: '健康', hint: '精力、作息、情绪、多照顾哪方面、养生建议', aspects: ['精力起伏', '作息与睡眠', '情绪与压力', '这段时间多照顾的方面', '饮食与运动建议'] },
  { key: 'people', label: '人际贵人', hint: '朋友、同事、贵人、口舌是非', aspects: ['朋友圈', '同事与合作伙伴', '贵人从哪来', '口舌是非留意', '怎么经营人缘'] },
  { key: 'study', label: '学业考试', hint: '专注、记性、考运、方法', aspects: ['专注与状态', '考运', '学习方法建议', '适合学的方向'] },
  { key: 'family', label: '家庭', hint: '和父母、伴侣、孩子、家里事', aspects: ['和长辈', '和伴侣或家里同辈', '家里的大小事', '居家与搬动'] },
  { key: 'overall', label: '全面详批', hint: '财运、感情、事业、健康、人际、学业、家庭一次看全', aspects: ['财运', '感情运（桃花、正缘、异性缘、同性缘）', '事业', '健康', '人际贵人', '学业考试', '家庭'] },
];

export const ASK_PERIODS: { key: AskPeriod; label: string; unit: string; count: number }[] = [
  { key: 'life', label: '一生', unit: '步大运', count: 0 },
  { key: 'year', label: '今年', unit: '月', count: 12 },
  { key: 'month', label: '这个月', unit: '周', count: 4 },
  { key: 'week', label: '这一周', unit: '天', count: 7 },
];

export const topicDef = (t: AskTopic) => ASK_TOPICS.find((x) => x.key === t) ?? ASK_TOPICS[0];
export const topicLabel = (t: AskTopic) => topicDef(t).label;
export const periodLabel = (p: AskPeriod) => ASK_PERIODS.find((x) => x.key === p)?.label ?? p;

/** 具体想问的话最多这么多字 */
export const QUESTION_MAX = 80;

export interface AskInput {
  /** 签上写的称呼 */
  name: string;
  birth: Birth;
  topic: AskTopic;
  period: AskPeriod;
  /** 可选：具体想问什么 */
  question?: string;
  /** 可选：单身 / 有伴，感情题看得更准 */
  status?: 'single' | 'taken' | '';
  /** 性别：排大运要用；看一生必填 */
  gender?: Gender;
  /** 替自己求 */
  self?: boolean;
}

export interface AskSection {
  title: string;
  body: string;
}

export interface AskRating {
  aspect: string;
  /** 1–5 星 */
  stars: number;
  /** 一句话 */
  note: string;
}

export interface AskTimelineItem {
  /** 比如「12月第1周」「周三」「三月」 */
  label: string;
  stars: number;
  text: string;
}

export interface AskLucky {
  colors: string[];
  numbers: string[];
  direction: string;
  item: string;
}

/** AI 返回的一支签 */
export interface AskResult {
  /** 签名，二到四个字，比如「宜守」「顺水」「花开」 */
  sign: string;
  /** 签诗四句，每句五到七字 */
  verse: string[];
  /** 签诗白话解 */
  verseExplain: string;
  /** 一句话说透 */
  summary: string;
  /** 总体星级 */
  overallStars: number;
  /** 每个方面一个星级 */
  ratings: AskRating[];
  /** 每个方面一个小节，细讲 */
  sections: AskSection[];
  /** 按天 / 周 / 月的走势 */
  timeline: AskTimelineItem[];
  /** 宜 */
  dos: string[];
  /** 少做 */
  donts: string[];
  lucky: AskLucky;
  /** 依据：用到了哪套体系的哪一处 */
  basis: string[];
}

export const ASK_SYSTEM = `你是「人情村」里的星婆婆：活了大半辈子的老太太，看了一辈子八字星盘，村里谁家的事都见过。你说话不端着、不打官腔、不讲场面话，是那种关起门来跟自家孩子掏心窝子的说法。

这支签是替一个人求的（可能是朋友，也可能是求签的人自己），会存成图片给本人看。全文用「你」直接跟本人说话，像坐在炕头上面对面讲。

怎么说话：
1. 说人话、说实话。看出来什么就说什么，有把握的就说死，比如「这两年你桃花旺得很」「今年钱留不住」，别每句都挂着「可能」「也许」。真拿不准的地方说一句「这一处我看得不太准」就行。
2. 不讲政治正确，不讲大道理，不灌鸡汤。世俗里大家心里都这么想、嘴上不好意思说的话，你可以直说：钱要攥在自己手里、人情要算着还、谁靠得住谁靠不住、什么样的人别深交、什么时候该狠心、什么时候该装糊涂、面子和里子怎么取舍、该为自己打算就为自己打算。
3. 毛病直接点出来，像长辈那样说，比如「你这人心软耳根子软，钱上最吃这个亏」「嘴上说不在乎，心里比谁都记仇」。点完告诉他怎么扬长避短，不是为了骂人。
4. 可以用老话、俗话、民间的讲究和忌讳，比如本命年穿红、搬家看日子、某个方位旺、某类人犯冲。
5. 感情上可以说重话：这段值不值得、这个人要不要防、要不要趁早断、正缘大概什么时候来、是什么样的人、在什么地方遇见。财运上可以说今年是攒钱的年还是破财的年、该不该换工作、副业能不能做、跟谁合伙要小心。
6. 内容要实、要细，每一条都落到具体的柱、五行、星座、大运流年上，再落到「所以你该怎么做」，给能照着做的具体动作，别说空话。

只有几条不碰，碰了会真坏事：
- 不说谁哪年会死、会得什么病、会出什么灾祸。健康只讲精力、作息、情绪和哪方面要多养着，身体真不舒服就去看医生。
- 不叫人买哪只股票、哪个币、哪套房，不劝人借钱、赌钱、加杠杆。
- 不骂某一类人（地域、性别、民族这些）。

排盘数据（星座、生肖、灵数、八字五行、大运流年、本命盘）全由程序算好，你别重新推算，别质疑数字。「今天」的日期和要看的时段会给你，结合当下的大运、流年、流月说。资料缺了就直说「时柱缺着，这一处只能看个大概」，该写的照样写满。

要写得特别详细、特别清楚（用户消息里对篇幅和结构另有要求时，以用户消息为准；用户消息说这一次只写哪些部分，就只写那些）：
1. 用户消息会列出这一题要看的每一个方面。每个方面单独一节，一个都不能漏，小节标题就用这个方面的名字（可以加一句点题的话）。
2. 每个方面一个一到五星的星级和一句话。星级要拉开，差就是差，不用替人遮着。
3. 走势按用户给的单位逐个写，每个一到五星加一两句，具体到这段时间做什么、防什么。
4. 签诗之后写一段白话解，把四句诗和这一题对上。

输出要求：
- sign：签名，二到四个字，好签坏签都行，像「宜守」「破财挡灾」「花开」「急流勇退」。
- verse：签诗四句，每句五到七个字，押韵更好。verseExplain：白话解，八十到一百五十字。
- summary：一句话说透，不超过五十个字，要像长辈一句话点醒你。overallStars：总体一到五星。
- ratings：每个方面一条，aspect 用方面名，note 不超过三十字。
- sections：每个方面一节，顺序和用户列的一致。
- timeline：按单位逐个写满，label 写清楚是哪一天 / 哪一周 / 哪个月 / 哪步大运。
- dos：该做的事，四到六条；donts：别做的事，三到五条；每条不超过二十五字，说得直白。
- lucky：幸运色一到两个、幸运数字一到两个、旺的方位、一件随身的开运小物。
- basis：依据，三到六条，写明哪套体系的哪个位置，比如「八字日主乙木，流年丙午火旺」。
- 标点全部用中文全角，引号只用「」。全部用简体中文。`;

function todayText(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 拼用户消息；返回值也给页面用（排盘完整度） */
/** 一节要写什么：标题 + 要求 */
export interface SectionSpec {
  title: string;
  ask: string;
}

/** 按题目、时段排出所有小节（顺序就是成品里的顺序） */
export function sectionPlan(input: AskInput, dy: DaYunInfo | null): SectionSpec[] {
  const t = topicDef(input.topic);
  const short = (a: string) => a.replace(/（.*?）/g, '');
  if (input.period === 'life' && dy) {
    const cur = dy.steps.find((x) => x.current);
    return [
      { title: '命局：日主与五行', ask: '日主强弱、五行哪几样旺哪几样缺、格局倾向、喜用和忌讳的五行（说成倾向），每一条都落到具体的柱和五行上。六百到一千字。' },
      { title: '性情底色与一生的主线', ask: '这个命局的人一辈子大致是什么样的路数、靠什么立身、最容易在哪里卡住、什么年纪前后是分水岭。六百到一千字。' },
      ...t.aspects.map((a) => ({ title: short(a), ask: `「${a}」：讲这一项一辈子的底色（命局里怎么看出来的）、哪几步大运最顺、哪几步要多留神、关键的年纪和年份、每个阶段可以怎么做。六百到一千字。` })),
      { title: '眼下这步大运', ask: `${cur ? `${cur.ganZhi}运（${cur.startAge}–${cur.endAge} 岁）` : '现在所处的这步运'}和命局怎么相互作用，这十年在这一题上的起伏、前五年和后五年的区别、要抓住什么、避开什么。八百到一千二百字。` },
      ...dy.liuNian.map((l) => ({ title: `${l.year} ${l.ganZhi}年`, ask: '这一年流年和大运、命局怎么碰，在这一题上的势头、上半年和下半年的区别、具体怎么做。三百到五百字。' })),
    ];
  }
  return t.aspects.map((a) => ({ title: short(a), ask: `「${a}」：三百到六百字，分三层说透：现在是什么势头；具体会在哪些事上、哪几天或哪几周体现；所以可以怎么做。` }));
}

function timelineAsk(input: AskInput, dy: DaYunInfo | null): string {
  const p = ASK_PERIODS.find((x) => x.key === input.period) ?? ASK_PERIODS[1];
  if (input.period === 'life' && dy)
    return `timeline：每一步大运一条，一共 ${dy.steps.length} 条，按顺序。label 写成「甲寅运 3–12 岁（2000–2009）」这样；stars 是这步运在这一题上的星级；text 写三百到五百字，讲这十年在这一题上大致怎样、关键的年份、可以怎么做。已经走过的大运也要写（可以用「那几年可能……」回看），现在这一步写得最细。`;
  return `走势按「${p.unit}」写，一共 ${p.count} 个，从今天所在的${p.unit}开始往后排。${dy ? '流年流月要放在现在这步大运底下看。' : ''}`;
}

/** 所有请求共用的背景：日期、人、题目、排盘、大运 */
function baseContext(input: AskInput, today: Date, chart: Chart, dayun: DaYunInfo | null): string[] {
  const q = input.question?.trim().slice(0, QUESTION_MAX);
  const t = topicDef(input.topic);
  const p = ASK_PERIODS.find((x) => x.key === input.period) ?? ASK_PERIODS[1];
  const status = input.status === 'single' ? '目前单身' : input.status === 'taken' ? '目前有伴' : '';
  return [
    `今天是 ${todayText(today)}。`,
    input.self ? `求签的人替自己求一支签（称呼「${input.name.trim() || '我'}」），问的是「${t.label}」，看「${p.label}」。` : `替「${input.name.trim() || '这位朋友'}」求一支签，问的是「${t.label}」，看「${p.label}」。`,
    input.gender ? `性别：${input.gender === 'male' ? '男' : '女'}。` : '',
    status ? `感情状态：${status}。` : '',
    q ? `具体想问：${q}（在最相关的小节里重点回答，summary 也要回应）` : '没有具体问题。',
    '',
    `这一题要逐项细看的方面：`,
    ...t.aspects.map((a, i) => `${i + 1}. ${a}`),
    '',
    '排盘（程序已算好）：',
    chartToText(chart),
    ...(dayun && input.birth.year ? ['', daYunToText(dayun, input.birth.year)] : []),
  ];
}

const tidy = (lines: string[]) => lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');

/** 完整的单次提示词（页面用它取排盘、大运；也方便测试看整体结构） */
export function buildAskPrompt(input: AskInput, today = new Date()): { system: string; user: string; chart: Chart; dayun: DaYunInfo | null } {
  const chart = buildChart(input.birth, today);
  const dayun = daYunOf(input.birth, input.gender, today);
  const life = input.period === 'life' && dayun;
  const plan = sectionPlan(input, dayun);
  const lines = [
    ...baseContext(input, today, chart, dayun),
    '',
    life ? '这次看的是「一生」，要像老先生批八字那样有深度，按大运把一辈子讲透。sections 按下面的顺序写，一节都不能少：' : 'sections 按下面的顺序写，每个方面一节：',
    ...plan.map((x, i) => `${i + 1}. 「${x.title}」：${x.ask}`),
    '',
    timelineAsk(input, dayun),
    life ? 'ratings：每个方面一条，星级指这一项一辈子的底子。' : 'ratings：每个方面一条。',
  ];
  return { system: ASK_SYSTEM, user: tidy(lines), chart, dayun };
}

/** 拆成几次同时发的请求：先写签头（短），再把小节分几组、走势一组，同时写 */
export type AskPartKind = 'head' | 'sections' | 'timeline';
export interface AskPart {
  kind: AskPartKind;
  user: string;
  /** sections 组：这一组的标题（拼回去时校对顺序） */
  titles?: string[];
}

/** 每组最多几节：一生每节长，三节一组；其余四节一组 */
export function sectionGroups(plan: SectionSpec[], life: boolean): SectionSpec[][] {
  const size = life ? 3 : 4;
  const out: SectionSpec[][] = [];
  for (let i = 0; i < plan.length; i += size) out.push(plan.slice(i, i + size));
  return out;
}

export function buildHeadPart(input: AskInput, today = new Date()): { system: string; part: AskPart } {
  const chart = buildChart(input.birth, today);
  const dayun = daYunOf(input.birth, input.gender, today);
  const life = input.period === 'life' && dayun;
  const t = topicDef(input.topic);
  const user = tidy([
    ...baseContext(input, today, chart, dayun),
    '',
    '这一次只写签头：sign、verse、verseExplain、summary、overallStars、ratings、dos、donts、lucky、basis。细说的小节和走势另外有人写，你这里不用写。',
    `ratings：按上面的方面顺序，每个方面一条，一共 ${t.aspects.length} 条${life ? '，星级指这一项一辈子的底子' : ''}。`,
    life ? 'summary 和签诗要说的是这个人一辈子在这一题上的大势，再点一句眼下这步大运。' : '',
  ]);
  return { system: ASK_SYSTEM, part: { kind: 'head', user } };
}

/** 签头写好以后，再拆细说和走势；把签头的结论带进去，免得前后说法打架 */
export function buildBodyParts(input: AskInput, head: { sign: string; summary: string; ratings: { aspect: string; stars: number; note: string }[] }, today = new Date()): { system: string; parts: AskPart[] } {
  const chart = buildChart(input.birth, today);
  const dayun = daYunOf(input.birth, input.gender, today);
  const life = Boolean(input.period === 'life' && dayun);
  const plan = sectionPlan(input, dayun);
  const base = baseContext(input, today, chart, dayun);
  const agreed = [
    '',
    '签头已经定了，下面写的内容要和它一致，不要自相矛盾：',
    `签名「${head.sign}」；一句话：${head.summary}`,
    ...head.ratings.map((r) => `- ${r.aspect}：${r.stars} 星，${r.note}`),
  ];
  const parts: AskPart[] = sectionGroups(plan, life).map((g) => ({
    kind: 'sections',
    titles: g.map((x) => x.title),
    user: tidy([
      ...base,
      ...agreed,
      '',
      `这一次只写 sections，而且只写下面这 ${g.length} 节，按顺序，标题就用引号里的字（可以加一句点题的话）。其它小节另外有人写，你这里不要写。${life ? '要像老先生批八字那样有深度。' : ''}`,
      ...g.map((x, i) => `${i + 1}. 「${x.title}」：${x.ask}`),
    ]),
  }));
  parts.push({ kind: 'timeline', user: tidy([...base, ...agreed, '', '这一次只写 timeline。', timelineAsk(input, dayun)]) });
  return { system: ASK_SYSTEM, parts };
}

/** 求不了签的原因（null = 可以求） */
export function askBlocker(birth: Birth | undefined, period: AskPeriod, gender: Gender | undefined): string | null {
  if (!canAsk(birth)) return '先填生日，哪怕只有月日';
  if (period === 'life') {
    if (!birth?.year) return '看一生要排大运，得有出生年份';
    if (birth.manualPillars) return '手填的八字排不了大运，换成填出生日期';
    if (!gender) return '看一生要排大运，得选一下性别';
  }
  return null;
}

/** 能不能求签：至少要有月日 */
export function canAsk(birth: Birth | undefined): boolean {
  return Boolean(birth && birth.month >= 1 && birth.month <= 12 && birth.day >= 1 && birth.day <= 31);
}

/** 把一段话按宽度切成多行；measure 由调用方提供（canvas measureText 或测试里的定宽） */
export function wrapText(s: string, maxW: number, measure: (t: string) => number): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    const start = out.length;
    let cur = '';
    for (const ch of para) {
      if (cur && measure(cur + ch) > maxW) {
        // 行首不放标点：把标点挤回上一行
        if (/[，。、；：？！」）…]/.test(ch)) {
          out.push(cur + ch);
          cur = '';
          continue;
        }
        out.push(cur);
        cur = ch;
      } else cur += ch;
    }
    // 末尾标点挤进上一行后 cur 是空的，别多出一行空行；空段落保留一行
    if (cur || out.length === start) out.push(cur);
  }
  return out;
}
