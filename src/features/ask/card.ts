/**
 * 签卡：直接画在 canvas 上（所见即所存）。宽 360，高度跟着内容走，内容再长也是一张图。
 */
import { buildAvatar } from '@/pixel/avatar/build';
import type { AvatarConfig } from '@/db/types';
import type { Grid } from '@/pixel/painter';
import { fortuneTellerAvatar } from '@/features/fortune/teller';
import { periodLabel, topicLabel, wrapText, type AskPeriod, type AskResult, type AskTopic } from '@/fortune/askCore';

export const ASK_CARD_W = 360;
const PAD = 24;
const INNER = ASK_CARD_W - PAD * 2;

const C = {
  woodDark: '#5c3a1e',
  woodLight: '#8b5a2b',
  paper: '#f4e4bc',
  paperDark: '#e8d5a3',
  paperDeep: '#d9c08a',
  ink: '#3b2412',
  inkSoft: '#7a5a3a',
  gold: '#f5c542',
  goldDark: '#b8891c',
  red: '#a8323c',
  purple: '#6b3fa0',
  white: '#fff8e7',
};

const FONT = (size: number) => `${size}px FusionPixel, "Microsoft YaHei", sans-serif`;

export interface AskCardData {
  name: string;
  avatar?: AvatarConfig;
  topic: AskTopic;
  period: AskPeriod;
  question?: string;
  result: AskResult;
  date: Date;
}

type Op = (ctx: CanvasRenderingContext2D, y: number) => void;

function drawGrid(ctx: CanvasRenderingContext2D, g: Grid, x: number, y: number, scale: number) {
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      const c = g.data[j * g.w + i];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
    }
}

function pxBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, border: string) {
  ctx.fillStyle = border;
  ctx.fillRect(x + 2, y, w - 4, h);
  ctx.fillRect(x, y + 2, w, h - 4);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
}

/** 像素星：实心金 / 空心描边，7×7 */
const STAR = ['...#...', '..###..', '#######', '.#####.', '.##.##.', '##...##', '.......'];
function drawStars(ctx: CanvasRenderingContext2D, n: number, x: number, y: number, scale = 1) {
  for (let k = 0; k < 5; k++) {
    const on = k < n;
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 7; i++) {
        if (STAR[j][i] !== '#') continue;
        ctx.fillStyle = on ? C.gold : C.paperDeep;
        ctx.fillRect(x + (k * 9 + i) * scale, y + j * scale, scale, scale);
      }
  }
}
const STARS_W = 5 * 9 - 2;

/**
 * 先排版（算出每一块的高度），再按总高度建画布一次画完。
 * 返回画好的高度（CSS 像素）。
 */
export function drawAskCard(canvas: HTMLCanvasElement, d: AskCardData, dpr = 2): number {
  const measureCtx = canvas.getContext('2d')!;
  const measure = (size: number) => (t: string) => {
    measureCtx.font = FONT(size);
    return measureCtx.measureText(t).width;
  };
  const ops: Op[] = [];
  let h = 0;
  const push = (height: number, op: Op) => {
    const y = h;
    ops.push((ctx) => op(ctx, y));
    h += height;
  };
  const textLines = (s: string, size: number, color: string, lineH: number, maxW = INNER, x = PAD, align: CanvasTextAlign = 'left') => {
    const lines = wrapText(s, maxW, measure(size));
    push(lines.length * lineH, (ctx, y) => {
      ctx.font = FONT(size);
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = 'top';
      lines.forEach((l, i) => ctx.fillText(l, align === 'center' ? ASK_CARD_W / 2 : x, y + i * lineH));
    });
  };
  const gap = (n: number) => push(n, () => {});

  const r = d.result;
  // 页眉：木条 + 标题
  push(44, (ctx, y) => {
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(0, y, ASK_CARD_W, 44);
    ctx.fillStyle = C.woodLight;
    ctx.fillRect(0, y + 40, ASK_CARD_W, 4);
    ctx.font = FONT(16);
    ctx.fillStyle = C.gold;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('星婆婆替你求的签', ASK_CARD_W / 2, y + 13);
  });
  gap(16);
  // 谁 · 问什么 · 什么时候
  push(52, (ctx, y) => {
    if (d.avatar) drawGrid(ctx, buildAvatar(d.avatar), PAD, y, 2);
    const tx = d.avatar ? PAD + 58 : PAD;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = FONT(20);
    ctx.fillStyle = C.ink;
    ctx.fillText(d.name || '这位朋友', tx, y + 4);
    ctx.font = FONT(12);
    ctx.fillStyle = C.inkSoft;
    ctx.fillText(`问${topicLabel(d.topic)} · 看${periodLabel(d.period)}`, tx, y + 32);
  });
  if (d.question?.trim()) {
    gap(4);
    textLines(`「${d.question.trim()}」`, 12, C.inkSoft, 18);
  }
  gap(14);
  // 签牌：竖着一块红底金字的签名
  const signChars = [...r.sign.replace(/[「」\s]/g, '')].slice(0, 4);
  const signH = 30 + signChars.length * 30;
  push(signH, (ctx, y) => {
    const w = 64;
    const x = (ASK_CARD_W - w) / 2;
    pxBox(ctx, x, y, w, signH, C.red, C.woodDark);
    ctx.fillStyle = C.gold;
    ctx.fillRect(x + 8, y + 8, w - 16, 2);
    ctx.fillRect(x + 8, y + signH - 10, w - 16, 2);
    ctx.font = FONT(24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    signChars.forEach((ch, i) => ctx.fillText(ch, ASK_CARD_W / 2, y + 16 + i * 30));
  });
  gap(14);
  // 签诗
  for (const line of r.verse.slice(0, 4)) textLines(line, 16, C.ink, 24, INNER, PAD, 'center');
  gap(8);
  if (r.verseExplain) textLines(r.verseExplain, 12, C.inkSoft, 19);
  gap(12);
  // 一句话
  const summaryLines = wrapText(r.summary, INNER - 24, measure(14));
  const sumH = summaryLines.length * 22 + 20;
  push(sumH, (ctx, y) => {
    pxBox(ctx, PAD, y, INNER, sumH, C.paperDark, C.paperDeep);
    ctx.font = FONT(14);
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    summaryLines.forEach((l, i) => ctx.fillText(l, PAD + 12, y + 10 + i * 22));
  });
  gap(14);
  // 总体 + 各方面星级
  const heading = (title: string, color = C.woodDark) =>
    push(26, (ctx, y) => {
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(PAD, y + 20, INNER, 2);
      ctx.font = FONT(15);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title, PAD, y);
    });
  heading('运势一览');
  gap(6);
  push(22, (ctx, y) => {
    ctx.font = FONT(13);
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('总体', PAD, y + 2);
    drawStars(ctx, r.overallStars, ASK_CARD_W - PAD - STARS_W * 2, y + 2, 2);
  });
  for (const rt of r.ratings) {
    const nameLines = wrapText(rt.aspect.replace(/（.*?）/g, ''), INNER - STARS_W - 12, measure(13));
    const noteLines = wrapText(rt.note, INNER - 12, measure(11));
    const nameH = nameLines.length * 18;
    const rowH = nameH + 2 + noteLines.length * 16 + 6;
    push(rowH, (ctx, y) => {
      ctx.font = FONT(13);
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      nameLines.forEach((l, i) => ctx.fillText(l, PAD, y + 2 + i * 18));
      drawStars(ctx, rt.stars, ASK_CARD_W - PAD - STARS_W, y + 4);
      ctx.font = FONT(11);
      ctx.fillStyle = C.inkSoft;
      noteLines.forEach((l, i) => ctx.fillText(l, PAD + 12, y + nameH + 2 + i * 16));
    });
  }
  gap(16);
  heading('细说');
  gap(10);
  // 小节
  for (const s of r.sections) {
    // 标题可能很长（AI 会在后面加一句点题的话），按宽度折行，别画出卡外
    const titleLines = wrapText(s.title, INNER - 12, measure(14));
    push(titleLines.length * 21 + 3, (ctx, y) => {
      ctx.fillStyle = C.goldDark;
      ctx.fillRect(PAD, y + 5, 6, 6);
      ctx.font = FONT(14);
      ctx.fillStyle = C.woodDark;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      titleLines.forEach((l, i) => ctx.fillText(l, PAD + 12, y + i * 21));
    });
    textLines(s.body, 13, C.ink, 21);
    gap(14);
  }
  // 走势
  if (r.timeline.length) {
    heading(d.period === 'life' ? '一生走势' : '走势');
    gap(8);
    for (const t of r.timeline) {
      const lines = wrapText(t.text, INNER - 12, measure(12));
      const labelLines = wrapText(t.label, INNER - STARS_W - 12, measure(13));
      const labelH = labelLines.length * 18;
      const rowH = labelH + 2 + lines.length * 18 + 6;
      push(rowH, (ctx, y) => {
        ctx.font = FONT(13);
        ctx.fillStyle = C.woodDark;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        labelLines.forEach((l, i) => ctx.fillText(l, PAD, y + 2 + i * 18));
        drawStars(ctx, t.stars, ASK_CARD_W - PAD - STARS_W, y + 4);
        ctx.font = FONT(12);
        ctx.fillStyle = C.ink;
        lines.forEach((l, i) => ctx.fillText(l, PAD + 12, y + labelH + 2 + i * 18));
      });
    }
    gap(14);
  }
  // 宜 / 少做
  const list = (title: string, items: string[], color: string) => {
    if (!items.length) return;
    push(22, (ctx, y) => {
      ctx.font = FONT(14);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title, PAD, y);
    });
    for (const it of items) textLines(`· ${it}`, 13, C.ink, 20, INNER - 12, PAD + 12);
    gap(10);
  };
  list('宜', r.dos, C.goldDark);
  list('这段时间少做', r.donts, C.red);
  // 开运
  const lk = r.lucky;
  if (lk && (lk.colors.length || lk.numbers.length || lk.direction || lk.item)) {
    const items = [lk.colors.length ? `幸运色：${lk.colors.join('、')}` : '', lk.numbers.length ? `幸运数字：${lk.numbers.join('、')}` : '', lk.direction ? `旺的方位：${lk.direction}` : '', lk.item ? `随身小物：${lk.item}` : ''].filter(Boolean);
    const lines = items.flatMap((it) => wrapText(it, INNER - 24, measure(12)));
    const boxH = 30 + lines.length * 19 + 10;
    push(boxH, (ctx, y) => {
      pxBox(ctx, PAD, y, INNER, boxH, C.paperDark, C.goldDark);
      ctx.font = FONT(13);
      ctx.fillStyle = C.goldDark;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('开运', PAD + 12, y + 10);
      ctx.font = FONT(12);
      ctx.fillStyle = C.ink;
      lines.forEach((l, i) => ctx.fillText(l, PAD + 12, y + 30 + i * 19));
    });
    gap(14);
  }
  // 依据
  if (r.basis.length) {
    gap(4);
    textLines(`依据：${r.basis.join('；')}`, 11, C.inkSoft, 17);
  }
  gap(16);
  // 页脚：星婆婆 + 日期 + 声明
  push(56, (ctx, y) => {
    ctx.fillStyle = C.paperDeep;
    ctx.fillRect(PAD, y, INNER, 2);
    drawGrid(ctx, buildAvatar(fortuneTellerAvatar), PAD, y + 10, 1);
    ctx.font = FONT(11);
    ctx.fillStyle = C.inkSoft;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const dt = `${d.date.getFullYear()}.${d.date.getMonth() + 1}.${d.date.getDate()}`;
    ctx.fillText(`人情村 · 星婆婆 · ${dt}`, PAD + 32, y + 12);
    ctx.fillText('图个乐呵，大事还得自己拿主意', PAD + 32, y + 28);
  });

  const total = Math.ceil(h + 8);
  canvas.width = ASK_CARD_W * dpr;
  canvas.height = total * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  // 羊皮纸底 + 木框
  ctx.fillStyle = C.woodDark;
  ctx.fillRect(0, 0, ASK_CARD_W, total);
  ctx.fillStyle = C.paper;
  ctx.fillRect(4, 4, ASK_CARD_W - 8, total - 8);
  for (const op of ops) op(ctx, 0);
  // 木框四边再压一圈（页眉木条会盖住上边）
  ctx.fillStyle = C.woodDark;
  ctx.fillRect(0, 0, 4, total);
  ctx.fillRect(ASK_CARD_W - 4, 0, 4, total);
  ctx.fillRect(0, total - 4, ASK_CARD_W, 4);
  return total;
}
