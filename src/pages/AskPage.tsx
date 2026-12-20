/**
 * 「帮 TA 看看」：替朋友求一支签。可以选村里的人，也可以临时填个生日（不保存）。
 * 结果画成一张长图，一键存图发给朋友；不写进数据库，不参与任何计分。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import type { Birth, Person } from '@/db/types';
import { Page, PageHeader } from '@/app/Layout';
import { Panel, Inset } from '@/ui/Panel';
import { Button } from '@/ui/Button';
import { Chip, Chips, Field, Input, Row, Select, Textarea } from '@/ui/Field';
import { useToast } from '@/ui/Toast';
import { Avatar } from '@/pixel/avatar/Avatar';
import { useAi } from '@/features/ai/useAi';
import { friendlyError } from '@/ai/client';
import { play } from '@/audio/sound';
import { FORTUNE_TELLER } from '@/config/fortune-prompt';
import { DialogueBox } from '@/features/fortune/DialogueBox';
import { SHICHEN_OPTIONS } from '@/fortune/chart';
import { ASK_PERIODS, ASK_TOPICS, QUESTION_MAX, askBlocker, buildAskPrompt, canAsk, topicDef, topicLabel, type AskPeriod, type AskResult, type AskTopic } from '@/fortune/askCore';
import { askFortune } from '@/fortune/ask';
import type { Gender } from '@/fortune/dayun';
import { updatePerson } from '@/db/persons';
import { drawAskCard, ASK_CARD_W } from '@/features/ask/card';
import { ensureFont } from '@/features/review/card';
import { saveFile } from '@/features/backup/file';
import fstyles from './FortunePage.module.css';

type Who = { kind: 'person'; id: string } | { kind: 'temp' };

const WAIT_LINES = ['我摇一摇签筒……', '这支签有点意思，我一项一项给你细看。', '星星今晚挺亮，写得细，你多等会儿。'];

export function AskPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const ai = useAi();
  const persons = useLiveQuery(() => db.persons.toArray(), []);
  const others = useMemo(() => (persons ?? []).filter((p) => !p.isMe).sort((a, b) => b.affection - a.affection), [persons]);

  const [who, setWho] = useState<Who>(() => (params.get('person') ? { kind: 'person', id: params.get('person')! } : { kind: 'temp' }));
  const [tempName, setTempName] = useState('');
  const [tempY, setTempY] = useState('');
  const [tempM, setTempM] = useState('');
  const [tempD, setTempD] = useState('');
  const [tempLunar, setTempLunar] = useState(false);
  const [tempHour, setTempHour] = useState('');
  const [topic, setTopic] = useState<AskTopic>('wealth');
  const [period, setPeriod] = useState<AskPeriod>('life');
  const [tempGender, setTempGender] = useState<Gender | ''>('');
  const [progress, setProgress] = useState(0);
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<'single' | 'taken' | ''>('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ r: AskResult; name: string; person: Person | null; topic: AskTopic; period: AskPeriod; question: string; date: Date } | null>(null);
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // 没有人可选时默认临时填
  useEffect(() => {
    if (persons && who.kind === 'person' && !persons.some((p) => p.id === who.id)) setWho({ kind: 'temp' });
  }, [persons, who]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const person = who.kind === 'person' ? (persons ?? []).find((p) => p.id === who.id) ?? null : null;
  const tempBirth: Birth | undefined = useMemo(() => {
    const m = Number(tempM), d = Number(tempD);
    if (!m || !d) return undefined;
    const b: Birth = { month: m, day: d, isLunar: tempLunar || undefined };
    if (tempY && Number(tempY) > 1900) b.year = Number(tempY);
    if (tempHour !== '' && b.year) b.hour = Number(tempHour);
    return b;
  }, [tempY, tempM, tempD, tempLunar, tempHour]);
  const birth = person ? person.birth : tempBirth;
  const name = person ? person.nickname || person.name : tempName.trim();
  const gender: Gender | undefined = (person ? person.gender : tempGender || undefined) ?? undefined;
  const prompt = birth ? buildAskPrompt({ name, birth, topic, period, gender }) : null;
  const level = prompt?.chart.level ?? 0;
  const blocker = askBlocker(birth, period, gender);
  const ready = !blocker && ai.available && !busy;
  const pickGender = (g: Gender) => {
    if (person) void updatePerson(person.id, { gender: g });
    else setTempGender(g);
  };

  const go = async () => {
    if (!birth || !canAsk(birth)) return;
    play('pop');
    setBusy(true);
    setProgress(0);
    setResult(null);
    setCardUrl(null);
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const r = await askFortune({ name, birth, topic, period, question, gender, status: topic === 'love' || topic === 'overall' ? status : '' }, ai.fortuneModel, ac.signal, setProgress);
      setResult({ r, name, person, topic, period, question: question.trim(), date: new Date() });
      play('done');
    } catch (e) {
      if (!ac.signal.aborted) toast(friendlyError(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  // 结果出来就画卡
  useEffect(() => {
    if (!result) return;
    let alive = true;
    ensureFont().then(() => {
      if (!alive) return;
      const c = canvasRef.current ?? document.createElement('canvas');
      canvasRef.current = c;
      drawAskCard(c, { name: result.name, avatar: result.person?.avatar, topic: result.topic, period: result.period, question: result.question, result: result.r, date: result.date }, 2);
      setCardUrl(c.toDataURL('image/png'));
    });
    return () => {
      alive = false;
    };
  }, [result]);

  const save = async () => {
    const c = canvasRef.current;
    if (!c || !result) return;
    try {
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
      if (!blob) throw new Error('存图失败');
      const how = await saveFile(blob, `星婆婆的签-${result.name || '朋友'}-${topicLabel(result.topic)}.png`);
      toast(how === 'shared' ? '已交给系统分享，可以存到相册或直接发给 TA' : '图片已下载');
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') toast('取消了');
      else toast(e instanceof Error ? e.message : '存图失败', 'error');
    }
  };

  const lines = useMemo(() => busy ? WAIT_LINES : result ? [`这支签是「${result.r.sign}」。存下来发给 ${result.name || 'TA'} 吧，图个乐呵。`] : ['替谁问？问什么？说给婆婆听。', '财运、感情、健康、事业都能看，一项一项给你写细。大主意还得 TA 自己拿。'], [busy, result]);

  return (
    <Page>
      <PageHeader title="帮 TA 看看" subtitle={`替人求签 · ${FORTUNE_TELLER.name}`} left={<Button variant="ghost" iconName="back" aria-label="返回" onClick={() => nav('/fortune')} />} />

      <DialogueBox speaker={FORTUNE_TELLER.name} lines={lines} resetKey={busy ? 1 : result ? 2 : 0} />

      {!ai.available && (
        <Inset>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>我这儿的灯还没点上呢。去设置里打开 AI 助手、填上 Key，才能求签。</div>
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
            <span className={fstyles.level}>不保存</span>
          </button>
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
              <Select value={tempLunar ? 'lunar' : 'solar'} onChange={(e) => setTempLunar(e.target.value === 'lunar')}>
                <option value="solar">公历</option>
                <option value="lunar">农历</option>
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
            {person ? '性别会记在 TA 的档案里，排大运要用' : '排大运要用：男女起运方向不同'}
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
        <div style={{ marginTop: 10 }}>
          <Field label="具体想问（可选）" hint={`${question.length} / ${QUESTION_MAX}`}>
            <Textarea rows={2} maxLength={QUESTION_MAX} value={question} placeholder="比如：年底换工作合不合适 / 今年能不能遇到对的人" onChange={(e) => setQuestion(e.target.value)} />
          </Field>
        </div>
      </Panel>

      {blocker && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)', textAlign: 'center' }}>{blocker}</div>}
      <Button variant="primary" block disabled={!ready} onClick={go}>
        {busy ? '婆婆在细批……' : `求一签${level ? ` · 排盘 L${level}` : ''}`}
      </Button>
      {busy && (
        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)', textAlign: 'center' }}>
          已写 {progress} 字 · {period === 'life' ? '一生详批要按大运逐步写，一般三到八分钟，全面详批更久' : '一般一到三分钟'}。别关页面。
        </div>
      )}
      {busy && (
        <Button variant="ghost" block onClick={() => abortRef.current?.abort()}>
          不等了
        </Button>
      )}

      {result && (
        <Panel title={`「${result.r.sign}」`} tight>
          {cardUrl ? <img src={cardUrl} alt={`星婆婆替 ${result.name} 求的签`} style={{ width: '100%', maxWidth: ASK_CARD_W, display: 'block', margin: '0 auto', imageRendering: 'pixelated' }} /> : <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>正在画签……</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
            <Button variant="primary" block disabled={!cardUrl} onClick={save}>
              存成一张图
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={go}>
              再摇一支
            </Button>
          </div>
          <div style={{ fontSize: 10, color: 'var(--ink-soft)', marginTop: 6 }}>签不保存在村里，也不影响任何心数和任务。</div>
        </Panel>
      )}
    </Page>
  );
}
