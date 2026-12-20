import type { RelationType } from './relations';

/** 心数里程碑：到达指定心数弹事件卡并解锁任务 */
export type MilestoneQuestCheck = 'hasBirthday' | 'threeLoves' | 'hasTaboo' | 'activityTogether' | 'innerNote';

export interface MilestoneQuest {
  title: string;
  description: string;
  /** 自动判定完成的条件；无则只能手动完成 */
  check?: MilestoneQuestCheck;
}

export interface MilestoneConfig {
  hearts: number;
  title: string;
  description: string;
  unlocks: MilestoneQuest[];
}

export const MILESTONES: MilestoneConfig[] = [
  {
    hearts: 2,
    title: '初识',
    description: 'TA 开始把你当作熟人了。是时候记住 TA 的生日了。星婆婆说，她现在可以帮你看看你们俩。',
    unlocks: [{ title: '知道 TA 的生日', description: '在 TA 的资料里填上生日', check: 'hasBirthday' }],
  },
  {
    hearts: 4,
    title: '相知',
    description: '你们聊得越来越多。试着记下 TA 最爱的东西，以及不能碰的雷区。',
    unlocks: [
      { title: '记下 3 个 TA 最爱的东西', description: '喜好里的「最爱」满 3 条', check: 'threeLoves' },
      { title: '知道 1 个雷区', description: '在 TA 的资料里记一条忌讳', check: 'hasTaboo' },
    ],
  },
  {
    hearts: 6,
    title: '同行',
    description: '关系稳固起来了。一起去做一件 TA 喜欢的事吧。',
    unlocks: [{ title: '一起做一件 TA 喜欢的活动', description: '记一条「一起活动」', check: 'activityTogether' }],
  },
  {
    hearts: 8,
    title: '知心',
    description: 'TA 愿意和你聊心事了。笔记里多了一栏：TA 最近在烦什么、在期待什么。',
    unlocks: [{ title: '记下 TA 最近在烦什么 / 在期待什么', description: '在笔记 Tab 的「心事」栏写点什么', check: 'innerNote' }],
  },
  {
    hearts: 10,
    title: '挚友',
    description: '满心！TA 进入了挚友殿堂，人物卡变成金边。',
    unlocks: [],
  },
];

/* ------------------------------ 按关系类型换说法 ------------------------------
 * 参考：
 * - 星露谷：每一颗心都对应一件具体发生的事（心事件小剧场、2 心能进卧室、3 / 7 心寄来菜谱），恋爱另走一条线（8 心送花束才开始约会）。
 * - 模拟人生：关系名用人话，直接说「你们现在是什么关系」：点头之交 → 朋友 → 好朋友 → 最好的朋友；恋爱单独一条。
 * - 女神异闻录 5：每一级都解锁一个看得见的能力，满级是这段关系的高光。
 * 所以这里：名字说的是「你们现在是什么关系」，事件卡写一个小场景，再写清这一级真正打开了什么。
 */

type MilestoneText = Record<number, { title: string; scene: string }>;

/** {name} 会换成对方的称呼 */
const BY_RELATION: Record<RelationType, MilestoneText> = {
  friend: {
    2: { title: '说得上话', scene: '你们碰面不再只是点个头，{name}会顺口问你最近怎么样。' },
    4: { title: '朋友', scene: '{name}有好玩的事会想到你，你也开始知道 TA 喜欢什么、受不了什么。' },
    6: { title: '好朋友', scene: '约{name}出来不用找理由了，一起做的事比一起吃的饭多。' },
    8: { title: '无话不谈', scene: '{name}开始跟你说那些不跟别人说的事：最近在烦什么，偷偷在盼什么。' },
    10: { title: '挚友', scene: '有事第一个想到的就是{name}，{name}大概也是。这样的人一辈子没几个。' },
  },
  deepen: {
    2: { title: '有了回应', scene: '你想走近的{name}，开始回你的话了，还会多问一句。' },
    4: { title: '聊得来', scene: '你们发现彼此挺合拍，{name}的喜好和雷区你也摸到了一些。' },
    6: { title: '朋友', scene: '{name}已经把你当朋友了，约 TA 出来，TA 会说「好呀」。' },
    8: { title: '好朋友', scene: '{name}愿意跟你讲心事了，这是你一点点走出来的。' },
    10: { title: '挚友', scene: '当初想深交的人，现在真成了挚友。{name}会记得你是怎么对 TA 好的。' },
  },
  new: {
    2: { title: '面熟', scene: '再碰到{name}，你们都能叫出对方的名字了。' },
    4: { title: '说得上话', scene: '和{name}聊天不尴尬了，你也知道了几样 TA 喜欢的东西。' },
    6: { title: '朋友', scene: '从「新认识的人」变成了朋友，{name}会主动约你了。' },
    8: { title: '好朋友', scene: '{name}开始跟你说心里话，你们已经不像新认识的了。' },
    10: { title: '老朋友', scene: '谁还记得你们刚认识那天？现在{name}是你的老朋友了。' },
  },
  colleague: {
    2: { title: '说得上话的同事', scene: '除了工作，你和{name}也能聊两句别的了。' },
    4: { title: '饭搭子', scene: '午饭常一起吃，{name}爱吃什么、开会时最烦什么，你心里有数。' },
    6: { title: '靠得住的搭档', scene: '活儿交给{name}你放心，{name}交给你的也一样。' },
    8: { title: '下班后的朋友', scene: '你们开始聊工作以外的事：{name}最近在烦什么，在期待什么。' },
    10: { title: '同事里的知己', scene: '换了工作也会继续联系的那种同事，{name}就是。' },
  },
  family: {
    2: { title: '常惦记', scene: '你最近总会想起{name}，路过 TA 爱吃的东西会多看一眼。' },
    4: { title: '常联系', scene: '和{name}的电话、消息多起来了，TA 爱什么、忌讳什么，你记得越来越清楚。' },
    6: { title: '常陪着', scene: '不只是逢年过节。你会专门抽空陪{name}做点 TA 喜欢的事。' },
    8: { title: '无话不谈', scene: '{name}愿意把心里的事说给你听，不只是报喜不报忧了。' },
    10: { title: '最亲的人', scene: '家里最懂{name}的人是你。这份亲近是一通电话、一顿饭攒出来的。' },
  },
  romance: {
    2: { title: '有好感', scene: '你想起{name}的次数变多了，{name}好像也会多看你两眼。' },
    4: { title: '互有好感', scene: '你们心里都明白点什么了。{name}最爱的东西、碰不得的地方，你都记着。' },
    6: { title: '恋人', scene: '和{name}一起的日子越来越多，约会不用想理由了。' },
    8: { title: '交心的恋人', scene: '{name}会把不安和期待都讲给你听，不只给你看好的一面。' },
    10: { title: '认定彼此', scene: '你们都觉得，就是对方了。往后的日子，{name}想和你一起过。' },
  },
  other: {
    2: { title: '面熟', scene: '你和{name}见面会打招呼了。' },
    4: { title: '说得上话', scene: '和{name}能聊上几句了，也知道了 TA 的一些喜好。' },
    6: { title: '熟人', scene: '你们来往多了，{name}有事也会想到你。' },
    8: { title: '交心', scene: '{name}愿意跟你说点心里话了。' },
    10: { title: '老相识', scene: '认识这么久，{name}已经是你生活里的一部分了。' },
  },
};

/** 这一级真正打开的东西（只列软件里确实有的） */
export const MILESTONE_PERKS: Record<number, string[]> = {
  2: ['星婆婆可以给你们俩合盘了'],
  4: [],
  6: [],
  8: ['人物页的笔记里多了「心事」一栏'],
  10: ['人物卡变成金边，村里 TA 头顶会亮一颗金星'],
};

/** 按关系类型取这一档里程碑的名字和场景（解锁的任务不变）；name 不传时用「TA」 */
export function milestoneFor(m: MilestoneConfig, relation: RelationType, name = 'TA'): MilestoneConfig {
  const t = BY_RELATION[relation]?.[m.hearts];
  if (!t) return m;
  return { ...m, title: t.title, description: t.scene.replaceAll('{name}', name) };
}

/** 满心之后的称号：就是这条线最后一级的名字 */
export function fullHeartTitle(relation: RelationType): string {
  return BY_RELATION[relation]?.[10]?.title ?? '挚友';
}
