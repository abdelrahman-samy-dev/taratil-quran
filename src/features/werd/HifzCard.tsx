import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { playSurah } from '../../audio/player';
import { arNum } from '../../lib/arabic';
import { chapters } from '../../quran/data';
import { pageOf } from '../../quran/layout';
import { daysBetween, setHifzDay, today } from '../../state/progress';
import { Icon } from '../../ui/Icon';
import { Progress, Skeleton } from '../../ui/kit';
import { toast } from '../../ui/toast';
import { ChoiceGroup, type Ask } from '../settings/controls';
import {
  DAILY_PRESETS,
  NEAR_DAYS,
  REVIEW_PRESETS,
  SCOPES,
  amountLabel,
  countAyat,
  cut,
  hifzNextLabel,
  hifzPlan,
  lineWeights,
  linesIn,
  loadLineWeights,
  locate,
  markFar,
  markFresh,
  markNear,
  rangeLabel,
  scopeLabel,
  segments,
  sequence,
  studyDays,
  todayTasks,
  undoFar,
  undoFresh,
  type HifzPlan,
  type LineWeights,
  type Seq,
  type Task,
} from './hifz';
import { HifzReminderRow } from '../notify/HifzReminder';
import { formatRange } from '../tasmee/range';
import { countDays, dayLabel } from './logic';

/** Days needed to memorise [from, end) at `daily` lines a day. */
function daysLeft(seq: Seq, w: LineWeights, from: number, daily: number): number {
  let n = 0;
  for (let p = from; p < seq.total; n++) p = cut(seq, w, p, daily);
  return n;
}

/** "نحو ٧ أسطر" */
function linesLabel(lines: number): string {
  const n = Math.max(1, Math.round(lines));
  if (n === 1) return 'نحو سطر واحد';
  if (n === 2) return 'نحو سطرين';
  return `نحو ${arNum(n)} ${n <= 10 ? 'أسطر' : 'سطراً'}`;
}

/** «من …» before a scope, unless the scope already starts with it (من سورة … إلى سورة …). */
function withMin(scope: string): string {
  return scope.startsWith('من ') ? scope : `من ${scope}`;
}

/**
 * Lines a day once the plan runs fully (from its second week): the new portion, the
 * near review (the portions of the last NEAR_DAYS study days) and the far review.
 */
export function dailyLoad(daily: number, review: number): number {
  return daily * (1 + NEAR_DAYS) + review;
}

/** After «قبل»: «يومين», «٣ أيام». */
const since = (n: number) => (n === 2 ? 'يومين' : countDays(n));

/** "٥ صفحات" (15 lines a page), at least one. */
function pagesLabel(lines: number): string {
  const n = Math.max(1, Math.round(lines / 15));
  return n === 1 ? 'صفحة واحدة' : n === 2 ? 'صفحتين' : `${arNum(n)} ${n <= 10 ? 'صفحات' : 'صفحة'}`;
}

export function HifzCard({ ask }: { ask: Ask }) {
  const failed = useSignal(false);
  const attempt = useSignal(0);
  useEffect(() => {
    if (lineWeights.value) return;
    failed.value = false;
    loadLineWeights().catch(() => (failed.value = true));
  }, [attempt.value]);

  const plan = hifzPlan.value;
  const w = lineWeights.value;
  if (!plan) return <HifzSetup w={w} />;
  if (!w) {
    return (
      <section class="card werd-card hifz" aria-labelledby="hifz-title">
        <Head title="خطة الحفظ" />
        {failed.value ? (
          <p class="hint">
            تعذّر تحميل بيانات الخطة.{' '}
            <button class="btn btn-sm btn-ghost" onClick={() => attempt.value++}>
              <Icon name="refresh" size={16} /> إعادة المحاولة
            </button>
          </p>
        ) : (
          <Skeleton lines={4} />
        )}
      </section>
    );
  }
  return <HifzActive plan={plan} w={w} ask={ask} />;
}

function Head({ title, sub, side }: { title: string; sub?: string; side?: preact.ComponentChildren }) {
  return (
    <header class="werd-card-head">
      <span class="werd-card-icon" aria-hidden="true">
        <Icon name="feather" size={20} />
      </span>
      <div class="werd-card-titles">
        <h2 id="hifz-title">{title}</h2>
        {sub && <p class="hint">{sub}</p>}
      </div>
      {side}
    </header>
  );
}

/* ── Setup ───────────────────────────────────────────────────────────────── */

function HifzSetup({ w }: { w: LineWeights | null }) {
  const scope = useSignal<string>('amma');
  const first = useSignal(67);
  const last = useSignal(77);
  const daily = useSignal<number>(7.5);
  const review = useSignal<number>(30);

  const preset = SCOPES.find((s) => s.id === scope.value);
  const from = preset ? preset.first : first.value;
  const to = preset ? preset.last : last.value;
  const seq = useMemo(() => sequence(from, to), [from, to]);
  const days = useMemo(() => (w ? daysLeft(seq, w, 0, daily.value) : 0), [seq, w, daily.value]);

  const start = () => {
    hifzPlan.value = { start: today.value, first: from, last: to, daily: daily.value, review: review.value, pos: 0, rev: 0, days: {} };
    toast('بدأت خطة الحفظ، يسّر الله لك');
  };

  const surahSelect = (label: string, value: number, set: (v: number) => void) => (
    <label class="hifz-select">
      <span>{label}</span>
      <select class="input" value={value} onChange={(e) => set(Number(e.currentTarget.value))}>
        {chapters.map((c) => (
          <option key={c.id} value={c.id}>
            {arNum(c.id)}. {c.ar}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section class="card werd-card hifz" aria-labelledby="hifz-title">
      <Head
        title="خطة الحفظ"
        sub="اختر ما تحفظه ومقدار كل يوم، ويقسّمه التطبيق على الأيام مع مراجعة يومية لما حفظته."
      />

      <ChoiceGroup
        name="hifz-scope"
        legend="ماذا تريد أن تحفظ؟"
        variant="cards"
        class="hifz-scopes"
        value={scope.value}
        options={[
          ...SCOPES.map((s) => ({ value: s.id, label: s.label, hint: s.hint })),
          { value: 'custom', label: 'سور أختارها', hint: 'من سورة إلى سورة، بالترتيب الذي تريده' },
        ]}
        onChange={(v) => (scope.value = v)}
      />
      {!preset && (
        <div class="hifz-custom">
          {surahSelect('أبدأ بسورة', first.value, (v) => (first.value = v))}
          {surahSelect('وأنتهي بسورة', last.value, (v) => (last.value = v))}
        </div>
      )}

      <ChoiceGroup
        name="hifz-daily"
        legend="الحفظ الجديد كل يوم"
        value={daily.value}
        options={DAILY_PRESETS.map((p) => ({ value: p.lines, label: p.label }))}
        onChange={(v) => (daily.value = v)}
      />
      <ChoiceGroup
        name="hifz-review"
        legend="مراجعة المحفوظ القديم كل يوم"
        value={review.value}
        options={REVIEW_PRESETS.map((p) => ({ value: p.lines, label: p.label }))}
        onChange={(v) => (review.value = v)}
      />

      <p class="werd-plan-preview">
        <Icon name="info" size={18} />
        <span>
          {countAyat(seq.total)} {withMin(scopeLabel({ first: from, last: to }))}
          {w ? (
            <>
              ، تحفظها بإذن الله في نحو <b>{countDays(days)}</b> إن حفظت كل يوم.
            </>
          ) : (
            '.'
          )}{' '}
          تُقطع الحصة اليومية عند نهاية آية، وتراجع كل يوم ما حفظته في آخر خمسة أيام حفظت فيها.
        </span>
      </p>
      <p class="werd-plan-preview">
        <Icon name="gauge" size={18} />
        <span>
          بعد أسبوع يصير وردك اليومي نحو <b>{pagesLabel(dailyLoad(daily.value, review.value))}</b>: الحفظ الجديد ومراجعة القريب
          والبعيد.
        </span>
      </p>

      <button class="btn btn-block" onClick={start}>
        <Icon name="check" size={18} /> ابدأ خطة الحفظ
      </button>
    </section>
  );
}

/* ── Active plan ─────────────────────────────────────────────────────────── */

function HifzActive({ plan, w, ask }: { plan: HifzPlan; w: LineWeights; ask: Ask }) {
  const seq = useMemo(() => sequence(plan.first, plan.last), [plan.first, plan.last]);
  const day = today.value;
  const t = todayTasks(plan, seq, w, day);
  // Counted in ayat, like «حفظت … من …» beside it.
  const pct = Math.min(100, Math.floor((plan.pos / seq.total) * 100));
  const lastFresh = Object.keys(plan.days)
    .filter((k) => plan.days[k].n)
    .sort()
    .pop();
  const away = daysBetween(lastFresh ?? plan.start, day);
  const complete = plan.pos >= seq.total;
  const left = complete ? 0 : daysLeft(seq, w, t.fresh && !t.fresh.done ? t.fresh.from : plan.pos, plan.daily);

  // The next new portion in words, for the daily reminder (sent to the push server).
  const nextLabel = complete ? '' : rangeLabel(seq, plan.pos, cut(seq, w, plan.pos, plan.daily));
  useEffect(() => {
    if (hifzNextLabel.value !== nextLabel) hifzNextLabel.value = nextLabel;
  }, [nextLabel]);

  const set = (next: HifzPlan) => {
    hifzPlan.value = next;
    const d = next.days[day];
    setHifzDay(!!d && (!!d.n || !!d.q || !!d.r));
  };

  const fresh = async () => {
    const ok = await ask({
      title: 'خطة حفظ جديدة؟',
      body: <p>تُحذف هذه الخطة المكتملة وسجل أيامها، وتبدأ خطة جديدة تختار نطاقها.</p>,
      confirm: 'خطة جديدة',
      cancel: 'إبقاء الخطة',
    });
    if (ok) hifzPlan.value = null;
  };

  const cancel = async () => {
    const ok = await ask({
      title: 'إلغاء خطة الحفظ؟',
      body: <p>يُحذف تقدّم هذه الخطة ومواعيد مراجعتها، ويبقى حفظك في صدرك بإذن الله.</p>,
      confirm: 'إلغاء الخطة',
      cancel: 'متابعة الخطة',
      danger: true,
    });
    if (!ok) return;
    hifzPlan.value = null;
    toast('أُلغيت خطة الحفظ');
  };

  return (
    <section class="card werd-card hifz" aria-labelledby="hifz-title">
      <Head
        title="خطة الحفظ"
        sub={`${scopeLabel(plan)} · ${amountLabel(plan.daily, DAILY_PRESETS)} كل يوم`}
        side={<span class="tag tag-primary werd-day-tag">حفظت {arNum(pct)}٪</span>}
      />

      <div class="hifz-tasks">
        {!complete && away >= 2 && !plan.days[day]?.n && (
          <p class="werd-pace hifz-away" role="status">
            <Icon name="info" size={16} />
            {lastFresh ? `آخر حفظ جديد كان قبل ${since(away)}` : `بدأت الخطة قبل ${since(away)} ولم تحفظ بعد`}. تابع من حيث
            توقفت، والخطة تمضي بك حصة كل يوم تحفظ فيه.
          </p>
        )}
        {t.fresh ? (
          <TaskBlock
            kicker="الحفظ الجديد"
            seq={seq}
            w={w}
            task={t.fresh}
            doneText="حفظته"
            onDone={() => {
              set(markFresh(plan, t.fresh!, day));
              toast('أحسنت، بارك الله في حفظك');
            }}
            onUndo={() => set(undoFresh(plan, day))}
          />
        ) : (
          <div class="werd-portion done hifz-complete">
            <span class="werd-portion-kicker">أتممت الخطة</span>
            <p class="werd-portion-range">حفظت {scopeLabel(plan)}، بارك الله لك فيه</p>
            <p class="werd-portion-surahs">واصل المراجعة اليومية ليبقى حفظك ثابتاً.</p>
          </div>
        )}
        {t.near && (
          <TaskBlock
            kicker="مراجعة القريب"
            note="ما حفظته في آخر خمسة أيام حفظت فيها"
            seq={seq}
            w={w}
            task={t.near}
            doneText="راجعته"
            onDone={() => set(markNear(plan, day, true))}
            onUndo={() => set(markNear(plan, day, false))}
          />
        )}
        {t.far && (
          <TaskBlock
            kicker="مراجعة البعيد"
            note={`${amountLabel(plan.review, REVIEW_PRESETS)} كل يوم بالتناوب على ما حفظته قبل ذلك`}
            seq={seq}
            w={w}
            task={t.far}
            doneText="راجعته"
            onDone={() => set(markFar(plan, t.far!, day))}
            onUndo={() => set(undoFar(plan, day))}
          />
        )}
      </div>

      <div class="werd-plan-progress">
        <div class="werd-plan-row">
          <span>
            حفظت {countAyat(plan.pos)} من {arNum(seq.total)}
          </span>
          <b>{arNum(pct)}٪</b>
        </div>
        <Progress value={plan.pos} max={seq.total} label="تقدم خطة الحفظ" />
        {!complete && (
          <p class="werd-pace on">
            <Icon name="clock" size={16} />
            بقي نحو {countDays(left)} إن حفظت كل يوم.
          </p>
        )}
      </div>

      <HifzReminderRow />

      <footer class="werd-plan-foot">
        <span class="hint">
          بدأت {dayLabel(plan.start)} · أيام الحفظ: {arNum(studyDays(plan))}
        </span>
        {complete ? (
          <button class="btn btn-sm" onClick={fresh}>
            <Icon name="plus" size={16} /> خطة جديدة
          </button>
        ) : (
          <button class="btn btn-sm btn-ghost" onClick={cancel}>
            <Icon name="x" size={16} /> إلغاء الخطة
          </button>
        )}
      </footer>
    </section>
  );
}

function TaskBlock(props: {
  kicker: string;
  note?: string;
  seq: Seq;
  w: LineWeights;
  task: Task;
  doneText: string;
  onDone: () => void;
  onUndo: () => void;
}) {
  const { seq, w, task } = props;
  const { route } = useLocation();
  const { s, a } = locate(seq, task.from);
  const ayat = task.to - task.from;

  const openMushaf = () => route(`/mushaf/${pageOf(s, a)}?k=${s}:${a}`);

  return (
    <div class={`werd-portion hifz-task${task.done ? ' done' : ''}`}>
      <span class="werd-portion-kicker">{props.kicker}</span>
      <p class="hifz-range">{rangeLabel(seq, task.from, task.to)}</p>
      <p class="werd-portion-surahs">
        {countAyat(ayat)} · {linesLabel(linesIn(seq, w, task.from, task.to))}
        {props.note ? ` · ${props.note}` : ''}
      </p>
      <div class="hifz-links">
        <button class="btn btn-sm btn-ghost" onClick={openMushaf}>
          <Icon name="book" size={16} /> في المصحف
        </button>
        <button class="btn btn-sm btn-ghost" onClick={() => void playSurah(s, { ayah: a, riwaya: 'hafs' })}>
          <Icon name="headphones" size={16} /> استمع
        </button>
        <a class="btn btn-sm btn-ghost" href={`/tafsir/tasmee?r=${formatRange(segments(seq, task.from, task.to))}`}>
          <Icon name="eyeOff" size={16} /> سمّع
        </a>
      </div>
      <div class="werd-portion-foot">
        {task.done ? (
          <>
            <span>
              <Icon name="checkCircle" size={16} /> تمّ اليوم
            </span>
            <button class="btn btn-sm btn-ghost" onClick={props.onUndo}>
              تراجع
            </button>
          </>
        ) : (
          <>
            <span />
            <button class="btn btn-sm" onClick={props.onDone}>
              <Icon name="check" size={16} /> {props.doneText}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
