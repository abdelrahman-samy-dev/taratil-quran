/**
 * «المزامنة» in Settings: link this device with the user's other devices by a
 * short code, see when it last synced, and keep the recovery code.
 */
import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { plural } from '../../lib/arabic';
import { timeOfDay } from '../../lib/format';
import { prefs } from '../../state/prefs';
import { Icon } from '../../ui/Icon';
import { toast } from '../../ui/toast';
import type { Ask } from '../settings/controls';
import { formatCode, normalizeCode } from './codes';
import { QrCode } from './QrCode';
import {
  SyncError,
  createPairCode,
  deleteRemote,
  join,
  startNew,
  startSync,
  syncBusy,
  syncEnded,
  syncError,
  syncNow,
  syncState,
  unlink,
  type SyncState,
} from './sync';
import './sync.css';

/** Opens Settings › المزامنة on the other device with the code filled in. */
const pairLink = (code: string) => `${location.origin}/settings?pair=${code}#set-sync`;

const message = (err: unknown) => (err instanceof SyncError ? err.message : 'حدث خطأ غير متوقع. حاول مرة أخرى.');

/** «الآن»، «منذ ٥ دقائق»، «منذ ساعتين»، or the time. */
function ago(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'الآن';
  if (min < 60) return `منذ ${plural(min, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}`;
  const h = Math.floor(min / 60);
  if (h < 24) return `منذ ${plural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}`;
  return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(at));
}

async function copy(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast('تعذّر النسخ. حدّد النص وانسخه يدويًا.');
  }
}

export function SyncSection({ ask }: { ask: Ask }) {
  useEffect(() => {
    if (syncState.value) startSync();
  }, []);
  const st = syncState.value;
  return st ? <Linked st={st} ask={ask} /> : <NotLinked />;
}

/* ── Not linked ──────────────────────────────────────────────────────────── */

function NotLinked() {
  // A shared link (…/settings?pair=CODE#set-sync) fills the code in; linking still needs a tap.
  const fromLink = useMemo(() => normalizeCode(new URLSearchParams(location.search).get('pair') ?? ''), []);
  const code = useSignal(fromLink ? formatCode(fromLink) : '');
  const busy = useSignal<'' | 'start' | 'join'>('');
  const error = useSignal('');

  const start = async () => {
    busy.value = 'start';
    error.value = '';
    try {
      await startNew();
      toast('فُعّلت المزامنة على هذا الجهاز');
    } catch {
      // Linked already; the first upload is retried automatically (the error shows in the linked view).
    } finally {
      busy.value = '';
    }
  };

  const link = async (e: Event) => {
    e.preventDefault();
    busy.value = 'join';
    error.value = '';
    try {
      await join(code.value);
      toast('رُبط هذا الجهاز وتمت المزامنة');
    } catch (err) {
      if (syncState.peek()) return; // linked, first sync to retry
      error.value = message(err);
    } finally {
      busy.value = '';
    }
  };

  return (
    <>
      {syncEnded.value && (
        <div class="sync-ended" role="status">
          <Icon name="info" size={18} />
          <span>
            توقفت المزامنة على هذا الجهاز لأن نسختك حُذفت من الخادم من جهاز آخر. بقي تقدّمك على هذا الجهاز كما هو، ولإعادة
            المزامنة ابدأها من جديد أو اربط هذا الجهاز بكود.
          </span>
          <button class="btn btn-ghost" onClick={() => (syncEnded.value = false)}>
            حسنًا
          </button>
        </div>
      )}
      <p class="sync-intro">
        <Icon name="info" size={18} />
        <span>
          زامن تقدّمك بين هاتفك وحاسوبك: خطة الحفظ، والورد وأيام القراءة، والعلامات، وآخر موضع قراءة، والإنجازات. تُشفَّر
          البيانات على جهازك قبل إرسالها فلا يقرؤها غيرك، ولا تحتاج إلى حساب. أما المظهر والإشعارات والتلاوات المحمّلة فتبقى
          خاصة بكل جهاز.
        </span>
      </p>

      <div class="set-block">
        <span class="setting-label">أول جهاز تزامنه؟</span>
        <div class="set-actions">
          <button class="btn" onClick={() => void start()} disabled={!!busy.value}>
            <Icon name="refresh" size={18} /> {busy.value === 'start' ? 'جارٍ التفعيل…' : 'ابدأ المزامنة من هذا الجهاز'}
          </button>
        </div>
      </div>

      <form class="set-block sync-join" onSubmit={(e) => void link(e)}>
        <label class="setting-label" for="sync-code">
          عندك كود من جهاز آخر؟
        </label>
        <span class="setting-hint">
          اكتب كود الربط الذي يظهر على جهازك الآخر في «المزامنة»، أو كود الاسترجاع إن كنت حفظته. يُدمج تقدّم هذا الجهاز مع
          تقدّم أجهزتك الأخرى.
        </span>
        <div class="sync-join-row">
          <input
            id="sync-code"
            class="input sync-code-input"
            dir="ltr"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck={false}
            placeholder="K7QM2-X9TD4"
            value={code.value}
            onInput={(e) => (code.value = e.currentTarget.value)}
          />
          <button class="btn" type="submit" disabled={!!busy.value || !code.value.trim()}>
            {busy.value === 'join' ? 'جارٍ الربط…' : 'اربط'}
          </button>
        </div>
        {fromLink && !error.value && <p class="setting-hint">وصل الكود من رابط الربط. اضغط «اربط» لتأكيد ربط هذا الجهاز.</p>}
        {error.value && (
          <p class="sync-error" role="alert">
            {error.value}
          </p>
        )}
      </form>
    </>
  );
}

/* ── Linked ──────────────────────────────────────────────────────────────── */

function Linked({ st, ask }: { st: SyncState; ask: Ask }) {
  const pair = useSignal<{ code: string; expires: number } | null>(null);
  const pairBusy = useSignal(false);
  const pairError = useSignal('');
  const tick = useSignal(Date.now());

  // Refresh «منذ …» and the code's validity.
  useEffect(() => {
    const t = setInterval(() => (tick.value = Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  const now = tick.value;
  const expired = !!pair.value && pair.value.expires <= now;

  const newCode = async () => {
    pairBusy.value = true;
    pairError.value = '';
    try {
      pair.value = await createPairCode();
      tick.value = Date.now();
    } catch (err) {
      pairError.value = message(err);
    } finally {
      pairBusy.value = false;
    }
  };

  const shareLink = async (code: string) => {
    const url = pairLink(code);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ربط تراتيل', text: 'افتح هذا الرابط على جهازك الآخر لربط تراتيل', url });
        return;
      } catch {
        /* closed, or not allowed: copy instead */
      }
    }
    await copy(url, 'نُسخ رابط الربط');
  };

  const stop = async () => {
    const ok = await ask({
      title: 'إيقاف المزامنة على هذا الجهاز؟',
      body: (
        <p>
          يبقى تقدّمك على هذا الجهاز كما هو، لكن لا تصله تغييرات أجهزتك الأخرى. ولإعادة الربط تحتاج كودًا من جهاز آخر أو كود
          الاسترجاع.
        </p>
      ),
      confirm: 'إيقاف المزامنة',
      cancel: 'إبقاؤها',
    });
    if (ok) {
      unlink();
      toast('أُوقفت المزامنة على هذا الجهاز');
    }
  };

  const remove = async () => {
    const ok = await ask({
      title: 'حذف نسختك من الخادم؟',
      body: (
        <p>
          تُحذف النسخة المشفّرة من الخادم وتتوقف المزامنة على هذا الجهاز، ثم على أجهزتك الأخرى المرتبطة عند مزامنتها التالية.
          ويبقى التقدّم على كل جهاز كما هو.
        </p>
      ),
      confirm: 'حذف من الخادم',
      cancel: 'إلغاء',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteRemote();
      toast('حُذفت نسختك من الخادم');
    } catch (err) {
      toast(message(err));
    }
  };

  const busy = syncBusy.value;
  const err = syncError.value;

  return (
    <>
      <div class={`sync-status${err ? ' error' : ' on'}`}>
        <span class="sync-status-icon" aria-hidden="true">
          <Icon name={err ? 'wifiOff' : 'checkCircle'} size={22} />
        </span>
        <span class="setting-text">
          <span class="setting-label">المزامنة مفعّلة على هذا الجهاز</span>
          <span class="setting-hint" aria-live="polite">
            {busy ? 'جارٍ المزامنة…' : st.at ? `آخر مزامنة ${ago(st.at, now)}` : 'لم تكتمل أول مزامنة بعد.'}
          </span>
        </span>
        <button class="btn btn-ghost" onClick={() => void syncNow().catch(() => undefined)} disabled={busy}>
          <Icon name="refresh" size={18} /> زامن الآن
        </button>
      </div>
      {err && (
        <p class="sync-error" role="alert">
          {err}
        </p>
      )}

      <div class="set-block">
        <span class="setting-label">ربط جهاز آخر</span>
        {!pair.value || expired ? (
          <>
            <span class="setting-hint">
              أنشئ كود ربط، ثم افتح تراتيل على الجهاز الآخر واكتبه في الإعدادات ← المزامنة. يصلح الكود مرة واحدة خلال عشر
              دقائق.
            </span>
            <div class="set-actions">
              <button class="btn btn-outline" onClick={() => void newCode()} disabled={pairBusy.value}>
                <Icon name="plus" size={18} /> {pairBusy.value ? 'جارٍ الإنشاء…' : expired ? 'كود جديد' : 'اربط جهازًا آخر'}
              </button>
            </div>
            {expired && <p class="setting-hint">انتهت صلاحية الكود السابق.</p>}
          </>
        ) : (
          <div class="sync-pair">
            <div class="sync-pair-body">
              <QrCode text={pairLink(pair.value.code)} label="رمز QR لرابط الربط" />
              <div class="sync-pair-text">
                <span class="setting-hint">
                  امسح الرمز بكاميرا الجهاز الآخر، أو اكتب هذا الكود فيه في الإعدادات ← المزامنة ← «عندك كود من جهاز آخر؟»
                </span>
                <output class="sync-code" dir="ltr" aria-label={`كود الربط ${[...pair.value.code].join(' ')}`}>
                  {formatCode(pair.value.code)}
                </output>
                <span class="setting-hint">
                  صالح حتى {timeOfDay(new Date(pair.value.expires), undefined, prefs.value.hour12)}، ومرة واحدة. إن كان تراتيل مثبّتًا
                  على الجهاز الآخر فافتحه واكتب الكود فيه، فالرمز قد يفتح الرابط في المتصفح.
                </span>
              </div>
            </div>
            <div class="set-actions">
              <button class="btn btn-ghost" onClick={() => void copy(pair.value!.code, 'نُسخ كود الربط')}>
                <Icon name="copy" size={18} /> نسخ الكود
              </button>
              <button class="btn btn-ghost" onClick={() => void shareLink(pair.value!.code)}>
                <Icon name="share" size={18} /> إرسال رابط الربط
              </button>
            </div>
          </div>
        )}
        {pairError.value && (
          <p class="sync-error" role="alert">
            {pairError.value}
          </p>
        )}
      </div>

      <details class="set-block sync-recovery">
        <summary class="setting-label">كود الاسترجاع</summary>
        <span class="setting-hint">
          احفظه في مكان آمن: به تستعيد تقدّمك إن فقدت أجهزتك كلها. ومن يعرفه يستطيع قراءة تقدّمك، فلا تشاركه مع أحد.
        </span>
        <output class="sync-code small" dir="ltr">
          {formatCode(st.secret)}
        </output>
        <div class="set-actions">
          <button class="btn btn-ghost" onClick={() => void copy(st.secret, 'نُسخ كود الاسترجاع')}>
            <Icon name="copy" size={18} /> نسخ كود الاسترجاع
          </button>
        </div>
      </details>

      <div class="set-block">
        <div class="set-actions">
          <button class="btn btn-ghost" onClick={() => void stop()}>
            <Icon name="x" size={18} /> إيقاف المزامنة على هذا الجهاز
          </button>
          <button class="btn btn-ghost sync-danger" onClick={() => void remove()}>
            <Icon name="trash" size={18} /> حذف نسختي من الخادم
          </button>
        </div>
        <span class="setting-hint">
          تتم المزامنة تلقائيًا عند فتح التطبيق وبعد كل تغيير بثوانٍ.
        </span>
      </div>
    </>
  );
}
