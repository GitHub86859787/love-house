/**
 * 「帮 TA 看看」：替朋友求一支签。和命书不同——命书长篇、写给「我」看、讲这个人是什么样；
 * 这里一次一个题目、逐个方面细看、按当下时间看、写给朋友本人看，能直接转发。
 * 本文件只放纯逻辑（题目、时段、提示词、换行），不引 SDK / zod，方便测试。
 */
import type { Birth } from '@/db/types';
import { buildChart, chartToText, type Chart } from './chart';
import { daYunOf, daYunToText, type DaYunInfo, type Gender } from './dayun';
import { baziDetailText, topicFocusText } from './baziData';
import { buildWealthPrompt, type WealthPromptOut } from './wealthPrompt';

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
  { key: 'wealth', label: '财运', hint: '财来的势头、哪几年进哪几年漏、正财偏财、聚财破财', aspects: ['财运的势头（一生 / 这段时间是旺是弱、起落在哪）', '稳定的收入（稳稳到手的钱）', '生意和外快（意外之财、外来的钱）', '存不存得住钱（留不留得住、在哪漏）', '合伙与借贷', '旺财的时机与方位'] },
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
  /** 可选：做什么行业 */
  job?: string;
  /** 可选：先说几件过去的事对一对（财运） */
  pastCheck?: boolean;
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

export const ASK_SYSTEM = `你是「人情村」里的占卜师星婆婆：年长的老奶奶，看星星也种地，口吻轻松、温和、带点神秘感，像在田埂上聊天。但内容一定要实、要细、要清楚，让人一看就知道这段时间该怎么过。

用户在替一位朋友求签（也可能是替自己求）。这支签会被保存成图片，直接给本人看。所以：
- 全文对朋友说话，用「你」称呼朋友；不要出现「你的朋友」「TA」「你可以多让着他」这类写给求签人的话。
- 排盘数据（星座、生肖、灵数、八字五行、本命盘）全部由程序算好，你不要重新推算，不要质疑数字。
- 「今天」的日期、要看的时段会给你；结合当下的流年、流月、流日看，说的是「这段时间」的走向。

要写得特别详细、特别清楚（用户消息里对篇幅和结构另有要求时，以用户消息为准）：
1. 用户消息会列出这一题要看的每一个方面。每个方面都要单独一个小节，一个都不能漏，小节标题就用这个方面的名字（可以加一句点题的话）。
2. 每个小节写三百到六百字，分三层说透：现在是什么势头（落到具体的星座、柱、五行、灵数上）；这段时间具体会在哪些事上体现、哪几天或哪几周更明显；所以可以怎么做（给能照着做的具体动作，比如时间、场合、说法、数字范围以外的取舍）。
3. 每个方面再给一个一到五星的星级和一句话，星级要拉开，不要全是三四星；低星的写成「这段时间要多留神」，不吓人。
4. 走势：按用户给的单位（天 / 周 / 月）逐个写，每个一到五星加一两句，要具体到这一天 / 这一周 / 这个月适合做什么、留意什么。
5. 签诗之后写一段白话解，把四句诗和这一题对上。

可以谈财运、感情、健康，但只谈倾向和做法，不下定论：
1. 一律用「可能」「倾向」「也许」「我看」这样的口吻，但内容要具体，不要虚。
2. 财运：财运讲的是「运」——钱来的势头是旺是弱、哪几年（哪几个月、哪几周）进、哪几年漏、来的是正财还是偏财、什么时候该守什么时候该进、聚不聚得住、旺财的方位。不要预设这个人是上班的、做生意的还是学生，不说工资、加薪、领导、跳槽、绩效这类只适用于某一种人的话，用「进账」「到手的钱」「外来的钱」这样谁都适用的说法；只有用户在具体问题里自己说了身份，才照着他的身份说。不报具体金额，不说会不会中奖、发财或破产，不推荐买卖任何具体的股票、基金、币或房子，不建议借贷、加杠杆。
3. 感情：可以细说桃花旺衰和多半从哪类场合来；正缘是什么样的人（性格、做事方式、可能的职业气质、相处起来的感觉）、可能在哪类场合遇到、哪段时间更容易遇到；异性缘和同性缘（同性缘指和同性之间的交情和人缘）各自怎样；单身怎么做、有伴怎么相处；烂桃花有什么苗头。不断言具体哪天遇到谁，不断言会不会结婚、离婚、分手、复合，不评判任何具体的人。
4. 健康：只谈精力、作息、睡眠、情绪压力、按五行这段时间多照顾哪方面（比如睡眠、肠胃、肩颈、眼睛、皮肤这类日常保养方向），给饮食、运动、作息上的建议。不预测任何疾病、手术、意外、寿命，不说「会生病」，不替代医生。健康小节的最后一句固定写：身体有不舒服，别等签，去看医生。
5. 不涉及寿命、灾祸、意外、官司。
6. 不给负面人格标签（不用「自私」「懒惰」这类词），难处说成「这段时间要留意……」。
7. 资料不完整时坦白：没有时辰就说「时柱缺着，这一处只能看个大概」，但该写的方面照样写满。

照着命盘算，前后说一致：
1. 用户消息里的「命盘细节」是程序算好的：藏干、十神、五行力量、旺衰依据、冲合刑害、流年表、流月、流日。提到哪一年就用流年表里那一年的干支；冲合刑害只说表里标出来的，表里没有的关系不要说；不要自己推算干支。
2. 身强还是身弱、用神喜神忌神，以「命盘细节」里程序定好的「喜用神」为准，不要自己另定；全篇照这个说，不要前面说身不弱、后面又说要靠运来帮身。大运、流年后面标的「顺 / 平 / 逆」就是这一步、这一年对这张盘的好坏，说好坏时跟着它走。同一步大运、同一年在不同小节里的好坏要一致；同一个方位、同一样五行，不能这里说要补、那里又说要避。

只谈这一题：
1. 问的是哪一题就只看哪一题，用户消息里的「这一题的专项看点」就是这一题该看的盘：比如问财运，就围着财星、财库、食伤生财、比劫夺财、身能不能担财和这几样被大运流年引动的年份来讲。
2. 命局只讲跟这一题有关的那部分；性格、感情、健康这些别的事，只有直接影响这一题时才提一句，不展开。每个小节、每步大运、每一年都要落回这一题上。

说具体的，不说谁都成立的话：
1. 每一个判断都写出在盘里的出处：哪一柱、哪个十神、哪步大运、哪一年和原局怎么冲合。
2. 不说放在谁身上都成立的话，比如「你心软」「人前开朗、夜里想得多」「怕尴尬」这类，要说就落到盘里的出处，并说出这一点在你身上具体会怎么表现。
3. 已经走过的大运和年份，点出具体哪一年可能发生过什么样的事、到什么程度，让本人能对照着验证。

输出要求：
- sign：签名，二到四个字，像「宜守」「顺水推舟」「花开」，不用「下签」「凶」这类字。
- verse：签诗四句，每句五到七个字，押韵更好。verseExplain：白话解，八十到一百五十字。
- summary：一句话说透，不超过五十个字；看一生的财运时，summary 里要点明财的结构强在哪、弱在哪。overallStars：总体一到五星。
- ratings：每个方面一条，aspect 用方面名，note 不超过三十字。
- sections：每个方面一节，顺序和用户列的一致。
- timeline：按单位逐个写满（七天 / 四周 / 十二个月），label 写清楚是哪一天 / 哪一周 / 哪个月。看财运时，每一项的星级以程序给的「财运参考」星级为准，最多上下差一星。
- dos：宜做的事，四到六条；donts：这段时间少做的事，三到五条；每条不超过二十五字。
- lucky：幸运色一到两个、幸运数字一到两个、旺的方位、一件随身的开运小物。
- basis：依据，三到六条，写明哪套体系的哪个位置，比如「八字日主乙木，流年丙午火旺」。
- 标点全部用中文全角，引号只用「」。全部用简体中文。`;

function todayText(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 看一生时开头两节：按题目换成这一题的看法，不讲泛泛的命局和性格 */
const LIFE_OPENERS: Record<AskTopic, [string, string]> = {
  wealth: [
    '「财富格局：财的结构与强弱」：先说清是什么财格（比如身旺财旺、财多身弱、食伤生财、财官相生、比劫夺财、财库逢冲这类，按「财的结构」来定，可以是几种的组合）；再按「身（担不担得住）→ 食伤（生财的本事）→ 财（露不露、有没有根和库）」这条链一层一层讲，哪一层强、哪一层断，财星在这张盘里是喜还是忌、在哪、透不透、财库开没开，一生有几步财运好的大运落在哪个年纪；最后说这张盘的钱最适合怎么挣、最容易在哪儿漏。不说「小富」「中富」这类档次，也不说具体金额，八字只看得出结构强弱，看不出绝对数目；也不要只说「不错」「有福」这种含糊话。八百到一千二百字。',
    '「你和钱的缘分：一生财运的起落」：照「每步大运对这一题的引动」里每步运的财运参考星级来讲，这一辈子财运是先弱后旺还是先旺后弱、哪几步运财最旺、哪个年纪是分水岭、最容易在什么时候破财，星级高低和你说的好坏要对得上；性格只讲跟钱直接有关的那部分。六百到一千字。',
  ],
  love: [
    '「情在命里：配偶星、夫妻宫与桃花」：配偶星在哪、旺不旺、和日主是生是克，夫妻宫坐什么、被冲被合没有，桃花在哪、旺不旺；正缘大概是什么样的人。六百到一千字。',
    '「你的情路：一生感情的起落」：感情上早还是晚、哪几个年纪是关口、最容易栽在哪类人哪类事上；性格只讲跟感情直接有关的那部分。六百到一千字。',
  ],
  career: [
    '「事业在命里：官杀、印绶与食伤」：官杀、印、食伤各在哪、旺不旺、怎么配合，适合在体制里往上走还是靠手艺和产出吃饭，月柱的事业环境怎样。六百到一千字。',
    '「你吃哪碗饭：一生事业的起落」：适合的行当和角色、哪个年纪起势、哪几个年纪是转折；性格只讲跟事业直接有关的那部分。六百到一千字。',
  ],
  health: [
    '「身体在命里：五行偏枯与日主强弱」：哪样五行太旺、哪样太弱，对应日常要多养的方面，七杀攻不攻身，印星护不护身。六百到一千字。',
    '「你该怎么养：一生精力的起落」：哪几个年纪精力最好、哪几段最容易透支，作息、饮食、运动上一辈子该守的规矩。六百到一千字。',
  ],
  people: [
    '「人缘在命里：比劫、印星与官杀」：朋友同辈多不多、帮你还是分你，贵人从哪来，上司和规矩对你是压还是托。六百到一千字。',
    '「你的人缘：一生人际的起落」：哪几个年纪贵人多、哪几段容易犯小人、该跟哪类人深交；性格只讲跟人际直接有关的那部分。六百到一千字。',
  ],
  study: [
    '「读书在命里：印星与食伤」：印星和食伤在哪、旺不旺，靠死记还是靠悟性，适合学什么。六百到一千字。',
    '「你的学运：一生读书考试的起落」：哪几个年纪考运好、哪几段容易分心，怎么学最对路。六百到一千字。',
  ],
  family: [
    '「家在命里：父母、配偶、子女各在哪」：印星（母）、财星（父）、夫妻宫、子女宫各坐什么、和日主的关系，祖上（年柱）给的底子。六百到一千字。',
    '「你的家：一生家里事的起落」：哪几个年纪家里事多、哪几段要多顾家、跟哪位家里人缘分最深；性格只讲跟家直接有关的那部分。六百到一千字。',
  ],
  overall: [
    '「命局：日主与五行」：日主强弱、五行哪几样旺哪几样缺、格局倾向、喜用和忌讳的五行（说成倾向），每一条都落到具体的柱和五行上。六百到一千字。',
    '「性情底色与一生的主线」：这个命局的人一辈子大致是什么样的路数、靠什么立身、最容易在哪里卡住、什么年纪前后是分水岭。六百到一千字。',
  ],
};

/** 看一生时追加的结构要求 */
function lifeInstructions(aspects: string[], dy: DaYunInfo, topic: AskTopic): string[] {
  const cur = dy.steps.find((x) => x.current);
  const [o1, o2] = LIFE_OPENERS[topic];
  return [
    '这次看的是「一生」，要像老先生批八字那样有深度，按大运把一辈子讲透。sections 按下面的顺序写，一节都不能少：',
    `1. ${o1}`,
    `2. ${o2}`,
    ...aspects.map((a, i) => `${i + 3}. 「${a.replace(/（.*?）/g, '')}」：讲这一项一辈子的底色（命局里怎么看出来的）、哪几步大运最顺、哪几步要多留神、关键的年纪和年份、每个阶段可以怎么做。六百到一千字。`),
    `${aspects.length + 3}. 「眼下这步大运」：${cur ? `${cur.ganZhi}运（${cur.startAge}–${cur.endAge} 岁）` : '现在所处的这步运'}和命局怎么相互作用，这十年在这一题上的起伏、前五年和后五年的区别、要抓住什么、避开什么。八百到一千二百字。`,
    ...dy.liuNian.map((l, i) => `${aspects.length + 4 + i}. 「${l.year} ${l.ganZhi}年」：这一年流年和大运、命局怎么碰，在这一题上的势头、上半年和下半年的区别、具体怎么做。三百到五百字。`),
    '',
    `timeline：每一步大运一条，一共 ${dy.steps.length} 条，按顺序。label 写成「甲寅运 3–12 岁（2000–2009）」这样；stars 是这步运在这一题上的星级；text 写三百到五百字，讲这十年在这一题上大致怎样、关键的年份、可以怎么做。已经走过的大运也要写（可以用「那几年可能……」回看），现在这一步写得最细。`,
    'ratings：每个方面一条，星级指这一项一辈子的底子。',
    '一生这一版篇幅大，宁可长，不要空，不要每节说一样的话。',
  ];
}

export function buildAskPrompt(input: AskInput, today = new Date()): { system: string; user: string; chart: Chart; dayun: DaYunInfo | null; wealth?: WealthPromptOut } {
  const chart = buildChart(input.birth, today);
  const dayun = daYunOf(input.birth, input.gender, today);
  // 财运：判断全在代码里做完，模型只拿结论卡写字
  if (input.topic === 'wealth' && chart.bazi) {
    const w = buildWealthPrompt({ name: input.name, self: input.self, question: input.question, job: input.job, pastCheck: input.pastCheck, period: input.period, bazi: chart.bazi, dayun, birthYear: input.birth.year, today });
    return { system: w.system, user: w.user, chart, dayun, wealth: w };
  }
  const q = input.question?.trim().slice(0, QUESTION_MAX);
  const t = topicDef(input.topic);
  const p = ASK_PERIODS.find((x) => x.key === input.period) ?? ASK_PERIODS[1];
  const status = input.status === 'single' ? '目前单身' : input.status === 'taken' ? '目前有伴' : '';
  const life = input.period === 'life' && dayun;
  const lines = [
    `今天是 ${todayText(today)}。`,
    input.self ? `求签的人替自己求一支签（称呼「${input.name.trim() || '我'}」），问的是「${t.label}」，看「${p.label}」。` : `替「${input.name.trim() || '这位朋友'}」求一支签，问的是「${t.label}」，看「${p.label}」。`,
    input.gender ? `性别：${input.gender === 'male' ? '男' : '女'}。` : '',
    status ? `感情状态：${status}。` : '',
    q ? `具体想问：${q}（在最相关的小节里重点回答，summary 也要回应）` : '没有具体问题。',
    ...(input.job?.trim() ? [`本人做的事：${input.job.trim().slice(0, 30)}（讲建议时贴着这一行说）`] : []),
    '',
    `这一题要逐项细看的方面（每项一个小节、一个星级，按这个顺序）：`,
    ...t.aspects.map((a, i) => `${i + 1}. ${a}`),
    '',
    ...(life ? lifeInstructions(t.aspects, dayun, input.topic) : [`走势按「${p.unit}」写，一共 ${p.count} 个，从今天所在的${p.unit}开始往后排。${dayun ? '流年流月要放在现在这步大运底下看，在相关小节里点出大运的作用。' : ''}`]),
    '',
    '排盘（程序已算好）：',
    chartToText(chart),
    ...(dayun && input.birth.year ? ['', daYunToText(dayun, input.birth.year)] : []),
    ...(chart.bazi ? ['', baziDetailText(chart.bazi, { birthYear: input.birth.year, dayun, period: input.period, today })] : []),
    ...(chart.bazi ? ['', topicFocusText(chart.bazi, input.topic, { birthYear: input.birth.year, dayun, period: input.period, today, gender: input.gender })] : []),
  ];
  return { system: ASK_SYSTEM, user: lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'), chart, dayun };
}

/** 求不了签的原因（null = 可以求） */
export function askBlocker(birth: Birth | undefined, period: AskPeriod, gender: Gender | undefined): string | null {
  if (!canAsk(birth)) return '先填生日，哪怕只有月日';
  if (period === 'life') {
    if (!birth?.year) return '看一生要排大运，得有出生年份';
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

/** 一支签转成纯文字（复制到微信、备忘录用），排版和签卡一致 */
export function askToText(r: AskResult, meta: { name: string; topic: AskTopic; period: AskPeriod; question?: string; date: Date }): string {
  const star = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
  const short = (a: string) => a.replace(/（.*?）/g, '');
  const d = meta.date;
  const out: string[] = [
    `星婆婆替你求的签 · ${meta.name || '这位朋友'}`,
    `问${topicLabel(meta.topic)} · 看${periodLabel(meta.period)}`,
    ...(meta.question?.trim() ? [`「${meta.question.trim()}」`] : []),
    '',
    `【${r.sign}】`,
    ...r.verse,
    '',
    r.verseExplain,
    '',
    r.summary,
    '',
    '— 运势一览 —',
    `总体 ${star(r.overallStars)}`,
    ...r.ratings.map((x) => `${short(x.aspect)} ${star(x.stars)}：${x.note}`),
    '',
    '— 细说 —',
    ...r.sections.flatMap((s) => [`■ ${s.title}`, s.body, '']),
  ];
  if (r.timeline.length) {
    out.push(meta.period === 'life' ? '— 大运 —' : '— 走势 —');
    for (const t of r.timeline) out.push(`${t.label} ${star(t.stars)}`, t.text, '');
  }
  if (r.dos.length) out.push('宜', ...r.dos.map((x) => `· ${x}`), '');
  if (r.donts.length) out.push('这段时间少做', ...r.donts.map((x) => `· ${x}`), '');
  const lk = r.lucky;
  const lucky = [lk.colors.length ? `幸运色：${lk.colors.join('、')}` : '', lk.numbers.length ? `幸运数字：${lk.numbers.join('、')}` : '', lk.direction ? `旺的方位：${lk.direction}` : '', lk.item ? `随身小物：${lk.item}` : ''].filter(Boolean);
  if (lucky.length) out.push('开运', ...lucky, '');
  if (r.basis.length) out.push(`依据：${r.basis.join('；')}`, '');
  out.push(`人情村 · 星婆婆 · ${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`);
  return out.join('\n');
}
