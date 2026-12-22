/**
 * 财运的写作层：只拿到翻成大白话的结论（见 wealthPlain），负责写得好读。
 * 判断（星级、好坏、哪年最难最顺）全在 wealthCards 里算定。
 */
import type { BaziInfo } from './chart';
import type { DaYunInfo } from './dayun';
import { plainBase, plainMonths, plainRating, plainStep, plainYear } from './wealthPlain';
import { buildWealthPlan, wealthTimeline, type TimelineSlot, type WealthPlan } from './wealthCards';

export const WEALTH_SYSTEM = `你是「人情村」里的占卜师星婆婆，一位看过很多人的老奶奶。你在替人看财运，写给本人看，用「你」称呼。

读的人不懂命理，也不想懂。他只想知道：我的钱从哪来，为什么留不住，哪段时间该使劲、哪段该收着，具体怎么做。

用户消息里有一份「看出来的结论」，好坏、年份、月份都已经定了。你照着讲，不改结论，也不自己加年份和月份。

怎么写：
1. 像当面聊天，说人话。一个命理术语都不要有：不写干支、五行、八字、大运、流年、格局、财库这类词，也不写星级、分数、加减。这些字用括号解释也不行，直接说意思。
2. 不要复述结论里的原句，也不要一条条罗列。先想明白这几条合起来说明这是个什么样的人、会遇到什么事，再用自己的话讲出来。结论里不重要的可以不提。
3. 落到日子里：结论说「机会多但人累」，就写成会遇到什么场面、当时容易怎么选、怎么选更好。这种场面是举例，用「比如」带出来，不要说成一定会发生。
4. 每一节只讲这一节的事，讲过的不再讲。哪几段年纪好、哪几年要小心，只在专门讲时间的小节里说，其它小节不提。提醒别人分钱、借钱的话，只在「合伙与借贷」里说。
5. 每一节的开头和收尾都要不一样。不用「先说结论」「怎么做：」「白话说」「盘上看」「依据」这类固定套话。
6. 建议要能照着做，每节一两条就够，说清做什么、什么时候做。不说「量力而行」「稳中求进」这种谁都能用的空话。
7. 短句，分段。超过一百五十字就分成两段。守住字数，写够意思就停。
8. 「变动最大」「最难」「最顺」只能用在结论里这样标的那一年；不写「第一次」「唯一」「一辈子最」。不写「上半年」「下半年」，按给的月份说。
9. 难处照实说，但说清怎么过；不吓人，不给人贴坏标签。不说病、灾、寿命。
10. 不写具体金额，不写「小富」「中富」「大富」，不推荐具体股票、币、房子，不劝借钱、加杠杆、赌。
11. 不提「程序」「系统」「模型」「数据」。
12. 简体中文，全角标点，引号只用「」。

同一条结论，两种写法：
不好：「先说结论：这一年机会多但人累，助力不足，量要控制。怎么做：一次只接一两样。」
好：「这一年找你的人会变多，你会觉得每个都不好推。可你就一个人，三件事一起接，最后往往三件都做得马虎。比如年初有人来谈，先问清楚什么时候要、多久结钱，挑最稳的那个接，其余的往后排。」

输出字段：sign 签名二到四字；verse 签诗四句，每句五到七字，要顺口；verseExplain 白话解，八十到一百二十字；summary 一句话，不超过四十字，说中这个人和钱的关系；ratings 的 note 一句大白话，不超过二十五字；dos 三到五条、donts 三到四条，每条不超过二十字，要具体；lucky 的 item 写一件随身小物；basis 返回空数组。星级、颜色、数字、方位照给的填。`;

export interface WealthPromptOut {
  system: string;
  user: string;
  plan: WealthPlan;
  timeline: TimelineSlot[];
  /** 每节的标题和对应要求，校验时用 */
  sectionPlan: { title: string; mustYear?: number }[];
}

export function buildWealthPrompt(o: { name: string; self?: boolean; question?: string; job?: string; pastCheck?: boolean; period: 'life' | 'year' | 'month' | 'week'; bazi: BaziInfo; dayun: DaYunInfo | null; birthYear?: number; today: Date }): WealthPromptOut {
  const { bazi: b, dayun: dy, today } = o;
  const plan = buildWealthPlan(b, dy, o.birthYear, today);
  const timeline = wealthTimeline(plan, o.period, b, dy, today);
  const ys = plan.ys;
  const P = plan.picks;
  const PP = plan.past;
  const cur = plan.steps.find((s) => s.step.current);
  const name = o.name.trim() || (o.self ? '我' : '这位朋友');
  const periodName = { life: '一生', year: '今年', month: '这个月', week: '这一周' }[o.period];
  /** 往后（含现在）最有劲的一段 */
  const best = plan.steps.filter((s) => s.step.endYear >= today.getFullYear()).sort((x, y) => y.stars - x.stars)[0];
  const L: string[] = [];
  L.push(`今天是 ${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日。${o.self ? `替自己求（称呼「${name}」）` : `替「${name}」求`}，问财运，看${periodName}。`);
  if (o.question?.trim()) L.push(`具体想问：${o.question.trim().slice(0, 80)}（在最相关的一节里正面回答，summary 也要回应）`);
  if (o.job?.trim()) L.push(`本人做的事：${o.job.trim().slice(0, 30)}。举例和建议都贴着这一行说，用这一行的人听得懂的场面。`);
  if (!b.hour) L.push('没有出生时辰，手上的事和往后的打算这两块看不准，说到时留余地。');

  L.push('', '【看出来的结论：这个人和钱】', ...plainBase(ys, plan.geju, plan.palace).map((x) => `- ${x}`));

  const sectionPlan: WealthPromptOut['sectionPlan'] = [];
  const sec = (title: string, req: string, mustYear?: number) => {
    sectionPlan.push(mustYear ? { title, mustYear } : { title });
    L.push(`${sectionPlan.length}. 「${title}」\n${req}`);
  };
  L.push('', '【要写的小节，按顺序，一节不少】');

  if (o.pastCheck && o.birthYear && (PP.shakiest || PP.smoothest)) {
    const cards = [
      PP.shakiest && `过去变动最大：${plainYear(PP.shakiest, ys)}`,
      PP.smoothest && `过去最顺：${plainYear(PP.smoothest, ys)}`,
      ...PP.ku.filter((c) => c.year !== PP.shakiest?.year && c.year !== PP.smoothest?.year).map((c) => `钱大进大出：${plainYear(c, ys)}`),
    ].filter(Boolean).join('\n');
    sec('先对对过去', `${cards}\n请本人回想这几年钱上是不是这样。只说钱的起落，不猜发生了什么事；那时年纪小、还没自己挣钱的，就说家里给的钱或花钱的情况。最后说：对得上就往下看，对不上，后面的话也打个折。一百五十到二百五十字。`, (PP.shakiest ?? PP.smoothest)!.year);
  }

  if (o.period === 'life') {
    sec('你和钱', '用上面「这个人和钱」的结论，讲清三件事：你靠什么赚钱最顺，钱从哪里来，最该留意的毛病是什么。要让本人觉得说的就是自己。二百五十到四百字。');
    const marks = [
      P.shakiest && `今后二十年变动最大：${plainYear(P.shakiest, ys)}`,
      P.hardest && `今后二十年最难：${plainYear(P.hardest, ys)}`,
      P.smoothest && `今后二十年最顺：${plainYear(P.smoothest, ys)}`,
    ].filter(Boolean).join('\n');
    sec('一辈子的钱运', `${plan.steps.map((s) => plainStep(s, ys)).join('\n')}${marks ? `\n${marks}` : ''}\n讲成一条线：哪段在打底，哪段最有劲，哪段该收着，转折在什么年纪，为什么。不要一段一段报。二百五十到四百字。`);
    for (const r of plan.ratings.slice(0, 5)) sec(r.aspect, `${plainRating(r)}\n只讲这一件事，不提年纪和年份。一百到一百八十字。`);
    if (cur) sec('眼下这十年', `${plainStep(cur, ys)}\n讲现在这个阶段最该抓住什么、最容易踩什么坑，和前一个十年比有什么不同（前一个十年：${plan.steps[plan.steps.indexOf(cur) - 1] ? plainStep(plan.steps[plan.steps.indexOf(cur) - 1], ys) : '还没开始'}）。二百五十到四百字。`);
    for (const c of plan.focusYears) {
      const tag = [P.shakiest?.year === c.year && '变动最大', P.hardest?.year === c.year && '最难', P.smoothest?.year === c.year && '最顺'].filter(Boolean).join('、');
      sec(`${c.year}年`, `${plainYear(c, ys)}${tag ? `（今后二十年${tag}的一年）` : ''}\n${plainMonths(plan.months[c.year] ?? [], plan.monthPick[c.year]?.hard ?? [])}\n这一年主要是什么样，哪几个月使劲、哪几个月收着，各做什么。月份只挑要紧的说。一百五十到二百五十字。`, c.year);
    }
  } else {
    sec('你和钱', '用上面「这个人和钱」的结论，讲你靠什么赚钱最顺、最该留意的毛病是什么。一百五十到二百五十字。');
    for (const r of plan.ratings.slice(0, 5)) sec(r.aspect, `${plainRating(r)}\n这是本人的底子，结合${periodName}的走势，说这段时间在这件事上怎么做。一百到一百八十字。`);
    sec(`${periodName}怎么过`, `照下面的走势，讲清哪段好用、哪段要留神、各做什么。二百到三百五十字。`);
  }

  L.push('', `【timeline：一共 ${timeline.length} 条，顺序、label、星级照填。text 用一两句大白话说这段时间钱上怎样、做什么，标「详」的写一百到一百五十字，其余三十到六十字；不重复小节里的话】`);
  timeline.forEach((t, i) => L.push(`${i + 1}. label「${t.label}」｜${t.stars}｜${t.detail ? '详' : '略'}｜${t.facts}`));
  L.push('', `【ratings：一共 ${plan.ratings.length} 条，aspect 和星级照填】`, ...plan.ratings.map((r, i) => `${r.aspect}｜${r.stars}｜${i === 5 && best ? `往后最有劲的是 ${best.step.startAge}–${best.step.endAge}岁，方位 ${plan.lucky.direction}` : plainRating(r)}`));
  L.push('', `【开运】颜色 ${plan.lucky.colors.join('、')}；数字 ${plan.lucky.numbers.join('、')}；方位 ${plan.lucky.direction}；overallStars ${plan.overallStars}`);
  return { system: WEALTH_SYSTEM, user: L.join('\n'), plan, timeline, sectionPlan };
}
