/**
 * 「帮 TA 看看」：替朋友求一支签。可以选村里的人，也可以临时填个生日。
 * 后台写（离开页面也接着写），写完存进「看过的签」，随时回看、存图；不参与任何计分。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import type { AskReading, Birth } from '@/db/types';
import { Page, PageHeader } from '@/app/Layout';
import { Panel, Inset } from '@/ui/Panel';
import { Button } from '@/ui/Button';
import { Chip, Chips, Field, Input, Row, Select, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/Toast';
import { Avatar } from '@/pixel/avatar/Avatar';
import { useAi } from '@/features/ai/useAi';
import { play } from '@/audio/sound';
import { FORTUNE_TELLER } from '@/config/fortune-prompt';
import { DialogueBox } from '@/features/fortune/DialogueBox';
import { SHICHEN_OPTIONS, leapMonthOf } from '@/fortune/chart';
import { ASK_PERIODS, ASK_TOPICS, QUESTION_MAX, askBlocker, askToText, buildAskPrompt, canAsk, periodLabel, topicDef, topicLabel, type AskPeriod, type AskTopic } from '@/fortune/askCore';
import { cancelAskJob, onAskJobDone, startAskJob, useAskJobs } from '@/fortune/askJobs';
import type { Gender } from '@/fortune/dayun';
import { updatePerson } from '@/db/persons';
import { drawAskCard, ASK_CARD_W } from '@/features/ask/card';
import { ensureFont } from '@/features/review/card';
import { saveFile } from '@/features/backup/file';
import fstyles from './FortunePage.module.css';

type Who = { kind: 'person'; id: string } | { kind: 'temp' };

const WAIT_LINES = ['我摇一摇签筒……', '这支签有点意思，我一项一项给你细看。', '星星今晚挺亮，写得细，你多等会儿。'];

/** 填「做什么的」有用的题 */
const JOB_TOPICS: AskTopic[] = ['wealth', 'career', 'overall'];

export function AskPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const ai = useAi();
  const persons = useLiveQuery(() => db.persons.toArray(), []);
  const me = (persons ?? []).find((p) => p.isMe) ?? null;
  const others = useMemo(() => (persons ?? []).filter((p) => !p.isMe).sort((a, b) => b.affection - a.affection), [persons]);

  const [who, setWho] = useState<Who>(() => (params.get('person') ? { kind: 'person', id: params.get('person')! } : { kind: 'temp' }));
  const [tempName, setTempName] = useState('');
  const [tempY, setTempY] = useState('');
  const [tempM, setTempM] = useState('');
  const [tempD, setTempD] = useState('');
  const [tempLunar, setTempLunar] = useState(false);
  const [tempLeap, setTempLeap] = useState(false);
  const [tempHour, setTempHour] = useState('');
  const [topic, setTopic] = useState<AskTopic>('wealth');
  const [period, setPeriod] = useState<AskPeriod>('life');
  const [tempGender, setTempGender] = useState<Gender | ''>('');
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<'single' | 'taken' | ''>('');
  const [job, setJob] = useState('');
  const [pastCheck, setPastCheck] = useState(false);
  /** 填的这一年正好闰这个月，才给选闰月 */
  const leapOk = Number(tempY) > 1900 && Number(tempY) <= 2100 && Number(tempM) > 0 && leapMonthOf(Number(tempY)) === Number(tempM);
  const jobs = useAskJobs();
  const busy = jobs.length > 0;
  const readings = useLiveQuery(() => db.readings.orderBy('createdAt').reverse().toArray(), []);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened: AskReading | null = (readings ?? []).find((r) => r.id === openId) ?? null;
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // 没有人可选时默认临时填
  useEffect(() => {
    if (persons && who.kind === 'person' && !persons.some((p) => p.id === who.id)) setWho({ kind: 'temp' });
  }, [persons, who]);
  // 在这个页面上等着时，写好了直接打开
  useEffect(() => onAskJobDone((r) => { if (r.ok && r.readingId) setOpenId(r.readingId); }), []);
  useEffect(() => {
    if (opened) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [opened?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const person = who.kind === 'person' ? (persons ?? []).find((p) => p.id === who.id) ?? null : null;
  const tempBirth: Birth | undefined = useMemo(() => {
    const m = Number(tempM), d = Number(tempD);
    if (!m || !d) return undefined;
    const b: Birth = { month: m, day: d, isLunar: tempLunar || undefined };
    if (tempY && Number(tempY) > 1900) b.year = Number(tempY);
    if (tempLunar && tempLeap && leapOk) b.isLeap = true;
    if (tempHour !== '' && b.year) b.hour = Number(tempHour);
    return b;
  }, [tempY, tempM, tempD, tempLunar, tempLeap, leapOk, tempHour]);
  const birth = person ? person.birth : tempBirth;
  const name = person ? person.nickname || person.name : tempName.trim();
  const gender: Gender | undefined = (person ? person.gender : tempGender || undefined) ?? undefined;
  const prompt = birth ? buildAskPrompt({ name, birth, topic, period, gender }) : null;
  const blocker = askBlocker(birth, period, gender);
  const ready = !blocker && ai.available && !busy;
  const pickGender = (g: Gender) => {
    if (person) void updatePerson(person.id, { gender: g });
    else setTempGender(g);
  };

  const go = () => {
    if (!birth || !canAsk(birth)) return;
    if (!navigator.onLine) {
      toast('现在没网，联网后再求。求过的签可以照常看', 'error');
      return;
    }
    play('pop');
    setOpenId(null);
    startAskJob({
      input: { name, birth, topic, period, question: topic === 'wealth' ? '' : question, gender, self: Boolean(person?.isMe), status: topic === 'love' || topic === 'overall' ? status : '', job: JOB_TOPICS.includes(topic) ? job.trim() : '', pastCheck: topic === 'wealth' && pastCheck },
      topicName: topicLabel(topic),
      model: ai.fortuneModel,
      personId: person?.id,
      avatar: person?.avatar,
    });
    toast('婆婆开始写了，可以先去别处逛逛，写好了会提醒你');
  };

  // 打开一支签就画卡
  useEffect(() => {
    setCardUrl(null);
    if (!opened) return;
    let alive = true;
    ensureFont().then(() => {
      if (!alive) return;
      const c = canvasRef.current ?? document.createElement('canvas');
      canvasRef.current = c;
      drawAskCard(c, { name: opened.name, avatar: opened.avatar, topic: opened.topic, period: opened.period, question: opened.question, result: opened.result, date: new Date(opened.createdAt) }, 2);
      setCardUrl(c.toDataURL('image/png'));
    });
    return () => {
      alive = false;
    };
  }, [opened]);

  const save = async () => {
    const c = canvasRef.current;
    if (!c || !opened) return;
    try {
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
      if (!blob) throw new Error('存图失败');
      const how = await saveFile(blob, `星婆婆的签-${opened.name || '朋友'}-${topicLabel(opened.topic)}.png`);
      toast(how === 'shared' ? '已交给系统分享，可以存到相册或直接发给 TA' : '图片已下载');
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') toast('取消了');
      else toast(e instanceof Error ? e.message : '存图失败', 'error');
    }
  };

  const copy = async () => {
    if (!opened) return;
    const text = askToText(opened.result, { name: opened.name, topic: opened.topic, period: opened.period, question: opened.question, date: new Date(opened.createdAt) });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 老浏览器 / 没权限：退回到选中文本再复制
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      if (!ok) {
        toast('复制失败，换个浏览器试试', 'error');
        return;
      }
    }
    play('done');
    toast('全文已复制，可以直接粘贴发给 TA');
  };

  const remove = async (r: AskReading) => {
    if (!window.confirm(`删掉替${r.name || '朋友'}求的这支「${topicLabel(r.topic)}」签？`)) return;
    await db.readings.delete(r.id);
    if (openId === r.id) setOpenId(null);
  };

  const lines = useMemo(() => busy ? WAIT_LINES : opened ? [`这支签是「${opened.result.sign}」。存下来发给 ${opened.name || 'TA'} 吧，图个乐呵。`] : ['替谁问？问什么？说给婆婆听。', '财运、感情、健康、事业都能看，一项一项给你写细。大主意还得 TA 自己拿。'], [busy, opened]);

  return (
    <Page>
      <PageHeader title="帮 TA 看看" subtitle={`替人求签 · ${FORTUNE_TELLER.name}`} left={<Button variant="ghost" iconName="back" aria-label="返回" onClick={() => nav('/fortune')} />} />

      <DialogueBox speaker={FORTUNE_TELLER.name} lines={lines} resetKey={busy ? 1 : opened ? `o${opened.id}` : 0} />

      {!ai.available && (
        <Inset>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>我这儿的灯还没点上呢。去设置里打开高级功能、填上密钥，才能求签。</div>
          <Button size="small" variant="ghost" style={{ marginTop: 8 }} onClick={() => nav('/settings')}>
            去设置
          </Button>
        </Inset>
      )}

      <Panel title="替谁问" tight>
        <div className={fstyles.picker}>
          <button type="button" className={`${fstyles.pick} px-corner-sm ${who.kind === 'temp' ? fstyles.pickActive : ''}`} onClick={() => setWho({ kind: 'temp' })}>
            <span style={{ width: 48, height: 48, display: 'grid', placeItems: 'center', fontSize: 24 }}>？</span>
            <span className={fstyles.pickName}>临时填</span>
            <span className={fstyles.level}>不进村</span>
          </button>
          {me && (
            <button type="button" className={`${fstyles.pick} px-corner-sm ${who.kind === 'person' && who.id === me.id ? fstyles.pickActive : ''}`} onClick={() => setWho({ kind: 'person', id: me.id })}>
              <Avatar config={me.avatar} scale={2} />
              <span className={fstyles.pickName}>我自己</span>
              <span className={fstyles.level}>{canAsk(me.birth) ? '有生日' : '缺生日'}</span>
            </button>
          )}
          {others.map((p) => (
            <button key={p.id} type="button" className={`${fstyles.pick} px-corner-sm ${who.kind === 'person' && who.id === p.id ? fstyles.pickActive : ''}`} onClick={() => setWho({ kind: 'person', id: p.id })}>
              <Avatar config={p.avatar} scale={2} />
              <span className={fstyles.pickName}>{p.nickname || p.name}</span>
              <span className={fstyles.level}>{canAsk(p.birth) ? '有生日' : '缺生日'}</span>
            </button>
          ))}
        </div>

        {who.kind === 'temp' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            <Field label="签上写的称呼">
              <Input value={tempName} maxLength={12} placeholder="比如：小美" onChange={(e) => setTempName(e.target.value)} />
            </Field>
            <Field label="生日" hint="年份和时辰知道就填，看得更细；不知道也能看个大概">
              <Row>
                <Input inputMode="numeric" placeholder="年（可选）" value={tempY} onChange={(e) => setTempY(e.target.value.replace(/\D/g, '').slice(0, 4))} />
                <Input inputMode="numeric" placeholder="月" value={tempM} onChange={(e) => setTempM(e.target.value.replace(/\D/g, '').slice(0, 2))} />
                <Input inputMode="numeric" placeholder="日" value={tempD} onChange={(e) => setTempD(e.target.value.replace(/\D/g, '').slice(0, 2))} />
              </Row>
            </Field>
            <Row>
              <Select value={tempLunar ? (tempLeap && leapOk ? 'leap' : 'lunar') : 'solar'} onChange={(e) => { setTempLunar(e.target.value !== 'solar'); setTempLeap(e.target.value === 'leap'); }}>
                <option value="solar">公历</option>
                <option value="lunar">农历</option>
                {leapOk && <option value="leap">农历闰月</option>}
              </Select>
              <Select value={tempHour} disabled={!tempY} onChange={(e) => setTempHour(e.target.value)}>
                <option value="">{tempY ? '时辰不知道' : '填了年份才能选时辰'}</option>
                {SHICHEN_OPTIONS.map((s) => (
                  <option key={s.zhi} value={s.hour}>
                    {s.label} {s.range}
                  </option>
                ))}
              </Select>
            </Row>
          </div>
        )}

        <div style={{ marginTop: 10 }}>
          <Chips>
            {([['female', '女'], ['male', '男']] as const).map(([g, label]) => (
              <Chip key={g} active={gender === g} onClick={() => pickGender(g)}>
                {label}
              </Chip>
            ))}
          </Chips>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)', marginTop: 4 }}>
            {person ? (person.isMe ? '性别会记在你的档案里，排大运要用' : '性别会记在 TA 的档案里，排大运要用') : '排大运要用：男女起运方向不同'}
          </div>
        </div>
        {prompt?.dayun && (
          <Inset style={{ marginTop: 8 }}>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>
              大运：{prompt.dayun.startText}
              <div style={{ marginTop: 4, color: 'var(--ink)' }}>
                {prompt.dayun.steps.map((d) => (
                  <span key={d.ganZhi} style={{ marginRight: 8, fontWeight: d.current ? 'bold' : undefined, color: d.current ? 'var(--gold-dark)' : undefined }}>
                    {d.ganZhi} {d.startAge}–{d.endAge}
                  </span>
                ))}
              </div>
            </div>
          </Inset>
        )}

        {person && !canAsk(person.birth) && (
          <Inset style={{ marginTop: 8 }}>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>{FORTUNE_TELLER.noBirth}</div>
            <Button size="small" variant="ghost" style={{ marginTop: 8 }} onClick={() => nav(`/person/${person.id}/edit`)}>
              去填 {person.nickname || person.name} 的生日
            </Button>
          </Inset>
        )}
      </Panel>

      <Panel title="问什么" tight>
        <Chips>
          {ASK_TOPICS.map((t) => (
            <Chip key={t.key} active={topic === t.key} onClick={() => setTopic(t.key)}>
              {t.label}
            </Chip>
          ))}
        </Chips>
        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)', margin: '6px 0 10px' }}>
          会逐项细看：{topicDef(topic).aspects.map((a) => a.replace(/（.*?）/g, '')).join('、')}
          {topic === 'health' && <div style={{ marginTop: 4 }}>只看精力、作息、情绪和保养方向，不预测疾病；身体不舒服请去看医生。</div>}
        </div>
        {(topic === 'love' || topic === 'overall') && (
          <div style={{ marginBottom: 10 }}>
            <Chips>
              {([['', '感情状态不说'], ['single', '单身'], ['taken', '有伴']] as const).map(([k, label]) => (
                <Chip key={k} active={status === k} onClick={() => setStatus(k)}>
                  {label}
                </Chip>
              ))}
            </Chips>
          </div>
        )}
        <Chips>
          {ASK_PERIODS.map((p) => (
            <Chip key={p.key} active={period === p.key} onClick={() => setPeriod(p.key)}>
              {p.label}
            </Chip>
          ))}
        </Chips>
        {JOB_TOPICS.includes(topic) && (
          <div style={{ marginTop: 10 }}>
            <Field label="做什么的（可选）" hint="填了会贴着这一行讲怎么挣">
              <Input value={job} maxLength={30} placeholder="比如：做外贸 / 上班做设计 / 自己开店" onChange={(e) => setJob(e.target.value)} />
            </Field>
          </div>
        )}
        {topic === 'wealth' && (
          <div style={{ marginTop: 10 }}>
            <Chips>
              <Chip active={pastCheck} onClick={() => setPastCheck((v) => !v)}>
                先对对过去
              </Chip>
            </Chips>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)', marginTop: 4 }}>选了会先说几个过去的年份钱上怎么样，对得上再看以后</div>
          </div>
        )}
        {/* 财运只看财运，不单独答问题 */}
        {topic !== 'wealth' && (
          <div style={{ marginTop: 10 }}>
            <Field label="具体想问（可选）" hint={`${question.length} / ${QUESTION_MAX}`}>
              <Textarea rows={2} maxLength={QUESTION_MAX} value={question} placeholder="比如：年底换工作合不合适 / 今年能不能遇到对的人" onChange={(e) => setQuestion(e.target.value)} />
            </Field>
          </div>
        )}
      </Panel>

      {blocker && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)', textAlign: 'center' }}>{blocker}</div>}
      <Button variant="primary" block disabled={!ready} onClick={go}>
        {busy ? '婆婆在细批……' : '求一签'}
      </Button>
      {jobs.map((j) => (
        <Inset key={j.id}>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>
            正在写：替{j.name || '朋友'}求的「{j.topicName}」· {periodLabel(j.period)} · 已写 {j.chars} 字
          </div>
          <Button size="small" variant="ghost" style={{ marginTop: 6 }} onClick={() => cancelAskJob(j.id)}>
            不等了
          </Button>
        </Inset>
      ))}

      {opened && (
        <div ref={resultRef}>
          <Panel title={`「${opened.result.sign}」`} tight>
            {cardUrl ? <img src={cardUrl} alt={`星婆婆替 ${opened.name} 求的签`} style={{ width: '100%', maxWidth: ASK_CARD_W, display: 'block', margin: '0 auto', imageRendering: 'pixelated' }} /> : <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>正在画签……</div>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
              <Button variant="primary" block disabled={!cardUrl} onClick={save}>
                存成一张图
              </Button>
              <Button block onClick={copy}>
                复制全文
              </Button>
              <Button variant="ghost" block onClick={() => setOpenId(null)}>
                收起
              </Button>
            </div>
          </Panel>
        </div>
      )}

      <Panel title={`看过的签${readings?.length ? ` · ${readings.length}` : ''}`} tight>
        {!readings?.length && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>求过的签都会存在这里，随时回看、重新存图。</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(readings ?? []).map((r) => (
            <div
              key={r.id}
              className="px-corner-sm"
              onClick={() => setOpenId(r.id)}
              role="button"
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', cursor: 'pointer', background: openId === r.id ? 'var(--gold)' : 'var(--paper-dark)', border: '2px solid var(--paper-deep)' }}
            >
              {r.avatar ? <Avatar config={r.avatar} scale={1} /> : <span style={{ width: 24, textAlign: 'center' }}>？</span>}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {r.name || '朋友'} ·「{r.result.sign}」
                </div>
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>
                  {topicLabel(r.topic)} · {periodLabel(r.period)} · {new Date(r.createdAt).toLocaleDateString('zh-CN')}
                </div>
              </div>
              <Button size="small" variant="ghost" aria-label="删除" iconName="trash" onClick={(e) => { e.stopPropagation(); void remove(r); }} />
            </div>
          ))}
        </div>
        <div style={{ fontSize: 10, color: 'var(--ink-soft)', marginTop: 6 }}>签不影响任何心数和任务。删掉村里的人，TA 的签也会一起删掉。</div>
      </Panel>
    </Page>
  );
}
