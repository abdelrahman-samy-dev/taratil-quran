/**
 * «الإشعارات» in Settings: switch push on/off and choose what arrives.
 */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { arNum } from '../../lib/arabic';
import { timeOfDay } from '../../lib/format';
import { prefs } from '../../state/prefs';
import { Icon } from '../../ui/Icon';
import { Switch } from '../../ui/kit';
import { ChoiceGroup } from '../settings/controls';
import { PRAYER_NAMES, SALAH_KEYS, type SalahKey } from '../prayer/calc';
import { isDefaultLocation, prayerLocation, prayerSettings } from '../prayer/prayer-state';
import { setReminders } from '../prayer/reminders';
import { HifzReminderSetting } from './HifzReminder';
import { DENIED_TEXT, disablePush, enablePush, pushBusy, pushError, pushSupport, sendTest, startPushSync } from './push';
import { AT, type SalawatEvery, SALAWAT_TEXT, nextEvent } from './schedule';
import { buildPrefs, notifyChoices, setChoice } from './state';

/** «١٠:١٥ ص» for a time of day given in minutes. */
function at(minutes: number): string {
  return timeOfDay(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60), undefined, prefs.value.hour12);
}

const SALAWAT_OPTIONS: { value: SalawatEvery; label: string }[] = [
  { value: 0, label: 'لا' },
  { value: 1, label: 'كل ساعة' },
  { value: 2, label: 'كل ساعتين' },
  { value: 3, label: `كل ${arNum(3)} ساعات` },
  { value: 6, label: `كل ${arNum(6)} ساعات` },
];

/** Multi-select chips on native checkboxes (same look as ChoiceGroup). */
function PrayerChips() {
  const chosen = notifyChoices.value.prayers;
  const toggle = (k: SalahKey) =>
    setChoice('prayers', chosen.includes(k) ? chosen.filter((x) => x !== k) : SALAH_KEYS.filter((x) => x === k || chosen.includes(x)));
  return (
    <fieldset class="choice choice-chips">
      <legend class="choice-legend">مواقيت الصلاة</legend>
      <div class="choice-row">
        {SALAH_KEYS.map((k) => {
          const on = chosen.includes(k);
          return (
            <label key={k} class={`choice-item${on ? ' on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => toggle(k)} />
              <span class="choice-label">{PRAYER_NAMES[k]}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** While the app is open only: for browsers without push. */
function InAppReminder() {
  return (
    <Switch
      label="تنبيه عند دخول وقت الصلاة"
      hint="يعمل أثناء فتح التطبيق فقط."
      checked={prayerSettings.value.notify}
      onChange={(v) => void setReminders(v)}
    />
  );
}

export function NotifySection() {
  const support = pushSupport();
  const c = notifyChoices.value;
  const busy = pushBusy.value;
  const testLine = useSignal('');
  const testing = useSignal(false);

  useEffect(() => startPushSync(), []);

  if (support === 'ios-install') {
    return (
      <>
        <p class="notify-callout">
          <Icon name="info" size={18} />
          <span>
            على آيفون وآيباد تصل الإشعارات إلى تراتيل المضاف إلى الشاشة الرئيسية فقط: اضغط زر المشاركة في سفاري، ثم «إضافة إلى الشاشة
            الرئيسية»، وافتح التطبيق من أيقونته ثم فعّل الإشعارات من هنا.
          </span>
        </p>
        <InAppReminder />
      </>
    );
  }
  if (support === 'unsupported') {
    return (
      <>
        <p class="notify-callout">
          <Icon name="info" size={18} />
          <span>هذا المتصفح لا يدعم الإشعارات والتطبيق مغلق. يمكنك تفعيل تنبيه الصلاة أثناء فتح التطبيق.</span>
        </p>
        <InAppReminder />
      </>
    );
  }

  const denied = Notification.permission === 'denied';
  const next = c.on ? nextEvent(buildPrefs(), Date.now()) : null;
  const loc = prayerLocation.value;

  const test = async () => {
    testing.value = true;
    testLine.value = 'جارٍ الإرسال…';
    testLine.value = await sendTest();
    testing.value = false;
  };

  return (
    <>
      <div class={`notify-head${c.on ? ' on' : ''}`}>
        <span class="notify-bell" aria-hidden="true">
          <Icon name="bell" size={22} />
        </span>
        <span class="setting-text">
          <span class="setting-label">{c.on ? 'الإشعارات مفعّلة' : 'إشعارات تراتيل'}</span>
          <span class="setting-hint">
            {c.on ? 'تصل إلى هذا الجهاز حتى والتطبيق مغلق.' : 'مواقيت الصلاة، والصلاة على النبي ﷺ، وحديث اليوم، وتذكير الحفظ، حتى والتطبيق مغلق.'}
          </span>
        </span>
        {c.on ? (
          <button class="btn btn-ghost" onClick={() => void disablePush()} disabled={busy}>
            إيقاف
          </button>
        ) : (
          <button class="btn" onClick={() => void enablePush()} disabled={busy || denied}>
            <Icon name="bell" size={18} /> {busy ? 'جارٍ التفعيل…' : 'تفعيل الإشعارات'}
          </button>
        )}
      </div>

      {(pushError.value || (denied && !c.on)) && (
        <p class="notify-error" role="alert">
          {pushError.value || DENIED_TEXT}
        </p>
      )}

      {next && (
        <p class="notify-next">
          <Icon name="clock" size={16} /> أقرب تنبيه: <b>{next.title}</b> · {timeOfDay(new Date(next.at), undefined, prefs.value.hour12)}
        </p>
      )}

      <div class="set-block">
        <PrayerChips />
        <p class="setting-hint notify-hint">
          {c.prayers.length ? `عند دخول الوقت حسب مواقيت ${loc.name}.` : 'لن تصلك تنبيهات المواقيت.'}
          {isDefaultLocation.value && (
            <>
              {' '}
              <a href="/prayer">اختر مدينتك</a> لتصح الأوقات.
            </>
          )}
        </p>
      </div>

      <div class="set-block">
        <ChoiceGroup<SalawatEvery>
          name="notify-salawat"
          legend="الصلاة على النبي ﷺ"
          value={c.salawat}
          onChange={(v) => setChoice('salawat', v)}
          options={SALAWAT_OPTIONS}
        />
        <p class="setting-hint notify-hint">
          «{SALAWAT_TEXT}» من {at(AT.salawatFrom)} إلى {at(AT.salawatTo)}.
        </p>
      </div>

      <Switch
        label="حديث اليوم"
        hint={`كل يوم ${at(AT.hadith)}، من الأربعين النووية والأحاديث القدسية.`}
        checked={c.hadith}
        onChange={(v) => setChoice('hadith', v)}
      />
      <Switch
        label="يوم الجمعة"
        hint={`صباح الجمعة ${at(AT.friday)}: سورة الكهف والصلاة على النبي ﷺ.`}
        checked={c.friday}
        onChange={(v) => setChoice('friday', v)}
      />
      <Switch
        label="المناسبات"
        hint="رمضان والعيدان ويوم عرفة وأول كل شهر هجري."
        checked={c.occasions}
        onChange={(v) => setChoice('occasions', v)}
      />
      <HifzReminderSetting />
      {/* Turned on before push existed: let the user switch it off here. */}
      {!c.on && prayerSettings.value.notify && <InAppReminder />}

      {c.on && (
        <div class="set-actions">
          <button class="btn btn-outline" onClick={() => void test()} disabled={testing.value}>
            <Icon name="bell" size={18} /> إرسال إشعار تجريبي
          </button>
        </div>
      )}
      {testLine.value && (
        <p class="set-update ok" role="status" aria-live="polite">
          {testLine.value}
        </p>
      )}
    </>
  );
}
