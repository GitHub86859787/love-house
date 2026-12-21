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

/* ------------------------------ 按关系类型换说法 ------------------------------ */
type MilestoneText = Record<number, { title: string; description: string }>;

/** 每种关系五个里程碑各自的名字和事件卡文字；朋友用上面的默认 */
const BY_RELATION: Partial<Record<RelationType, MilestoneText>> = {
  family: {
    2: { title: '惦记', description: '你开始把 TA 的事放在心上了。先把 TA 的生日记牢，别再临时问人。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '贴心', description: '你越来越知道 TA 要什么。记下 TA 最爱的几样东西，还有千万别提的话题。' },
    6: { title: '常回家', description: '陪着比送什么都强。找个时间，一起做一件 TA 喜欢的事。' },
    8: { title: '交心', description: 'TA 愿意跟你说心里话了。笔记里多了一栏：TA 最近在烦什么、在盼什么。' },
    10: { title: '至亲', description: '满心！家里最懂 TA 的人就是你，人物卡变成金边。' },
  },
  romance: {
    2: { title: '心动', description: '你们之间有点不一样了。先记住 TA 的生日，这种日子可不能忘。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '靠近', description: '你们越走越近。记下 TA 最爱的东西，还有一碰就不高兴的雷区。' },
    6: { title: '相伴', description: '一起的日子多了。安排一次 TA 会喜欢的约会吧。' },
    8: { title: '交心', description: 'TA 会把心事讲给你听了。笔记里多了一栏：TA 最近在烦什么、在期待什么。' },
    10: { title: '心上人', description: '满心！TA 是你放在心尖上的人，人物卡变成金边。' },
  },
  colleague: {
    2: { title: '共事', description: '你们从「同事」变成了说得上话的人。记下 TA 的生日，到时候一句祝福很加分。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '默契', description: '一起干活越来越顺手。记下 TA 爱喝的、爱吃的，还有工作里 TA 最介意的事。' },
    6: { title: '搭档', description: '你们已经是能互相托付的搭档了。下班后一起去做件 TA 喜欢的事吧。' },
    8: { title: '信赖', description: 'TA 开始跟你聊工作之外的事。笔记里多了一栏：TA 最近在烦什么、在期待什么。' },
    10: { title: '最佳搭档', description: '满心！办公室里最靠得住的就是你们俩，人物卡变成金边。' },
  },
  new: {
    2: { title: '初识', description: '你们算是认识了。顺口问一句生日吧，记下来。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '熟络', description: '聊得越来越自然。记下 TA 喜欢的东西，和不太想聊的话题。' },
    6: { title: '常来往', description: '来往多起来了。约 TA 一起做件 TA 喜欢的事吧。' },
    8: { title: '交心', description: 'TA 愿意跟你聊心事了。笔记里多了一栏：TA 最近在烦什么、在期待什么。' },
    10: { title: '老友', description: '满心！从新认识走到了老朋友，人物卡变成金边。' },
  },
  deepen: {
    2: { title: '搭上话', description: '你想走近的人，开始回应你了。记下 TA 的生日。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '聊得来', description: '你们发现彼此挺合拍。记下 TA 最爱的东西，还有碰不得的雷区。' },
    6: { title: '投缘', description: '越处越投缘。一起去做件 TA 喜欢的事吧。' },
    8: { title: '知心', description: 'TA 愿意和你聊心事了。笔记里多了一栏：TA 最近在烦什么、在期待什么。' },
    10: { title: '挚友', description: '满心！你想深交的人，真成了挚友，人物卡变成金边。' },
  },
  classmate: {
    2: { title: '同窗', description: '你们又联系上了，不只是群里点个赞。记下 TA 的生日吧。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '叙旧', description: '聊着聊着又回到了从前。记下 TA 现在最爱的东西，和不想被提起的事。' },
    6: { title: '常聚', description: '不只是同学聚会才见。约 TA 一起做件 TA 喜欢的事吧。' },
    8: { title: '交心', description: 'TA 愿意跟你说现在的心事了。笔记里多了一栏：TA 最近在烦什么、在期待什么。' },
    10: { title: '同窗知己', description: '满心！一起长大的那份交情，到现在还在，人物卡变成金边。' },
  },
  other: {
    2: { title: '相识', description: '你们算是相识了。记下 TA 的生日吧。星婆婆说，她现在可以帮你看看你们俩。' },
    4: { title: '相熟', description: '彼此熟起来了。记下 TA 喜欢的东西，和不能碰的雷区。' },
    6: { title: '常来往', description: '来往多了。一起做件 TA 喜欢的事吧。' },
    8: { title: '知心', description: 'TA 愿意和你聊心事了。笔记里多了一栏：TA 最近在烦什么、在期待什么。' },
    10: { title: '至交', description: '满心！人物卡变成金边。' },
  },
};

/** 按关系类型取这一档里程碑的名字和文字（解锁的任务不变） */
export function milestoneFor(m: MilestoneConfig, relation: RelationType): MilestoneConfig {
  const t = BY_RELATION[relation]?.[m.hearts];
  return t ? { ...m, ...t } : m;
}

/** 满心之后的称号 */
export function fullHeartTitle(relation: RelationType): string {
  switch (relation) {
    case 'family': return '至亲';
    case 'romance': return '心上人';
    case 'colleague': return '最佳搭档';
    case 'new': return '老友';
    case 'other': return '至交';
    case 'classmate': return '同窗知己';
    default: return '挚友殿堂';
  }
}
