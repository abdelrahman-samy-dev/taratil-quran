/**
 * The daily memorisation reminder: chosen in Settings («الإشعارات») or from the
 * memorisation plan card. It reaches the device as a push notification.
 */
import { useSignal } from '@preact/signals';
import { arNum } from '../../lib/arabic';
import { timeOfDay } from '../../lib/format';
import { prefs } from '../../state/prefs';
import { Icon } from '../../ui/Icon';
import { Switch } from '../../ui/kit';
import { PRAYER_NAMES } from '../prayer/calc';
import { hifzPlan } from '../werd/hifz';
import { DENIED_TEXT, enablePush, pushBusy, pushError, pushSupport } from './push';
import { HIFZ_AFTER, HIFZ_AFTER_MIN, type HifzAt } from './schedule';
import { notifyChoices, setChoice } from './state';
import './hifz-reminder.css';

/** The default: after Fajr, the time memorisers have long kept. */
export const DEFAULT_HIFZ_AT: HifzAt = 'fajr';

/** Whole hours offered, on the device clock. */
const HOURS = Array.from({ length: 19 }, (_, i) => i + 5);

function clock(minutes: number): string {
  return timeOfDay(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60), undefined, prefs.value.hour12);
}

/** «بعد الفجر بنصف ساعة»، «الساعة ٩:٠٠ م». */
export function hifzAtLabel(at: HifzAt): string {
  if (typeof at === 'number') return `الساعة ${clock(at)}`;
  return `بعد أذان ${PRAYER_NAMES[at]} بنصف ساعة`;
}

const encode = (at: HifzAt) => String(at);
const decode = (v: string): HifzAt => ((HIFZ_AFTER as readonly string[]).includes(v) ? (v as HifzAt) : Number(v));

function TimeSelect({ value, onChange, id }: { value: HifzAt; onChange: (v: HifzAt) => void; id: string }) {
  return (
    <label class="hifz-remind-time" for={id}>
      <span>وقت التذكير</span>
      <select id={id} class="input" value={encode(value)} onChange={(e) => onChange(decode(e.currentTarget.value))}>
        <optgroup label={`بعد الأذان بـ${arNum(HIFZ_AFTER_MIN)} دقيقة`}>
          {HIFZ_AFTER.map((k) => (
            <option key={k} value={k}>
              بعد {PRAYER_NAMES[k]}
            </option>
          ))}
        </optgroup>
        <optgroup label="في ساعة محددة">
          {HOURS.map((h) => (
            <option key={h} value={String(h * 60)}>
              {clock(h * 60)}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}

/** Settings: a switch, then the time. */
export function HifzReminderSetting() {
  const c = notifyChoices.value;
  if (!hifzPlan.value) {
    // Nothing to remind of yet: no switch that could not stay on.
    return (
      <div class="setting-row hifz-remind-none">
        <span class="setting-text">
          <span class="setting-label">تذكير الحفظ</span>
          <span class="setting-hint">
            ابدأ <a href="/werd">خطة الحفظ</a> من صفحة الورد أولًا، ثم يصلك كل يوم تذكير بحصتك.
          </span>
        </span>
      </div>
    );
  }
  const on = c.hifz != null;
  return (
    <div class="set-block">
      <Switch
        label="تذكير الحفظ"
        hint="كل يوم بحصتك من خطة الحفظ، ولا يصلك في يوم سجّلت فيه حفظها قبل موعده."
        checked={on}
        onChange={(v) => setChoice('hifz', v ? (c.hifz ?? DEFAULT_HIFZ_AT) : null)}
      />
      {on && <TimeSelect id="notify-hifz-at" value={c.hifz!} onChange={(v) => setChoice('hifz', v)} />}
    </div>
  );
}

/** The plan card: turn the reminder on in one tap (push included), or see and change it. */
export function HifzReminderRow() {
  const support = pushSupport();
  const pick = useSignal<HifzAt>(notifyChoices.value.hifz ?? DEFAULT_HIFZ_AT);
  const note = useSignal('');
  if (support === 'unsupported') return null;
  if (support === 'ios-install') {
    return (
      <p class="hifz-remind hint">
        <Icon name="bell" size={16} /> ليصلك تذكير يومي بالحفظ على آيفون، أضف تراتيل إلى الشاشة الرئيسية من زر المشاركة في
        سفاري، ثم افتحه من أيقونته.
      </p>
    );
  }

  const c = notifyChoices.value;
  const busy = pushBusy.value;
  const denied = Notification.permission === 'denied';

  if (c.on && c.hifz != null) {
    return (
      <div class="hifz-remind on">
        <p class="hifz-remind-text">
          <Icon name="bell" size={16} /> يصلك تذكير بحصتك كل يوم {hifzAtLabel(c.hifz)}.
        </p>
        <div class="hifz-remind-controls">
          <TimeSelect id="hifz-remind-at" value={c.hifz} onChange={(v) => setChoice('hifz', v)} />
          <button class="btn btn-sm btn-ghost" onClick={() => setChoice('hifz', null)}>
            إيقاف التذكير
          </button>
        </div>
        {note.value && (
          <p class="hint" role="status">
            {note.value}
          </p>
        )}
      </div>
    );
  }

  const turnOn = async () => {
    note.value = '';
    if (c.on) {
      setChoice('hifz', pick.value);
      return;
    }
    // Push was off: bring the memorisation reminder only, not every other kind.
    const before = notifyChoices.value;
    notifyChoices.value = { ...before, prayers: [], salawat: 0, hadith: false, friday: false, occasions: false, hifz: pick.value };
    const ok = await enablePush();
    if (!ok) {
      notifyChoices.value = before;
      return;
    }
    note.value = 'فُعّل تذكير الحفظ وحده، وتختار بقية الإشعارات من الإعدادات.';
  };

  return (
    <div class="hifz-remind">
      <p class="hifz-remind-text">
        <Icon name="bell" size={16} /> تذكير يومي بحصتك، حتى والتطبيق مغلق.
      </p>
      <div class="hifz-remind-controls">
        <TimeSelect id="hifz-remind-at" value={pick.value} onChange={(v) => (pick.value = v)} />
        <button class="btn btn-sm" onClick={() => void turnOn()} disabled={busy || denied}>
          <Icon name="bell" size={16} /> {busy ? 'جارٍ التفعيل…' : 'ذكّرني كل يوم'}
        </button>
      </div>
      {(pushError.value || denied) && (
        <p class="hifz-remind-error" role="alert">
          {pushError.value || DENIED_TEXT}
        </p>
      )}
    </div>
  );
}
