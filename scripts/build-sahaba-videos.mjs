#!/usr/bin/env node
/**
 * Builds src/data/sahaba-videos.json — the videos of the «سير الصحابة» section: lesson
 * series about the Companions, embedded from YouTube, each episode linked to the entry
 * (numbered as in scripts/build-sahaba.mjs) it is about.
 *
 *   node scripts/build-sahaba-videos.mjs
 *
 * Every series is on its presenter's or broadcaster's own channel; the lists below were
 * chosen by hand (2026-12-14). The script checks every video with YouTube's oEmbed
 * endpoint (it exists, allows embedding, and is still on the expected channel), drops and
 * reports any that fail, and takes the titles from it. Durations are the playlists'.
 *
 * Rules (the owner's): trusted presenters, lessons only, no music, nothing political, no
 * fatwas, never مصطفى حسني. Left out on purpose: episodes on the fitna between the
 * Companions (معاوية، مقتل الحسين) and sectarian series.
 * For the owner to spot-check (intros that could not be confirmed free of music):
 * «الأسطورة» (an animated title of about 20 seconds) and the two Quran Radio series (the
 * programme's opening and closing jingle).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAMES } from './build-sahaba.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'sahaba-videos.json');

const ALAA = { teacher: 'الشيخ علاء حامد', channel: 'القناة الرسمية للشيخ علاء حامد', author: 'Alaa Hamed - علاء حامد' };
const RADIO = { channel: 'إذاعة القرآن الكريم بالمملكة العربية السعودية', author: 'إذاعة القرآن الكريم' };

/** The topic of an episode that is not about one entry, from its title (by series). */
const pieces = (t) => t.split(/\s[|_]\s?|\s?[|_]\s/).map((x) => x.trim()).filter(Boolean);
const named = (t) => (pieces(t).find((x) => /رض[يى] الله عن/.test(x)) ?? pieces(t)[0]).replace(/\s*رض[يى] الله عن(?:ه|ها|هما|هم)\s*$/, '');

/**
 * [video id, entry (or entries, or null), duration]. Series in the order shown.
 * music: 'spot-check' where an intro could not be confirmed free of music.
 */
const SERIES = [
  {
    key: 'alaa-qisas',
    title: 'قصص الصحابة',
    ...ALAA,
    playlist: 'PL1i_D1Vw3d5ON4r03awUn6gPbgpCgb9xl',
    note: 'دروس مطوّلة مصوّرة، في كل حلقة سيرة صحابي وما يُستفاد منها.',
    topic: named,
    episodes: [
      ['sdIeEh0q5Jw', null, '1:11:03'],
      ['lyjIP-KtLbU', 51, '1:22:25'],
      ['xnksSTslqGw', 107, '58:08'],
      ['qsxDVOmJpWk', 14, '1:14:30'],
      ['ohVu1PaDwdM', 119, '1:14:56'],
      ['IL0CsVLYUWM', null, '1:17:29'],
      ['qhoN4I_flYw', 65, '1:13:58'],
      ['_jXTbYavBvc', 76, '1:16:46'],
      ['_r0--GEO-ZY', 40, '1:24:42'],
      ['IbBR3jGnxFY', 64, '1:24:55'],
      ['FM9CmJhoFII', 43, '1:02:10'],
      ['Lesujm_xNDw', null, '1:25:44'],
      ['1ZvoK0vPW6Q', 41, '59:55'],
      ['rTP-F2IGA_I', 74, '1:10:39'],
      ['c4ZYifJxmYI', 60, '1:09:28'],
    ],
  },
  {
    key: 'alaa-ummahat',
    title: 'أمهات المؤمنين',
    ...ALAA,
    playlist: 'PL1i_D1Vw3d5ND66UyzMRvBoHF7VuhzAPB',
    note: 'دروس في سير زوجات النبي ﷺ، واحدةً بعد أخرى.',
    topic: (t) => named(t).replace(/^أم المؤمنين\s+/, ''),
    episodes: [
      ['qP5YiVPmyVY', 125, '1:26:59'],
      ['MGZIn5eM8Ac', null, '1:10:39'],
      ['N8Cl40ZmSkg', 127, '1:25:23'],
      ['8rv_AxFamRM', 127, '1:11:49'],
      ['QQcHkQoMqnw', 127, '1:24:07'],
      ['vFgh9XTSxAM', 127, '1:15:52'],
      ['_Ta6WSJMr74', 128, '1:17:00'],
      ['SMIi3cs_Ows', 129, '1:14:21'],
      ['IvIPZ7sxJHY', [131], '1:32:01'],
      ['4a48stW47wQ', [130,132], '1:23:17'],
      ['3NBIQRX5tnU', 133, '1:11:31'],
      ['8tSUs3UYBP4', null, '1:15:54'],
    ],
  },
  {
    key: 'shouman-ustura',
    title: 'الأسطورة',
    teacher: 'د. حازم شومان',
    channel: 'القناة الرسمية للدكتور حازم شومان',
    author: 'د . حازم شومان - Dr . Hazem Shouman',
    playlist: 'PLVPp4tYPys9OPjfVMDPz6xCLSEdClH2TE',
    note: 'دروس مسجدية ألقيت سنة ١٤٣٧هـ، في كل حلقة سيرة صحابي.',
    music: 'spot-check',
    topic: named,
    episodes: [
      ['vwRpDEy9eqY', 81, '33:00'],
      ['ETcnVnCF-VQ', 59, '38:24'],
      ['HUts5-vEtcc', 2, '29:20'],
      ['bPNK3Somaps', 17, '38:50'],
      ['UlRShj28fnA', 32, '40:44'],
      ['8Tf7CPtINVQ', null, '42:03'],
    ],
  },
  {
    key: 'radio-suwar',
    title: 'صور من حياة الصحابة',
    teacher: 'د. عبد الرحمن رأفت الباشا',
    ...RADIO,
    playlist: 'PLa13pg2_v0pHC2RbAs46fRsVcBpOi-14Z',
    note: 'برنامج إذاعي من أرشيف إذاعة القرآن الكريم، في كل حلقة قصيرة سيرة صحابي.',
    music: 'spot-check',
    topic: (t) =>
      t
        .replace(/^برنامج صور من حياة الصحابة\s*/, '')
        .replace(/\s*حلقة\s*\d+\s*$/, '')
        .replace(/(\D)(\d)$/, '$1 $2')
        .trim(),
    episodes: [
      ['zPD5M0QTBBc', 12, '11:46'],
      ['ElHCgiDcAXM', 81, '11:18'],
      ['QfmbHjTIlsI', 24, '10:29'],
      ['YA41dAko4yM', 126, '11:03'],
      ['AQjRz4Ai3gg', 63, '11:30'],
      ['KsNnieEVo1s', 17, '11:25'],
      ['rBuQkl1a3BE', 62, '11:29'],
      ['xpn_pKBnQ30', null, '12:14'],
      ['cd1ragbBvLk', null, '12:09'],
      ['oy0ZluSalNg', 32, '11:48'],
      ['_BaDR7Xj2ng', 9, '13:40'],
      ['sO4M21-Lf1o', 64, '11:37'],
      ['zCIlw9zzivs', 46, '10:45'],
      ['u49fgLPMrjU', 57, '12:56'],
      ['0Q_T1PjkUVM', null, '12:58'],
      ['Q7-IHxNtc7k', null, '12:15'],
      ['Ozkny68zHUo', 111, '15:41'],
      ['RDTgUutlFQA', null, '13:15'],
      ['xGgnpmRfEU0', 11, '12:24'],
      ['YYKMW36LP8s', 19, '12:41'],
      ['kXFRfa_mGZE', 59, '13:05'],
      ['oQFofu6w4l8', 51, '11:37'],
      ['Op1tfpNDzu8', null, '11:59'],
      ['Tat9yZb45lw', 4, '15:56'],
      ['QqkWNP6woYo', 8, '12:19'],
      ['IFPxtESCsV4', 56, '15:32'],
      ['QCEOTQbWymw', 58, '14:57'],
      ['bcg4Dw4nQlw', 7, '13:41'],
      ['bVQAkPJo52Q', 65, '14:16'],
      ['X3mb_Ore_QY', null, '12:28'],
      ['qZgGe4xHwe8', 129, '10:08'],
      ['mr4KOUt1PGQ', 95, '11:58'],
      ['9bRs2WUAIGI', 74, '11:28'],
      ['ATSn73FqoWU', null, '10:31'],
      ['t2Zxb8vkdMo', 70, '11:37'],
      ['zHgo3ZMIcIE', null, '9:51'],
      ['5SBgyB8JAHQ', 15, '12:00'],
      ['GIMr3ikQesc', 30, '11:31'],
      ['m10TGBNGcMo', 77, '11:30'],
      ['XfjKCiT1l2A', 40, '12:34'],
      ['863sdtzDIT8', 83, '12:39'],
      ['DwNDG8aa5g0', 55, '12:07'],
      ['0YOBuZ4ujYw', null, '9:42'],
      ['TjyAqeSlkDo', 47, '10:40'],
      ['6o9-X6fWRHc', 44, '11:00'],
      ['ty0CztBjd4U', 6, '11:17'],
      ['5MEnegVsuVA', null, '11:44'],
      ['aEp5fyn28j0', 10, '7:19'],
      ['iMpQ91mkE2g', 58, '11:35'],
      ['56T6sDRHBVg', 115, '9:08'],
      ['Vmy4GlkSFsc', null, '9:36'],
      ['xfz5QrZKeKU', null, '9:23'],
      ['FytFYh_XqQc', 112, '11:19'],
      ['P1BbAC9GZ68', null, '10:15'],
      ['NjMQf_guwwY', null, '10:55'],
      ['2dA1aBHbCgY', null, '9:20'],
      ['eRFS6jG_sno', 43, '11:34'],
      ['ts_NpN1CbCA', null, '10:55'],
      ['i6HvvKA7AL8', 33, '10:14'],
      ['Qh2QcHu2K94', 139, '10:35'],
      ['v0LhSjv4iNw', 27, '11:13'],
      ['gHmgNJV2zLk', null, '11:14'],
      ['hmCCickc4S8', 97, '10:48'],
      ['FDbSHkustNo', null, '11:07'],
      ['jBgaOO0xe30', 20, '11:46'],
      ['sx2wg90X8VQ', 76, '11:32'],
      ['yyR1orhIVZM', 99, '9:55'],
      ['4gaitQjkaUc', 116, '9:27'],
      ['Ldpi1KMFRGc', 52, '10:26'],
      ['up5o4E0dFCQ', 13, '11:45'],
      ['CJpjh4myrQA', null, '11:08'],
      ['uhf50cfSS0k', 22, '10:05'],
      ['6IM1HpptgRU', 119, '9:47'],
      ['fWQj4Hww838', 16, '10:34'],
      ['O9jmVHPHY3U', 101, '8:49'],
      ['-jORbKl5aZM', 130, '10:15'],
      ['CcUkOKPZnWw', null, '10:12'],
      ['47xSbGiz--A', 14, '8:51'],
      ['zPIsu0hYHEc', 108, '7:48'],
      ['Jd-SW4jJlRA', 96, '9:59'],
      ['qeF2EvN9-BU', null, '9:55'],
      ['efoOLqoRsIE', 98, '9:43'],
      ['hgjsvLdv0C4', 98, '10:14'],
      ['1rYHV-0jVNo', 98, '9:16'],
      ['ES8iuantXUQ', 73, '9:33'],
      ['3vDWbLSIzzw', 104, '10:52'],
      ['FYlXZ-6J-ks', null, '10:09'],
      ['e9IGnZ9_P8g', 147, '10:01'],
      ['uCr2ui2gckc', null, '13:38'],
      ['aW8Kze85c1M', null, '9:05'],
      ['Z72l83XklaE', null, '9:17'],
      ['RE6krfVP__o', 92, '10:05'],
      ['NySmHbgGB6c', null, '11:05'],
      ['Lh5RafeG_8Q', 107, '10:00'],
      ['4GrnhuYWyHs', null, '9:33'],
      ['ZhrjE3SFM4M', null, '9:59'],
      ['dr9ldNxuYWI', null, '9:43'],
      ['Htc6YdRVMDE', null, '10:34'],
      ['jCyJMNCe7BY', null, '10:28'],
      ['jJwP3K8gb3c', 38, '10:43'],
      ['j2SYMcDkmvY', null, '11:02'],
      ['i43jryTo5X0', 79, '8:28'],
      ['7COvayRFnSA', 122, '9:35'],
      ['q9zSz49GlBY', null, '10:57'],
      ['tPbA4snmVMM', null, '12:03'],
      ['qknjBS9VKtA', null, '12:08'],
    ],
  },
  {
    key: 'radio-weekly',
    title: 'محاضرة الأسبوع',
    teacher: 'عدد من المشايخ',
    ...RADIO,
    playlist: null,
    note: 'محاضرات مختارة من برنامج «محاضرة الأسبوع» في إذاعة القرآن الكريم، كل محاضرة في سيرة صحابي.',
    music: 'spot-check',
    topic: (t) => t.match(/\(([^)]+)\)/)?.[1].replace(/^(دروس من )?سيرة\s*/, '').replace(/\s*رض[يى] الله عنه$/, '') ?? t,
    /** The lecturer, named in each title. */
    by: (t) => t.match(/للشيخ\s+(.+)$/)?.[1].replace(/^د\s/, 'د. ').replace(/^/, 'الشيخ '),
    episodes: [
      ['g7cBYhAiOS8', 2, '56:26'],
      ['pLYedxCEssY', 5, '57:43'],
      ['GkpYK8vjMQs', 19, '47:06'],
      ['eP7vVtjcdxw', 3, '1:01:29'],
      ['xA--4eiKIkE', 4, '52:31'],
    ],
  },
];

/** Obvious misspellings in the broadcaster's titles, for the label only. */
const LABEL_FIX = { 'عمر بن العاص': 'عمرو بن العاص', 'عباد بن الصامت': 'عبادة بن الصامت' };

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicDigits = (s) => s.replace(/\d/g, (d) => AR_DIGITS[d]);
const tidy = (t) =>
  t
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{200B}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

async function oembed(id) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, {
    headers: { 'User-Agent': UA },
  });
  return res.ok ? res.json() : null;
}

async function checkAll(ids, conc = 6) {
  const out = new Map();
  let i = 0;
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (i < ids.length) {
        const id = ids[i++];
        out.set(id, await oembed(id));
      }
    }),
  );
  return out;
}

const series = [];
for (const s of SERIES) {
  const info = await checkAll(s.episodes.map((e) => e[0]));
  const dropped = [];
  const kept = s.episodes.filter(([id]) => {
    const o = info.get(id);
    const ok = o && o.author_name === s.author;
    if (!ok) dropped.push(`${id} (${o ? `channel «${o.author_name}»` : 'not embeddable'})`);
    return ok;
  });
  if (!kept.length) throw new Error(`${s.key}: no playable videos`);
  // An entry with several episodes in one series: «(١)», «(٢)» …
  const per = new Map();
  for (const [, e] of kept) if (typeof e === 'number') per.set(e, (per.get(e) ?? 0) + 1);
  const seen = new Map();
  const episodes = kept.map(([id, e, duration]) => {
    const title = tidy(info.get(id).title);
    const entries = e === null ? [] : Array.isArray(e) ? e : [e];
    let label;
    if (typeof e === 'number') {
      seen.set(e, (seen.get(e) ?? 0) + 1);
      label = per.get(e) > 1 ? `${NAMES[e]} (${arabicDigits(String(seen.get(e)))})` : NAMES[e];
    } else {
      const t = tidy(s.topic(title));
      label = arabicDigits(LABEL_FIX[t] ?? t);
    }
    const by = s.by?.(title);
    return by ? [id, label, title, duration, entries, by] : [id, label, title, duration, entries];
  });
  const { topic: _t, by: _b, author: _a, music: _m, episodes: _e, ...meta } = s;
  series.push({ ...meta, episodes });
  const linked = episodes.filter((e) => e[4].length).length;
  console.log(`✓ ${s.key}: ${episodes.length} videos (${linked} linked to an entry)${dropped.length ? ` — dropped: ${dropped.join(', ')}` : ''}`);
}

writeFileSync(OUT, `${JSON.stringify({ series }, null, 1)}\n`);
console.log(`→ ${OUT}`);
