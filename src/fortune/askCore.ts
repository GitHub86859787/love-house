/**
 * 「帮 TA 看看」：替朋友求一支签。和命书不同——命书长篇、写给「我」看、讲这个人是什么样；
 * 这里短、一次一个问题、按当下时间看、写给朋友本人看，能直接转发。
 * 本文件只放纯逻辑（题目、时段、提示词、换行），不引 SDK / zod，方便测试。
 */
import type { Birth } from '@/db/types';
import { buildChart, chartToText, type Chart } from './chart';

export type AskTopic = 'wealth' | 'love' | 'career' | 'people' | 'study' | 'overall';
export type AskPeriod = 'week' | 'month' | 'year';

export const ASK_TOPICS: { key: AskTopic; label: string; hint: string }[] = [
  { key: 'wealth', label: '财运', hint: '进账、花销、开源还是守成' },
  { key: 'love', label: '感情运', hint: '桃花、相处、主动还是等等' },
  { key: 'career', label: '事业', hint: '工作、机会、贵人' },
  { key: 'people', label: '人际', hint: '朋友、同事、家里人' },
  { key: 'study', label: '学业考试', hint: '读书、备考、学新东西' },
  { key: 'overall', label: '整体运势', hint: '这段时间大致的走向' },
];

export const ASK_PERIODS: { key: AskPeriod; label: string }[] = [
  { key: 'week', label: '这一周' },
  { key: 'month', label: '这个月' },
  { key: 'year', label: '今年' },
];

export const topicLabel = (t: AskTopic) => ASK_TOPICS.find((x) => x.key === t)?.label ?? t;
export const periodLabel = (p: AskPeriod) => ASK_PERIODS.find((x) => x.key === p)?.label ?? p;

/** 具体想问的话最多这么多字 */
export const QUESTION_MAX = 60;

export interface AskInput {
  /** 签上写的称呼 */
  name: string;
  birth: Birth;
  topic: AskTopic;
  period: AskPeriod;
  /** 可选：具体想问什么 */
  question?: string;
}

export interface AskSection {
  title: string;
  body: string;
}

/** AI 返回的一支签 */
export interface AskResult {
  /** 签名，二到四个字，比如「宜守」「顺水」「花开」 */
  sign: string;
  /** 签诗四句，每句五到七字 */
  verse: string[];
  /** 一句话说透 */
  summary: string;
  sections: AskSection[];
  /** 宜 */
  dos: string[];
  /** 少做 */
  donts: string[];
  /** 依据：用到了哪套体系的哪一处 */
  basis: string[];
}

export const ASK_SYSTEM = `你是「人情村」里的占卜师星婆婆：年长的老奶奶，看星星也种地，口吻轻松、温和、带点神秘感，像在田埂上聊天。

用户在替一位朋友求签。这支签会被保存成图片，直接发给那位朋友本人看。所以：
- 全文对朋友说话，用「你」称呼朋友；不要出现「你的朋友」「TA」「你可以多让着他」这类写给求签人的话。
- 排盘数据（星座、生肖、灵数、八字五行、本命盘）全部由程序算好，你不要重新推算，不要质疑数字。
- 「今天」的日期、要看的时段会给你；结合当下的流年、流月看，说的是「这段时间」的走向。

可以谈财运和感情运，但只谈倾向和做法，不下定论：
1. 一律用「可能」「倾向」「也许」「我看」这样的口吻。
2. 财运：可以说这段时间适合开源还是守成、花钱宜松宜紧、偏财正财哪头顺、留意哪类开销。不报具体金额，不说会不会中奖、发财或破产，不推荐买卖任何具体的股票、基金、币或房子，不建议借贷、加杠杆。
3. 感情运：可以说桃花旺不旺、适合主动还是等一等、相处里要留意什么、单身和有伴分别怎么做。不断言会不会结婚、离婚、分手、复合，不评判任何具体的人，不说「命中注定」。
4. 不涉及健康、寿命、疾病、灾祸、意外。
5. 不给负面人格标签（不用「自私」「懒惰」这类词），难处说成「这段时间要留意……」。
6. 资料不完整时坦白：没有时辰就说「时柱缺着，这一处只能看个大概」。
7. 每条判断都落到「所以这段时间可以怎么做」，具体、能照着做，不要停在术语上。

输出要求：
- sign：签名，二到四个字，像「宜守」「顺水推舟」「花开」，不用「下签」「凶」这类字。
- verse：签诗四句，每句五到七个字，押韵更好。
- summary：一句话说透，不超过四十个字。
- sections：两到四个小节，每节一个短标题和一段正文，正文八十到二百字。
- dos：宜做的事，两到四条，每条不超过二十字。
- donts：这段时间少做的事，一到三条，每条不超过二十字。
- basis：依据，两到四条，写明哪套体系的哪个位置，比如「八字日主乙木，流年火旺」。
- 标点全部用中文全角，引号只用「」。全部用简体中文。`;

function todayText(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 拼用户消息；返回值也给页面用（排盘完整度） */
export function buildAskPrompt(input: AskInput, today = new Date()): { system: string; user: string; chart: Chart } {
  const chart = buildChart(input.birth, today);
  const q = input.question?.trim().slice(0, QUESTION_MAX);
  const t = ASK_TOPICS.find((x) => x.key === input.topic);
  const lines = [
    `今天是 ${todayText(today)}。`,
    `替「${input.name.trim() || '这位朋友'}」求一支签，问的是「${t?.label ?? input.topic}」（${t?.hint ?? ''}），看「${periodLabel(input.period)}」。`,
    q ? `具体想问：${q}` : '没有具体问题，就这一项整体说说。',
    '',
    '排盘（程序已算好）：',
    chartToText(chart),
  ];
  return { system: ASK_SYSTEM, user: lines.join('\n'), chart };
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
