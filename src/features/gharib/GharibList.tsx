import { BOOK_SHORT, CC_BY_NC_SA, entryWords, type GharibEntry, QUTAYBA_SOURCE } from '../../quran/gharib';
import './gharib.css';

/** A meaning's text, its quotations of the Quran (﴿…﴾) in the mushaf's script. */
export function Meaning({ text }: { text: string }) {
  return (
    <>
      {text.split(/(﴿[^﴾]*﴾)/).map((t, i) =>
        i % 2 ? (
          <span key={i} class="gh-quote">
            {t}
          </span>
        ) : (
          t
        ),
      )}
    </>
  );
}

interface Props {
  /** The ayah's text (Hafs), to show the words each meaning is on. */
  verse: string;
  entries: GharibEntry[];
}

/**
 * Words of an ayah and their meanings. A word two books explain is shown once, with
 * each book's meaning under it.
 */
export function GharibList({ verse, entries }: Props) {
  const groups: GharibEntry[][] = [];
  for (const e of entries) {
    const g = groups.find((x) => x[0][1] === e[1] && x[0][2] === e[2]);
    if (g) g.push(e);
    else groups.push([e]);
  }
  return (
    <dl class="gh-list">
      {groups.map((g) => (
        <div key={`${g[0][1]}-${g[0][2]}`} class="gh-item">
          <dt class="gh-word quran-text">{entryWords(verse, g[0][1], g[0][2])}</dt>
          {g.map((e) => (
            <dd key={e[3]} class="gh-meaning">
              <Meaning text={e[4]} /> <span class="gh-book">{BOOK_SHORT[e[3]]}</span>
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

/** Where the meanings come from (the books, and the text they are taken in). */
export function GharibCredit() {
  return (
    <p class="gh-credit">
      من «التبيان في تفسير غريب القرآن» لابن الهائم و«نزهة القلوب» للسجستاني بنص{' '}
      <a href="https://quranpedia.net" target="_blank" rel="noopener noreferrer">
        الموسوعة القرآنية
      </a>
      ، و«تفسير غريب القرآن» لابن قتيبة بتحقيق أحمد صقر بنص{' '}
      <a href={QUTAYBA_SOURCE} target="_blank" rel="noopener noreferrer">
        OpenITI
      </a>{' '}
      برخصة{' '}
      <a href={CC_BY_NC_SA} target="_blank" rel="noopener noreferrer">
        <bdi>CC BY-NC-SA 4.0</bdi>
      </a>
      .
    </p>
  );
}
