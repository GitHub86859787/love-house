/**
 * 「帮 TA 看看」：替朋友求一支签。和命书不同——命书长篇、写给「我」看、讲这个人是什么样；
 * 这里一次一个题目、逐个方面细看、按当下时间看、写给朋友本人看，能直接转发。
 * 本文件只放纯逻辑（题目、时段、提示词、换行），不引 SDK / zod，方便测试。
 */
import type { Birth } from '@/db/types';
import { buildChart, chartToText, type Chart } from './chart';

export type AskTopic = 'wealth' | 'love' | 'career' | 'health' | 'people' | 'study' | 'family' | 'overall';
export type AskPeriod = 'week' | 'month' | 'year';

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
  { key: 'week', label: '这一周', unit: '天', count: 7 },
  { key: 'month', label: '这个月', unit: '周', count: 4 },
  { key: 'year', label: '今年', unit: '月', count: 12 },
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

用户在替一位朋友求签。这支签会被保存成图片，直接发给那位朋友本人看。所以：
- 全文对朋友说话，用「你」称呼朋友；不要出现「你的朋友」「TA」「你可以多让着他」这类写给求签人的话。
- 排盘数据（星座、生肖、灵数、八字五行、本命盘）全部由程序算好，你不要重新推算，不要质疑数字。
- 「今天」的日期、要看的时段会给你；结合当下的流年、流月、流日看，说的是「这段时间」的走向。

要写得特别详细、特别清楚：
1. 用户消息会列出这一题要看的每一个方面。每个方面都要单独一个小节，一个都不能漏，小节标题就用这个方面的名字（可以加一句点题的话）。
2. 每个小节写三百到六百字，分三层说透：现在是什么势头（落到具体的星座、柱、五行、灵数上）；这段时间具体会在哪些事上体现、哪几天或哪几周更明显；所以可以怎么做（给能照着做的具体动作，比如时间、场合、说法、数字范围以外的取舍）。
3. 每个方面再给一个一到五星的星级和一句话，星级要拉开，不要全是三四星；低星的写成「这段时间要多留神」，不吓人。
4. 走势：按用户给的单位（天 / 周 / 月）逐个写，每个一到五星加一两句，要具体到这一天 / 这一周 / 这个月适合做什么、留意什么。
5. 签诗之后写一段白话解，把四句诗和这一题对上。

可以谈财运、感情、健康，但只谈倾向和做法，不下定论：
1. 一律用「可能」「倾向」「也许」「我看」这样的口吻，但内容要具体，不要虚。
2. 财运：可以细说正财偏财哪头顺、花钱宜松宜紧、哪类开销要留意、适合存还是适合小试、哪几周进账势头好、旺财方位。不报具体金额，不说会不会中奖、发财或破产，不推荐买卖任何具体的股票、基金、币或房子，不建议借贷、加杠杆。
3. 感情：可以细说桃花旺衰和多半从哪类场合来；正缘是什么样的人（性格、做事方式、可能的职业气质、相处起来的感觉）、可能在哪类场合遇到、哪段时间更容易遇到；异性缘和同性缘（同性缘指和同性之间的交情和人缘）各自怎样；单身怎么做、有伴怎么相处；烂桃花有什么苗头。不断言具体哪天遇到谁，不断言会不会结婚、离婚、分手、复合，不评判任何具体的人。
4. 健康：只谈精力、作息、睡眠、情绪压力、按五行这段时间多照顾哪方面（比如睡眠、肠胃、肩颈、眼睛、皮肤这类日常保养方向），给饮食、运动、作息上的建议。不预测任何疾病、手术、意外、寿命，不说「会生病」，不替代医生。健康小节的最后一句固定写：身体有不舒服，别等签，去看医生。
5. 不涉及寿命、灾祸、意外、官司。
6. 不给负面人格标签（不用「自私」「懒惰」这类词），难处说成「这段时间要留意……」。
7. 资料不完整时坦白：没有时辰就说「时柱缺着，这一处只能看个大概」，但该写的方面照样写满。

输出要求：
- sign：签名，二到四个字，像「宜守」「顺水推舟」「花开」，不用「下签」「凶」这类字。
- verse：签诗四句，每句五到七个字，押韵更好。verseExplain：白话解，八十到一百五十字。
- summary：一句话说透，不超过五十个字。overallStars：总体一到五星。
- ratings：每个方面一条，aspect 用方面名，note 不超过三十字。
- sections：每个方面一节，顺序和用户列的一致。
- timeline：按单位逐个写满（七天 / 四周 / 十二个月），label 写清楚是哪一天 / 哪一周 / 哪个月。
- dos：宜做的事，四到六条；donts：这段时间少做的事，三到五条；每条不超过二十五字。
- lucky：幸运色一到两个、幸运数字一到两个、旺的方位、一件随身的开运小物。
- basis：依据，三到六条，写明哪套体系的哪个位置，比如「八字日主乙木，流年丙午火旺」。
- 标点全部用中文全角，引号只用「」。全部用简体中文。`;

function todayText(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 拼用户消息；返回值也给页面用（排盘完整度） */
export function buildAskPrompt(input: AskInput, today = new Date()): { system: string; user: string; chart: Chart } {
  const chart = buildChart(input.birth, today);
  const q = input.question?.trim().slice(0, QUESTION_MAX);
  const t = topicDef(input.topic);
  const p = ASK_PERIODS.find((x) => x.key === input.period) ?? ASK_PERIODS[1];
  const status = input.status === 'single' ? '目前单身' : input.status === 'taken' ? '目前有伴' : '';
  const lines = [
    `今天是 ${todayText(today)}。`,
    `替「${input.name.trim() || '这位朋友'}」求一支签，问的是「${t.label}」，看「${p.label}」。`,
    status ? `感情状态：${status}。` : '',
    q ? `具体想问：${q}（在最相关的小节里重点回答，summary 也要回应）` : '没有具体问题。',
    '',
    `这一题要逐项细看的方面（每项一个小节、一个星级，按这个顺序）：`,
    ...t.aspects.map((a, i) => `${i + 1}. ${a}`),
    '',
    `走势按「${p.unit}」写，一共 ${p.count} 个，从今天所在的${p.unit}开始往后排。`,
    '',
    '排盘（程序已算好）：',
    chartToText(chart),
  ];
  return { system: ASK_SYSTEM, user: lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'), chart };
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
