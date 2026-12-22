/**
 * 财运的写作层：模型只拿结论卡，把结论翻成大白话。
 * 判断（星级、类别、喜用、方位、最晃最难最顺）全在 wealthCards 里算定，这里只负责排版成提示词。
 */
import type { BaziInfo } from './chart';
import type { DaYunInfo } from './dayun';
import { gejuText, palaceText } from './wealthGeju';
import { buildWealthPlan, monthLine, stepCardText, wealthTimeline, yearCardText, type TimelineSlot, type WealthPlan } from './wealthCards';

export const WEALTH_SYSTEM = `你是「人情村」里的占卜师星婆婆：年长的老奶奶，口吻轻松、温和、像在田埂上聊天。这支签会存成图片直接给本人看，全文用「你」称呼本人。

你的活只有一件：把下面「结论卡」里已经定好的结论，翻成本人一看就懂的大白话。判断不归你。

必须遵守：
1. 只用结论卡里的干支、关系、年份、星级、类别。卡里没有的干支、冲合刑害、年份，一个字都不写。
2. 星级、类别、喜用、方位、最晃 / 最难 / 最顺的年份，照卡写，不改、不评论，不写「虽然……但我觉得」。
3. 每一节都要把这一节卡里的每一条依据和结论讲到（用大白话解释它对钱意味着什么），不能挑着写。
4. 「最」字只能用在卡里标了「最晃」「最难」「最顺」「过去最晃」「过去最顺」的那一年上；不写「第一次」「头一回」「唯一」「一辈子最」。
5. 时间节奏只按卡里的流月清单说，不写「上半年」「下半年」。
6. 不写具体金额，不写「小富」「中富」「大富」这类档次；财的层次只用卡里的「格成而清」「格成但有病」「格局不成」配白话说；不荐具体股票、币、房子，不劝借钱、加杠杆、赌。
7. 只讲八字，不提星座、生肖性格、灵数。
8. 比劫分财、合伙借钱的提醒，只在「合伙与借贷」一节展开，别的地方最多带一句。
9. 每节先说结论，再说依据，最后说怎么做；守住每节的字数上限，宁可短，不要绕。
10. 百分比写成「24%」，年龄写虚岁。
11. 不提「程序」「系统」「模型」「数据」这类字眼；依据就说「盘上看」。
12. 语气、比喻可以自由发挥，这是你唯一能自由的地方。
13. 标点用中文全角，引号只用「」，简体中文。

输出字段：sign 签名二到四字；verse 签诗四句（五到七字）；verseExplain 白话解八十到一百五十字；summary 一句话不超过五十字，点明财的结构强在哪、弱在哪；overallStars、ratings、timeline 的星级照卡填；ratings 的 note 不超过三十字；dos 四到六条、donts 三到五条，每条不超过二十五字；lucky 的颜色、数字、方位照卡填，item 写一件随身小物；basis 三到六条，写盘上的出处。`;

export interface WealthPromptOut {
  system: string;
  user: string;
  plan: WealthPlan;
  timeline: TimelineSlot[];
  /** 每节的标题和对应要求，校验时用 */
  sectionPlan: { title: string; mustYear?: number; mustGz?: string }[];
}

export function buildWealthPrompt(o: { name: string; self?: boolean; question?: string; job?: string; pastCheck?: boolean; period: 'life' | 'year' | 'month' | 'week'; bazi: BaziInfo; dayun: DaYunInfo | null; birthYear?: number; today: Date }): WealthPromptOut {
  const { bazi: b, dayun: dy, today } = o;
  const plan = buildWealthPlan(b, dy, o.birthYear, today);
  const timeline = wealthTimeline(plan, o.period, b, dy, today);
  const ys = plan.ys;
  const P = plan.picks;
  const cur = plan.steps.find((s) => s.step.current);
  const name = o.name.trim() || (o.self ? '我' : '这位朋友');
  const periodName = { life: '一生', year: '今年', month: '这个月', week: '这一周' }[o.period];
  const L: string[] = [];
  L.push(`今天是 ${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日。${o.self ? `替自己求（称呼「${name}」）` : `替「${name}」求`}，问财运，看${periodName}。`);
  if (o.question?.trim()) L.push(`具体想问：${o.question.trim().slice(0, 80)}（在最相关的一节里回答，summary 也要回应）`);
  if (o.job?.trim()) L.push(`本人做的事：${o.job.trim().slice(0, 30)}。讲怎么挣、该做什么时贴着这一行说；星级和结论照卡，不因为行业改。`);
  L.push('', '【盘】', `四柱：${b.year.gan}${b.year.zhi} ${b.month.gan}${b.month.zhi} ${b.day.gan}${b.day.zhi} ${b.hour ? b.hour.gan + b.hour.zhi : '时柱未知'}${b.hour ? '' : '（没有时辰，时柱这一处只能看个大概）'}`);
  L.push(`喜用：用${ys.yong.join('、')}，喜${ys.xi.join('、') || '无'}，忌${ys.ji.join('、')}；${ys.state}；依据：${ys.reasons.join('；')}`);
  L.push('财的结构：', ...plan.structure.map((s) => `- ${s}`));
  L.push('', '【格局】', ...gejuText(plan.geju));
  L.push('', '【宫位与做功】', ...palaceText(plan.palace));
  L.push('', '【各方面星级（照抄）】', ...plan.ratings.map((r) => `- ${r.aspect}：${r.stars}星（${r.why.join('；') || '基础分'}）`));
  L.push(`开运：颜色 ${plan.lucky.colors.join('、')}；数字 ${plan.lucky.numbers.join('、')}；方位 ${plan.lucky.direction}；总体 ${plan.overallStars}星`);
  if (dy) L.push('', '【大运结论卡】', ...plan.steps.map(stepCardText));
  if (o.birthYear && o.period === 'life') {
    L.push('', '【今后二十年里标出来的年份】');
    if (P.shakiest) L.push(`最晃：${yearCardText(P.shakiest)}`);
    if (P.hardest) L.push(`最难：${yearCardText(P.hardest)}`);
    if (P.smoothest) L.push(`最顺：${yearCardText(P.smoothest)}`);
    L.push(`财库被冲开 / 刑开的年份（这类年份反复出现，不是第一次）：${P.kuYears.join('、') || '无'}`);
  }
  const sectionPlan: WealthPromptOut['sectionPlan'] = [];
  const sec = (title: string, req: string, extra?: { mustYear?: number; mustGz?: string }) => {
    sectionPlan.push({ title, ...extra });
    return `${sectionPlan.length}. 「${title}」：${req}`;
  };
  L.push('', '【这次要写的小节，按顺序，一节不少】');
  const PP = plan.past;
  if (o.pastCheck && o.birthYear && (PP.shakiest || PP.smoothest)) {
    const cards = [
      PP.shakiest && `过去最晃：${yearCardText(PP.shakiest)}`,
      PP.smoothest && `过去最顺：${yearCardText(PP.smoothest)}`,
      ...PP.ku.map((c) => `财库被冲开：${yearCardText(c)}`),
    ].filter(Boolean).join('；');
    L.push(sec('先对对过去', `${cards}。用「这几年你在钱上应该……」的口气，说这几年钱上大概是什么样（动得大、顺、进出变大），请本人对一对；只说钱上的起落，不猜具体发生了什么事，不说病和灾。最后一句说：对得上，再往下看。二百到三百五十字。`, { mustYear: (PP.shakiest ?? PP.smoothest)!.year }));
  }
  if (o.period === 'life') {
    L.push(sec('财富格局：财的结构与强弱', '分三层讲。一，格局：照【格局】说是什么格、成没成、毛病在哪，层次照抄那四个字再用白话解释，钱靠什么来。二，宫位与做功：照【宫位与做功】说财落在哪个宫位（意味着钱在谁手里、从哪来），日主到食伤到财这条链通不通、效率高低。三，按「身（担不担得住）→ 食伤 → 财（露不露、有没有根和库）」说哪层强、哪层断，财在这张盘里是喜还是忌，最容易在哪儿漏。五百到八百字。'));
    L.push(sec('一生财运的起落', '照大运结论卡的星级和类别讲，先弱后旺还是先旺后弱、哪个年纪是分水岭；每步运一两句，现在这步多说两句。三百到五百字。'));
    for (const r of plan.ratings) L.push(sec(r.aspect, `只讲这一项：星级 ${r.stars} 星，依据是「${r.why.join('；') || '基础分'}」，再说哪几步运对这一项最有利、该怎么做。一百五十到三百字。`));
    if (cur) L.push(sec('眼下这步大运', `${stepCardText(cur)}。把这张卡的每条依据和结论讲透，再说这十年里哪几年最关键（从下面的年份卡里挑）、要抓什么、避开什么。四百到六百字。`, { mustGz: cur.step.ganZhi }));
    for (const c of plan.focusYears) {
      const mp = plan.monthPick[c.year];
      const ms = plan.months[c.year] ?? [];
      L.push(sec(`${c.year} ${c.gz}年`, `${yearCardText(c)}${P.shakiest?.year === c.year ? '【今后二十年最晃】' : ''}${P.hardest?.year === c.year ? '【今后二十年最难】' : ''}${P.smoothest?.year === c.year ? '【今后二十年最顺】' : ''}。流月：最难 ${mp?.hard.join('、') || '无特别'}；好用 ${mp?.good.join('、') || '无特别'}。各月：${ms.map(monthLine).join('；')}。讲清这一年的类别和每条依据，时间节奏只按流月说。二百五十到四百字。`, { mustYear: c.year }));
    }
  } else {
    for (const r of plan.ratings) L.push(sec(r.aspect, `星级 ${r.stars} 星是这个人一辈子在这一项上的底子（依据：${r.why.join('；') || '基础分'}）；结合下面${periodName}的走势卡讲这段时间在这一项上怎么做。一百五十到三百字。`));
    L.push(sec(`${periodName}怎么过`, `照走势卡把${periodName}的节奏讲清：哪段最好用、哪段最要留神、各自该做什么。三百到五百字。`));
  }
  L.push('', `【timeline：一共 ${timeline.length} 条，顺序、label、星级照下面填；text 按卡写，标「详」的写二百到三百字，其余六十到一百二十字】`);
  timeline.forEach((t, i) => L.push(`${i + 1}. label「${t.label}」｜${t.stars}星｜${t.detail ? '详' : '略'}｜${t.facts}`));
  L.push('', `ratings：${plan.ratings.length} 条，aspect 和星级照「各方面星级」填，按那个顺序。`);
  return { system: WEALTH_SYSTEM, user: L.join('\n'), plan, timeline, sectionPlan };
}
