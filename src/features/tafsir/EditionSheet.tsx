import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { EDITIONS } from './editions';

interface Props {
  open: boolean;
  current: string;
  onClose: () => void;
  onPick: (id: string) => void;
}

export function EditionSheet({ open, current, onClose, onPick }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="اختر كتاب التفسير">
      <h3 class="tf-editions-title" id="tf-g-tafsir">كتب التفسير</h3>
      <ul class="tf-editions" role="radiogroup" aria-labelledby="tf-g-tafsir">
        {EDITIONS.filter((e) => !e.translation).map((e) => {
          const on = e.id === current;
          return (
            <li key={e.id}>
              <button
                class={`tf-edition-opt${on ? ' on' : ''}`}
                role="radio"
                aria-checked={on}
                onClick={() => onPick(e.id)}
                autofocus={on}
              >
                <span class="tf-edition-text">
                  <span class="tf-edition-name">
                    {e.name}
                    {e.translation && (
                      <span class="tf-edition-native" lang={e.lang} dir="auto">
                        {e.short}
                      </span>
                    )}
                  </span>
                  <span class="tf-edition-desc">{e.desc}</span>
                </span>
                {on && <Icon name="check" size={20} />}
              </button>
            </li>
          );
        })}
      </ul>
      <h3 class="tf-editions-title" id="tf-g-tr">ترجمة معاني القرآن</h3>
      <ul class="tf-editions" role="radiogroup" aria-labelledby="tf-g-tr">
        {EDITIONS.filter((e) => e.translation).map((e) => {
          const on = e.id === current;
          return (
            <li key={e.id}>
              <button
                class={`tf-edition-opt${on ? ' on' : ''}`}
                role="radio"
                aria-checked={on}
                onClick={() => onPick(e.id)}
                autofocus={on}
              >
                <span class="tf-edition-text">
                  <span class="tf-edition-name">{e.name}</span>
                  <span class="tf-edition-desc">{e.desc}</span>
                </span>
                {on && <Icon name="check" size={20} />}
              </button>
            </li>
          );
        })}
      </ul>
      <p class="hint tf-editions-note">يُحمَّل الكتاب من الإنترنت أول مرة، ثم يبقى متاحًا دون اتصال.</p>
    </Sheet>
  );
}
