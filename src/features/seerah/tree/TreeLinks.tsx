import { Icon } from '../../../ui/Icon';
import { TREE_TABS } from './tabs';
import './tree-links.css';

const BLURB: Record<string, string> = {
  prophets: 'من آدم عليه السلام، بمصادر كل صلة',
  nasab: 'آباؤه إلى عدنان، وأهل بيته',
};

/** The way into «شجرات النسب» from the seerah's book page. */
export function TreeLinks() {
  return (
    <section class="sr-part" aria-labelledby="sr-trees-h">
      <h2 id="sr-trees-h" class="sr-part-title">
        شجرات النسب
      </h2>
      <ul class="sr-chapters">
        {TREE_TABS.map((t) => (
          <li key={t.id}>
            <a class="tr-entry" href={t.path}>
              <span class="tr-entry-i" aria-hidden="true">
                <Icon name="layers" size={16} />
              </span>
              <span class="tr-entry-t">
                {t.label}
                <small>{BLURB[t.id]}</small>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
