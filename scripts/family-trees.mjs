/**
 * The two family trees of «السيرة وقصص الأنبياء», as written by hand from the sources.
 * scripts/build-family-trees.mjs checks every quotation against the source files and
 * writes src/features/seerah/tree/trees.json with the volume, page and heading of each.
 *
 * Rules:
 *   - A name is written as the source writes it (al-Bidaya's spelling in «شجرة الأنبياء»,
 *     al-Bukhari's and Ibn Kathir's «الفصول» in «نسب النبي ﷺ»).
 *   - Every link names the words of a source, quoted as they stand. «…» in a quotation
 *     leaves out words of the same passage; nothing else is changed.
 *   - `via`: the generations between a parent and a child that the sources list alike,
 *     from the parent down. `gap`: the sources give no list, or lists that differ.
 *   - `disputed`: the sources disagree; the text sums up the views, the quotations give them.
 *   - A link that cannot be sourced is left out (see UNPLACED).
 *
 * Person: { id, name, aka?, hon?, prophet?, kind?, role?, parent?, link?, note?, story?,
 *           collapsed?, nasab? }
 *   kind: 'group' (a label over a set of people, e.g. «أعمامه») | 'spouse'
 *   link: { cites: [key…], via?, gap?, disputed?, text? }
 *   note: { text, cites: [key…], disputed? } (about the person, not the link)
 *   story: { b: 'qisas' | 'fusul', n? } — the person's story in the app
 */

/** The sources, pinned to the commit that was read. bidaya and fusul: the files build-seerah.mjs reads. */
export const SOURCES = {
  bidaya: {
    title: 'البداية والنهاية',
    author: 'ابن كثير (ت ٧٧٤هـ)',
    edition: 'تحقيق عبد الله بن عبد المحسن التركي، دار هجر، الطبعة الأولى 1418هـ',
    app: 'qisas',
  },
  fusul: {
    title: 'الفصول في سيرة الرسول ﷺ',
    author: 'ابن كثير (ت ٧٧٤هـ)',
    edition: 'تحقيق محمد العيد الخطراوي ومحيي الدين مستو، مؤسسة علوم القرآن، الطبعة الثالثة 1403هـ',
    app: 'fusul',
  },
  hisham: {
    title: 'السيرة النبوية',
    author: 'ابن هشام (ت ٢١٣هـ)',
    edition: 'تحقيق مصطفى السقا وإبراهيم الأبياري وعبد الحفيظ الشلبي، مصطفى البابي الحلبي، الطبعة الثانية 1375هـ',
    url: 'https://raw.githubusercontent.com/OpenITI/0225AH/07def6018dda1882bb0029a256d624d5eff97be3/data/0213IbnHisham/0213IbnHisham.SiraNabawiyya/0213IbnHisham.SiraNabawiyya.Shamela0023833-ara1.completed',
  },
  bukhari: {
    title: 'صحيح البخاري',
    author: 'البخاري (ت ٢٥٦هـ)',
    edition: 'تحقيق محمد زهير الناصر، دار طوق النجاة، الطبعة الأولى 1422هـ',
    url: 'https://raw.githubusercontent.com/OpenITI/0275AH/bcd338b0a4d98cfda90ff189320ddc4142e0f992/data/0256Bukhari/0256Bukhari.Sahih/0256Bukhari.Sahih.Shamela0001681-ara1',
  },
  tabari: {
    title: 'تاريخ الرسل والملوك',
    author: 'الطبري (ت ٣١٠هـ)',
    edition: 'دار التراث، بيروت، الطبعة الثانية 1387هـ',
    url: 'https://raw.githubusercontent.com/OpenITI/0325AH/515c48147f3da852f6c2a0a8edc3f703a206a335/data/0310Tabari/0310Tabari.Tarikh/0310Tabari.Tarikh.Shamela0009783BK1-ara1.mARkdown',
  },
};

const b = (q) => ({ s: 'bidaya', q });
const f = (q) => ({ s: 'fusul', q });
const h = (q) => ({ s: 'hisham', q });

/** The quotations, by key. `loc` replaces the computed place where the file has no usable page marks. */
export const CITES = {
  // ── البداية والنهاية: آدم إلى نوح ──
  adamShith: b('قال: محمد بن إسحاق: ولما حضرت آدم الوفاة عهد إلى ابنه شيث'),
  shithAnush: b(
    'فلما مات آدم عليه السلام قام بأعباء الأمر بعده ولده شيث عليه السلام، وكان نبيا بنص الحديث الذي رواه ابن حبان في صحيحه، عن أبي ذر مرفوعا: أنه أنزل عليه خمسون صحيفة، فلما حانت وفاته أوصى إلى ابنه أنوش فقام بالأمر بعده، ثم بعده ولده قينن، ثم من بعده ابنه مهلائيل',
  ),
  yardKhanukh: b('فلما مات قام بالأمر بعده ولده يرد، فلما حضرته الوفاة أوصى إلى ولده خنوخ، وهو إدريس عليه السلام على المشهور'),
  idrisLine: b(
    'فإدريس عليه السلام قد أثنى الله عليه، ووصفه بالنبوة والصديقية، وهو خنوخ هذا، وهو في عمود نسب رسول الله صلى الله عليه وسلم، على ما ذكره غير واحد من علماء النسب',
  ),
  idrisOther: b('وقد زعم بعضهم أن إدريس لم يكن قبل نوح بل في زمان بني إسرائيل. قال البخاري: ويذكر عن ابن مسعود، وابن عباس: أن إلياس هو إدريس'),
  nuh: b('هو نوح بن لامك بن متوشلخ بن خنوخ، وهو إدريس بن يرد بن مهلائيل بن قينن بن أنوش بن شيث بن آدم أبي البشر'),
  nuhSons: b('فكل من على وجه الأرض اليوم من سائر أجناس بني آدم ينتسبون إلى أولاد نوح الثلاثة ; وهم سام، وحام، ويافث'),

  // ── هود وصالح ──
  hud: b(
    'وهو هود بن شالخ بن أرفخشد بن سام بن نوح عليه السلام، ويقال: إن هودا هو عابر بن شالخ بن سام بن نوح، ويقال: هود بن عبد الله بن رباح بن الجارود بن عاد بن عوص بن إرم بن سام بن نوح عليه السلام ذكره ابن جرير',
  ),
  salih: b('فبعث الله فيهم رجلا منهم، وهو عبد الله ورسوله صالح بن عبد بن ماسخ بن عبيد بن حاجر بن ثمود بن عابر بن إرم بن سام بن نوح'),

  // ── إبراهيم ولوط ──
  ibrahim: b(
    'هو إبراهيم بن تارخ " 250 " بن ناحور " 148 " بن ساروغ " 230 " بن راغو " 239 " بن فالغ " 439 " بن عابر " 464 " بن شالخ " 433 " بن أرفخشد " 438 " بن سام " 600 " بن نوح عليه السلام. هذا نص أهل الكتاب في كتابهم، وقد أعلمت على أعمارهم تحت أسمائهم بالهندي',
  ),
  azar: b(
    'هذا يدل على أن اسم أبي إبراهيم آزر. وجمهور أهل النسب منهم ابن عباس على أن اسم أبيه تارح. وأهل الكتاب يقولون: تارخ بالخاء المعجمة. فقيل: إنه لقب بصنم كان يعبده اسمه آزر. وقال ابن جرير: والصواب أن اسمه آزر، ولعل له اسمان علمان أو أحدهما لقب، والآخر علم',
  ),
  terahSons: b('قالوا: ولما كان عمر تارخ خمسا وسبعين سنة ولد له إبراهيم عليه السلام، وناحور، وهاران، وولد لهاران لوط'),
  lut: b('وذلك أن لوطا ابن هاران بن تارح، وهو آزر، كما تقدم ولوط ابن أخي إبراهيم الخليل فإبراهيم وهاران وناحور إخوة كما قدمنا'),
  ibrahimSons: b('أول من ولد له إسماعيل من هاجر القبطية المصرية، ثم ولد له إسحاق من سارة بنت عم الخليل'),
  shuayb: b(
    'وشعيب نبيهم هو ابن ميكيل بن يشجن ذكره ابن إسحاق قال: ويقال له بالسريانية: بثرون. وفي هذا نظر ويقال: شعيب بن يشجن بن لاوي بن يعقوب، ويقال: شعيب بن ثويب بن عبقا بن مدين بن إبراهيم. ويقال: شعيب بن صيفور بن عبقا بن ثابت بن مدين بن إبراهيم. وقيل: غير ذلك في نسبه',
  ),
  shuaybOther: b('قال ابن عساكر: ويقال: جدته ويقال: أمه بنت لوط وكان ممن آمن بإبراهيم وهاجر معه ودخل معه دمشق … وفي هذا كله نظر أيضا، والله أعلم'),

  // ── إسحاق ويعقوب ──
  ishaqSons: b(
    'وذكر أهل الكتاب أن إسحاق لما تزوج رفقا بنت ثبوائيل في حياة أبيه كان عمره أربعين سنة، وأنها كانت عاقرا فدعا الله لها فحملت فولدت غلامين توءمين أولهما سموه عيصو، وهو الذي تسميه العرب العيص. وهو والد الروم، والثاني خرج وهو آخذ بعقب أخيه فسموه يعقوب، وهو إسرائيل الذي ينتسب إليه بنو إسرائيل',
  ),
  karim: b('وقدمنا في حديث أبي هريرة عن رسول الله صلى الله عليه وسلم أن «الكريم ابن الكريم ابن الكريم ابن الكريم يوسف بن يعقوب بن إسحاق بن إبراهيم.»'),
  yaqubSons: b('وكان أولاد يعقوب الذكور اثني عشر رجلا، فمن ليا؛ روبيل، وشمعون، ولاوي، ويهوذا، وأيساخر، وزابلون. ومن راحيل؛ يوسف، وبنيامين'),
  ayyub: b(
    'قال ابن إسحاق كان رجلا من الروم، وهو أيوب بن موص بن رزاح بن العيص بن إسحاق بن إبراهيم الخليل. وقال غيره هو أيوب بن موص بن رغويل بن العيص بن إسحاق بن يعقوب. وقيل غير ذلك في نسبه، وحكى ابن عساكر أن أمه بنت لوط عليه السلام. وقيل: كان أبوه ممن آمن بإبراهيم عليه السلام يوم ألقي في النار فلم تحرقه. والمشهور الأول لأنه من ذرية إبراهيم',
  ),
  ayyubSound: b('فالصحيح أنه من سلالة العيص بن إسحاق'),
  kalbiYunus: b(
    'وروى ابن عساكر من طريق الكلبي أنه قال: أول نبي بعث إدريس … ثم يونس بن متى من بني يعقوب، ثم أيوب بن رزاح بن آموص بن ليفرز بن العيص بن إسحاق بن إبراهيم، وفي بعض هذا الترتيب نظر',
  ),
  yunusFather: b('«ما ينبغي لعبد أن يقول: إني خير من يونس بن متى» ونسبه إلى أبيه'),
  yasa: b(
    'قال محمد بن إسحاق: هو اليسع بن أخطوب. وقال الحافظ أبو القاسم بن عساكر، في حرف الياء من " تاريخه ": اليسع; وهو: الأسباط بن عدي بن شوتلم بن أفراثيم بن يوسف بن يعقوب بن إسحاق بن إبراهيم الخليل. ويقال: هو ابن عم إلياس النبي، عليهما السلام',
  ),

  // ── موسى وهارون وإلياس ──
  musa: b('وهو موسى بن عمران بن قاهث بن عازر بن لاوي بن يعقوب بن إسحاق بن إبراهيم، عليهم السلام'),
  kalbiIlyas: b(
    'وقال محمد بن سعد، كاتب الواقدي: أنبأنا هشام بن محمد بن السائب الكلبي، عن أبيه، قال: أول نبي بعث إدريس … ثم موسى وهارون، ابنا عمران، ثم إلياس بن تسبي بن العازر بن هارون بن عمران بن قاهث بن لاوي بن يعقوب بن إسحاق بن إبراهيم، عليهم السلام. هكذا قال، وفي هذا الترتيب نظر',
  ),
  ilyasIshaq: b('قال محمد بن إسحاق: ولم يذكر لنا مدة لبث حزقيل في بني إسرائيل … فبعث الله إليهم إلياس بن ياسين بن فنحاص بن العيزار بن هارون بن عمران'),
  tabariMusa: {
    s: 'tabari',
    q: 'عن محمد بن إسحاق، قال: ثم إن لاوى بن يعقوب نكح نابتة ابنة ماري بن يشخر، فولدت له عرشون بن لاوى ومرزى بن لاوى ومردى بن لاوى وقاهث ابن لاوى … فولدت له يصهر بن قاهث … فولدت له عمران بن يصهر، وقارون بن يصهر … فولدت له هارون بن عمران وموسى بن عمران',
  },

  // ── داود وسليمان وزكريا ويحيى ومريم وعيسى ──
  dawud: b('هو داود بن إيشا بن عويد بن باعز بن سلمون بن نحشون بن عويناذب بن إرم بن حصرون بن فارص بن يهوذا بن يعقوب بن إسحاق بن إبراهيم الخليل'),
  sulayman: b(
    'قال الحافظ ابن عساكر: هو سليمان بن داود بن إيشا بن عويد بن باعز بن سلمون بن نحشون بن عميناذب بن إرم بن حصرون بن فارص بن يهودا بن يعقوب بن إسحاق بن إبراهيم، أبو الربيع، نبي الله، ابن نبي الله',
  ),
  zakariyya: b(
    'قال الحافظ أبو القاسم ابن عساكر … زكريا بن حنا ويقال: زكريا بن دان، ويقال: زكريا بن أدن بن مسلم بن صدوق … بن خثعم بن سليمان بن داود، أبو يحيى النبي عليه السلام، من بني إسرائيل … وقد قيل غير ذلك في نسبه',
  ),
  yahyaMother: b(
    'وهما ابنا الخالة على قول الجمهور كما هو ظاهر الحديث ; فإن أم يحيى أشياع بنت عمران أخت مريم بنت عمران. وقيل: بل أشياع، وهي امرأة زكريا أم يحيى هي أخت حنة امرأة عمران أم مريم، فيكون يحيى ابن خالة مريم',
  ),
  maryam: b(
    'والمراد بعمران هذا والد مريم عليهما السلام، قال محمد بن إسحاق: وهو عمران بن باشم بن أمون … بن رحبعام بن سليمان بن داود. وقال أبو القاسم ابن عساكر: مريم بنت عمران بن ماتان … بن رخيعم بن سليمان بن داود، عليه السلام. وفيه مخالفة لما ذكره محمد بن إسحاق، ولا خلاف أنها من سلالة داود، عليه السلام',
  ),
  zakariyyaWife: b('وكان زكريا نبي ذلك الزمان زوج أخت مريم أشياع في قول الجمهور، وقيل: زوج خالتها أشياع'),
  isa: b('وأنه خلقه من غير أب، كما خلق آدم من غير أب ولا أم وقال له: كن. فكان، وبين تعالى أصل ميلاد أمه مريم، وكيف كان من أمرها، وكيف حملت بولدها عيسى'),
  dhulkifl: b(
    'فالظاهر من ذكره في القرآن العظيم بالثناء عليه مقرونا مع هؤلاء السادة الأنبياء أنه نبي عليه من ربه الصلاة والسلام. وهذا هو المشهور، وقد زعم آخرون أنه لم يكن نبيا، وإنما كان رجلا صالحا',
  ),
  dhulkiflSon: b('وهذه قصة ذي الكفل الذي زعم قوم أنه ابن أيوب عليه السلام'),

  // ── ابن هشام: النسب من محمد ﷺ إلى آدم ──
  hishamNasab: h(
    'محمد بن عبد الله ابن عبد المطلب، واسم عبد المطلب: شيبة بن هاشم، واسم هاشم: عمرو بن عبد مناف، واسم عبد مناف: المغيرة بن قصي، (واسم قصي: زيد) بن كلاب بن مرة بن كعب بن لؤي بن غالب بن فهر بن مالك بن النضر ابن كنانة بن خزيمة بن مدركة، واسم مدركة: عامر بن إلياس بن مضر بن نزار بن معد بن عدنان',
  ),
  hishamAdam: h(
    'بن إبراهيم- خليل الرحمن- بن تارح ، وهو آزر بن ناحور بن ساروغ بن راعو بن فالخ ابن عيبر بن شالخ بن أرفخشذ بن سام بن نوح بن لمك بن متوشلخ ابن أخنوخ، وهو إدريس النبي- فيما يزعمون، والله أعلم، وكان أول بني آدم أعطى النبوة، وخط بالقلم- ابن يرد بن مهليل بن قينن بن يانش بن شيث بن آدم',
  ),
  hishamAbdalmuttalib: h(
    'قال ابن هشام: فولد عبد المطلب بن هاشم عشرة نفر وست نسوة: العباس وحمزة، وعبد الله، وأبا طالب- واسمه عبد مناف- والزبير، والحارث، وحجلا، والمقوم، وضرارا، وأبا لهب- واسمه عبد العزى- وصفية، وأم حكيم البيضاء، وعاتكة، وأميمة، وأروى، وبرة',
  ),
  hishamGhaydaq: h('وأم حمزة والمقوم وحجل، وكان يلقب بالغيداق لكثرة خيره، وسعة ماله، وصفية: هالة بنت وهيب'),
  hishamChildren: h(
    'قال ابن إسحاق: فولدت لرسول الله صلى الله عليه وسلم ولده كلهم إلا إبراهيم القاسم، وبه كان يكنى صلى الله عليه وسلم، والطاهر، والطيب، وزينب، ورقية، وأم كلثوم، وفاطمة',
  ),
  hishamIbrahim: h('قال ابن هشام: وأما إبراهيم فأمه مارية (القبطية)'),
  hishamWives: h(
    'قال ابن هشام: وكن تسعا: عائشة بنت أبي بكر، وحفصة بنت عمر بن الخطاب، وأم حبيبة بنت أبي سفيان بن حرب، وأم سلمة بنت أبي أمية بن المغيرة، وسودة بنت زمعة بن قيس، وزينب بنت جحش بن رئاب، وميمونة بنت الحارث بن حزن، وجويرية بنت الحارث بن أبي ضرار، وصفية بنت حيي بن أخطب',
  ),
  hishamKhadija: h('وكان جميع من تزوج رسول الله صلى الله عليه وسلم ثلاث عشرة: خديجة بنت خويلد، وهي أول من تزوج'),
  hishamZaynabK: h('وتزوج رسول الله صلى الله عليه وسلم زينب بنت خزيمة بن الحارث بن عبد الله بن عمرو بن عبد مناف بن هلال بن عامر بن صعصعة، وكانت تسمى أم المساكين'),
  hishamEleven: h('فهولاء اللاتي بنى بهن رسول الله صلى الله عليه وسلم إحدى عشرة، فمات قبله منهن ثنتان: خديجة بنت خويلد، وزينب بنت خزيمة. وتوفي عن تسع'),

  // ── البخاري ──
  bukhari: {
    s: 'bukhari',
    q: 'باب مبعث النبي صلى الله عليه وسلم محمد بن عبد الله بن عبد المطلب بن هاشم بن عبد مناف بن قصي بن كلاب بن مرة بن كعب بن لؤي بن غالب بن فهر بن مالك بن النضر بن كنانة بن خزيمة بن مدركة بن إلياس بن مضر بن نزار بن معد بن عدنان',
    loc: 'كتاب مناقب الأنصار، باب مبعث النبي ﷺ، قبل الحديث ٣٨٥١',
  },

  // ── الفصول في سيرة الرسول ﷺ ──
  f2Names: f('هو سيد ولد آدم: أبو القاسم محمد، وأحمد'),
  f2Uncles: f(
    'ابن عبد الله، وهو أخو الحارث، والزبير، وحمزة، والعباس، ويكنى أبا الفضل، وأبي طالب، واسمه عبد مناف، وأبي لهب، واسمه عبد العزى، وعبد الكعبة، وهو المقوم، وقيل: هما اثنان، وحجل، واسمه المغيرة، والغيداق، وسمي بذلك لكثرة جوده، وأصل اسمه نوفل، وقيل: حجل، وضرار.',
  ),
  f2Aunts: f('وصفية، وعاتكة، وأروى، وأميمة، وبرة، وأم حكيم وهي البيضاء.'),
  f2Upper: f(
    'هؤلاء كلهم أولاد عبد المطلب، واسمه شيبة الحمد على الصحيح، ابن هشام واسمه عمرو، وهو أخو المطلب … أربعتهم أبناء عبد مناف أخي عبد العزى، وعبد الدار، وعبد، أبناء قصي، واسمه زيد، وهو أخو زهرة، ابنا كلاب أخي تيم، ويقظة أبي مخزوم، ثلاثتهم أبناء مرة أخي عدي، وهصيص، وهم أبناء كعب … سبعتهم أبناء لؤي أخي تيم الأدرم.',
  ),
  f2Lower: f(
    'ابني غالب أخي الحارث، ومحارب، بني فهر أخي الحارث ابني مالك أخي الصلت، ويخلد، بني النضر أخي مالك، وملكان، وعبد مناة، وغيرهم، بني كنانة أخي أسد، وأسدة، الهون، بني خزيمة أخي هذيل، ابن مدركة، واسمه عمرو، وهوأخو طابخة، واسمه عامر، وقمعة، وثلاثتهم أبناء إلياس … ولد مضر أخي ربيعة وهما الصريحان من ولد إسماعيل … أربعتهم أولاد نزار أخي قضاعة في قول أكثر أهل النسب، كلاهما ابنا معد بن عدنان.',
  ),
  f3Agreed: f(
    'وهذا النسب الذي سقناه إلى عدنان لا مرية فيه ولانزاع، وهو ثابت بالتواتر والإجماع، وإنما الشأن فيما بعد ذلك، لكن لا خلاف بين أهل النسب وغيرهم من علماء أهل الكتاب أن عدنان من ولد إسماعيل نبي الله … وقد اختلف في كم أب بينهما على أقوال:',
  ),
  f3Count: f('فأكثر ما قيل أربعون أبا، وأقل ما قيل سبعة آباء، وقيل: تسعة، وقيل: خمسة عشر، ثم اختلف في أسمائهم.'),
  f3Disliked: f('وقد كره بعض السلف والأئمة الانتساب إلى ما بعد عدنان، ويحكى عن مالك بن أنس الأصبحي الإمام رحمه الله أنه كره ذلك.'),
  f3BarrChain: f(
    'قال الإمام أبو عمر بن عبد البر في كتاب الإنباه والذي عليه أئمة هذا الشأن في نسب عدنان قالوا: عدنان بن أدد، بن مقوم بن ناحور، بن تيرح، ابن يعرب، بن يشجب، بن نابت، بن إسماعيل',
  ),
  f3Mother: f('وأمه صلى الله عليه وسلم: آمنة بنت وهب بن عبد مناف بن زهرة بن كلاب بن مرة.'),
  f62Mothers: f('فأما أولاده فذكورهم وإناثهم من خديجة بنت خويلد رضي الله عنها، إلا إبراهيم فمن مارية القطبية، وهم:'),
  f62Names: f('القاسم، وبه كان يكنى لأنه أكبر أولاده، ثم زينب، ثم رقية، ثم أم كلثوم، ثم فاطمة.'),
  f62Abdallah: f('ثم بعد النبوة: عبد الله، ويقال له: الطيب والطاهر، لأنه ولد في الإسلام. وقيل: الطاهر غير الطيب. وصحح ذلك بعض العلماء.'),
  f62Ibrahim: f('ثم إبراهيم من مارية، ولد له صلى الله عليه وسلم بالمدينة في السنة الثامنة'),
  f63Khadija: f('أول من تزوج صلى الله عليه وسلم خديجة بنت خويلد رضي الله عنها.'),
  f63Sawda: f('ثم تزوج سودة بنت زمعة القرشية العامرية، بعد موت خديجة بمكة'),
  f63Aisha: f('وقيل: تزوج عائشة قبل سودة، ولكنه لم يبن بها إلا في شوال من السنة الثانية من الهجرة، ولم يتزوج بكرا سواها'),
  f63Hafsa: f('ثم تزوج حفصة بنت عمر بن الخطاب رضي الله عنه في السنة الثالثة من الهجرة'),
  f63UmmSalama: f('ثم أم سلمة، واسمها هند بنت أبي أمية واسمه حذيفة ويقال: سهيل بن المغيرة بن عبد الله بن عمر بن مخزوم، القرشية'),
  f63ZaynabJ: f('ثم تزوج زينب بنت جحش في سنة خمس من ذي القعدة، وقيل: سنة ثلاث، وهو ضعيف.'),
  f63Juwayriya: f('ثم تزوج جويرية بنت الحارث بن أبي ضرار المصطلقية'),
  f63Safiyya: f('ثم تزوج صفية بنت حيي بن أخطب الإسرائيلية الهارونية النضرية ثم الخيبرية رضي الله تعالى عنها'),
  f63UmmHabiba: f('وفي هذه السنة، وقيل: في التي قبلها سنة ست تزوج أم حبيبة، واسمها رملة بنت أبي سفيان صخر بن حرب بن أمية بن عبد شمس الأموية.'),
  f63Maymuna: f('ثم تزوج في ذي القعدة من هذه السنة ميمونة بنت الحارث الهلالية'),
  f63Nine: f('فهؤلاء التسع بعد خديجة اللواتي جاء في الصحيحين أنه صلى الله عليه وسلم مات عنهن'),
  f63Mariya: f('وقد كان له من السراري اثنتان. وهما: مارية بنت شمعون القبطية، أم إبراهيم ولد رسول الله صلى الله عليه وسلم، أهداها له المقوقس صاحب إسكندرية ومصر'),
};

const q = (n) => ({ b: 'qisas', n });

// ── شجرة الأنبياء ─────────────────────────────────────────────────────────────

/** The prophets named in the Quran, where the sources place them; and the fathers between. */
export const PROPHETS = [
  { id: 'adam', name: 'آدم', hon: 'عليه السلام', prophet: true, story: q(1) },
  {
    id: 'shith',
    name: 'شيث',
    parent: 'adam',
    link: { text: 'ابنه ووصيّه', cites: ['adamShith', 'shithAnush'] },
    note: { text: 'قال ابن كثير: كان نبيًّا بنصّ حديث أبي ذر عند ابن حبان.', cites: ['shithAnush'] },
  },
  {
    id: 'idris',
    name: 'إدريس',
    aka: 'خنوخ',
    hon: 'عليه السلام',
    prophet: true,
    story: q(2),
    parent: 'shith',
    link: {
      via: ['أنوش', 'قينن', 'مهلائيل', 'يرد'],
      disputed:
        'المشهور أن إدريس هو خنوخ، من آباء نوح وفي عمود نسب النبي ﷺ. وزعم بعضهم أنه كان بعد نوح في زمن بني إسرائيل، ويُذكر عن ابن مسعود وابن عباس أن إلياس هو إدريس. وحكى ابن إسحاق أن أخنوخ هو إدريس «فيما يزعمون».',
      cites: ['shithAnush', 'yardKhanukh', 'idrisLine', 'idrisOther', 'hishamAdam'],
    },
  },
  {
    id: 'nuh',
    name: 'نوح',
    hon: 'عليه السلام',
    prophet: true,
    story: q(3),
    parent: 'idris',
    link: { via: ['متوشلخ', 'لامك'], cites: ['nuh', 'hishamAdam'] },
  },
  { id: 'sam', name: 'سام', parent: 'nuh', link: { text: 'أحد أبنائه الثلاثة', cites: ['nuhSons', 'hishamAdam'] } },
  {
    id: 'hud',
    name: 'هود',
    hon: 'عليه السلام',
    prophet: true,
    story: q(4),
    parent: 'sam',
    link: {
      gap: true,
      disputed:
        'ذكر ابن كثير في نسبه ثلاثة أقوال كلها ترجع به إلى سام بن نوح: هود بن شالخ بن أرفخشد، أو هو عابر بن شالخ نفسه، أو هود بن عبد الله بن رباح من ولد عاد بن عوص بن إرم.',
      cites: ['hud'],
    },
  },
  {
    id: 'salih',
    name: 'صالح',
    hon: 'عليه السلام',
    prophet: true,
    story: q(5),
    parent: 'sam',
    link: { via: ['إرم', 'عابر', 'ثمود', 'حاجر', 'عبيد', 'ماسخ', 'عبد'], cites: ['salih'] },
  },
  {
    id: 'tarikh',
    name: 'تارخ',
    aka: 'آزر',
    parent: 'sam',
    link: {
      via: ['أرفخشد', 'شالخ', 'عابر', 'فالغ', 'راغو', 'ساروغ', 'ناحور'],
      text: 'ساق ابن كثير هذه السلسلة من نصّ أهل الكتاب (والأرقام فيها أعمارهم)، وبمثلها رواها ابن إسحاق مع اختلاف يسير في رسم الأسماء.',
      cites: ['ibrahim', 'hishamAdam'],
    },
    note: {
      text: 'سمّاه القرآن آزر، وجمهور أهل النسب على أن اسمه تارح؛ فقيل: آزر لقب، وقال ابن جرير: لعل له اسمين.',
      disputed: true,
      cites: ['azar'],
    },
  },
  { id: 'haran', name: 'هاران', parent: 'tarikh', link: { text: 'أخو إبراهيم', cites: ['terahSons', 'lut'] } },
  {
    id: 'lut',
    name: 'لوط',
    hon: 'عليه السلام',
    prophet: true,
    story: q(7),
    parent: 'haran',
    link: { text: 'ابن أخي إبراهيم', cites: ['lut', 'terahSons'] },
  },
  { id: 'ibrahim', name: 'إبراهيم', hon: 'عليه السلام', prophet: true, story: q(6), parent: 'tarikh', link: { cites: ['ibrahim', 'hishamAdam'] } },
  {
    id: 'shuayb',
    name: 'شعيب',
    hon: 'عليه السلام',
    prophet: true,
    story: q(8),
    parent: 'ibrahim',
    link: {
      gap: true,
      disputed:
        'اختُلف في نسبه: فقيل هو ابن ميكيل بن يشجن، وقيل من ولد لاوي بن يعقوب، وقيل من ولد مدين بن إبراهيم؛ وقيل: كان ممن آمن بإبراهيم وهاجر معه. قال ابن كثير: «وفي هذا كله نظر».',
      cites: ['shuayb', 'shuaybOther'],
    },
  },
  {
    id: 'ismail',
    name: 'إسماعيل',
    hon: 'عليه السلام',
    prophet: true,
    story: q(9),
    parent: 'ibrahim',
    link: { text: 'أول ولده، أمه هاجر', cites: ['ibrahimSons'] },
  },
  {
    id: 'adnan',
    name: 'عدنان',
    parent: 'ismail',
    link: {
      gap: true,
      disputed:
        'لا خلاف أن عدنان من ولد إسماعيل، واختُلف في عدد الآباء بينهما وفي أسمائهم: فأكثر ما قيل أربعون، وأقلّه سبعة، وكره بعض السلف الانتساب إلى ما بعد عدنان.',
      cites: ['f3Agreed', 'f3Count', 'f3BarrChain', 'f3Disliked'],
    },
  },
  {
    id: 'muhammad',
    name: 'محمد',
    hon: 'ﷺ',
    prophet: true,
    story: { b: 'fusul' },
    nasab: true,
    parent: 'adnan',
    link: {
      via: [
        'معد',
        'نزار',
        'مضر',
        'إلياس',
        'مدركة',
        'خزيمة',
        'كنانة',
        'النضر',
        'مالك',
        'فهر',
        'غالب',
        'لؤي',
        'كعب',
        'مرة',
        'كلاب',
        'قصي',
        'عبد مناف',
        'هاشم',
        'عبد المطلب',
        'عبد الله',
      ],
      text: 'نسب ثابت «بالتواتر والإجماع» كما قال ابن كثير.',
      cites: ['bukhari', 'f3Agreed'],
    },
  },
  {
    id: 'ishaq',
    name: 'إسحاق',
    hon: 'عليه السلام',
    prophet: true,
    story: q(9),
    parent: 'ibrahim',
    link: { text: 'ابنه من سارة', cites: ['ibrahimSons', 'karim'] },
  },
  { id: 'is', name: 'العيص', aka: 'عيصو', parent: 'ishaq', link: { text: 'توأم يعقوب', cites: ['ishaqSons'] } },
  {
    id: 'ayyub',
    name: 'أيوب',
    hon: 'عليه السلام',
    prophet: true,
    story: q(11),
    parent: 'is',
    link: {
      gap: true,
      disputed:
        'قال ابن كثير: «فالصحيح أنه من سلالة العيص بن إسحاق»، واختُلف في الآباء بينهما (موص بن رزاح، أو موص بن رغويل، أو رزاح بن آموص بن ليفرز)، وقيل: كان أبوه ممن آمن بإبراهيم.',
      cites: ['ayyub', 'ayyubSound', 'kalbiYunus'],
    },
  },
  {
    id: 'yaqub',
    name: 'يعقوب',
    aka: 'إسرائيل',
    hon: 'عليه السلام',
    prophet: true,
    story: q(10),
    parent: 'ishaq',
    link: { cites: ['ishaqSons', 'karim'] },
  },
  {
    id: 'yunus',
    name: 'يونس',
    hon: 'عليه السلام',
    prophet: true,
    story: q(14),
    parent: 'yaqub',
    link: { gap: true, text: '«من بني يعقوب» في رواية الكلبي، ولم يُذكر من بينهما؛ وفي الحديث: «يونس بن متى».', cites: ['kalbiYunus', 'yunusFather'] },
  },
  { id: 'yusuf', name: 'يوسف', hon: 'عليه السلام', prophet: true, story: q(10), parent: 'yaqub', link: { text: 'ابنه من راحيل', cites: ['yaqubSons', 'karim'] } },
  {
    id: 'yasa',
    name: 'اليسع',
    hon: 'عليه السلام',
    prophet: true,
    story: q(20),
    parent: 'yusuf',
    link: {
      gap: true,
      disputed: 'قال ابن إسحاق: هو اليسع بن أخطوب. ونسبه ابن عساكر إلى أفراثيم بن يوسف، وقيل: هو ابن عم إلياس.',
      cites: ['yasa'],
    },
  },
  { id: 'lawi', name: 'لاوي', parent: 'yaqub', link: { text: 'ابنه من ليا', cites: ['yaqubSons', 'musa'] } },
  {
    id: 'imran',
    name: 'عمران',
    role: 'أبو موسى وهارون',
    parent: 'lawi',
    link: {
      gap: true,
      disputed:
        'اختُلف فيمن بين عمران ولاوي: ففي «البداية»: عمران بن قاهث بن عازر بن لاوي، وفي رواية الكلبي: عمران بن قاهث بن لاوي، وعند الطبري عن ابن إسحاق: عمران بن يصهر بن قاهث بن لاوي.',
      cites: ['musa', 'kalbiIlyas', 'tabariMusa'],
    },
  },
  { id: 'musa', name: 'موسى', hon: 'عليه السلام', prophet: true, story: q(15), parent: 'imran', link: { cites: ['musa', 'kalbiIlyas'] } },
  {
    id: 'harun',
    name: 'هارون',
    hon: 'عليه السلام',
    prophet: true,
    story: q(15),
    parent: 'imran',
    link: { text: 'أخو موسى', cites: ['kalbiIlyas', 'tabariMusa'] },
  },
  {
    id: 'ilyas',
    name: 'إلياس',
    hon: 'عليه السلام',
    prophet: true,
    story: q(19),
    parent: 'harun',
    link: {
      gap: true,
      disputed:
        'يرفعه القولان إلى هارون بن عمران، واختُلف فيمن بينهما: إلياس بن تسبي بن العازر في رواية الكلبي، وإلياس بن ياسين بن فنحاص بن العيزار عند ابن إسحاق. ويُذكر عن ابن مسعود وابن عباس أن إلياس هو إدريس.',
      cites: ['kalbiIlyas', 'ilyasIshaq', 'idrisOther'],
    },
  },
  { id: 'yahudha', name: 'يهوذا', parent: 'yaqub', link: { text: 'ابنه من ليا', cites: ['yaqubSons', 'dawud'] } },
  {
    id: 'dawud',
    name: 'داود',
    hon: 'عليه السلام',
    prophet: true,
    story: q(21),
    parent: 'yahudha',
    link: { via: ['فارص', 'حصرون', 'إرم', 'عويناذب', 'نحشون', 'سلمون', 'باعز', 'عويد', 'إيشا'], cites: ['dawud', 'sulayman'] },
  },
  { id: 'sulayman', name: 'سليمان', hon: 'عليه السلام', prophet: true, story: q(22), parent: 'dawud', link: { cites: ['sulayman'] } },
  {
    id: 'zakariyya',
    name: 'زكريا',
    hon: 'عليه السلام',
    prophet: true,
    story: q(24),
    parent: 'sulayman',
    link: {
      gap: true,
      disputed:
        'من بني إسرائيل، وساق ابن عساكر نسبه إلى سليمان بن داود، واختُلف في اسم أبيه (حنا، أو دان، أو أدن)، وقال ابن كثير: «وقد قيل غير ذلك في نسبه».',
      cites: ['zakariyya'],
    },
    note: { text: 'امرأته أشياع: أخت مريم في قول الجمهور، وقيل: خالتها.', disputed: true, cites: ['zakariyyaWife', 'yahyaMother'] },
  },
  { id: 'yahya', name: 'يحيى', hon: 'عليه السلام', prophet: true, story: q(24), parent: 'zakariyya', link: { cites: ['zakariyya', 'yahyaMother'] } },
  {
    id: 'imranM',
    name: 'عمران',
    role: 'أبو مريم',
    parent: 'sulayman',
    link: {
      gap: true,
      disputed: 'لا خلاف أن مريم من سلالة داود، وساق ابن إسحاق وابن عساكر نسب أبيها عمران إلى سليمان بن داود بسلسلتين مختلفتين.',
      cites: ['maryam'],
    },
  },
  { id: 'maryam', name: 'مريم', hon: 'عليها السلام', story: q(25), parent: 'imranM', link: { cites: ['maryam'] } },
  {
    id: 'isa',
    name: 'عيسى',
    hon: 'عليه السلام',
    prophet: true,
    story: q(25),
    parent: 'maryam',
    link: { text: 'ابنها، خلقه الله من غير أب', cites: ['isa', 'yahyaMother'] },
  },
];

/** Prophets named in the Quran whom the sources do not place. */
export const UNPLACED = [
  {
    id: 'dhulkifl',
    name: 'ذو الكفل',
    hon: 'عليه السلام',
    story: q(12),
    note: {
      text: 'لم تذكر المصادر نسبه. وزعم قوم أنه ابن أيوب، واختُلف في نبوته، والمشهور أنه نبي.',
      disputed: true,
      cites: ['dhulkiflSon', 'dhulkifl'],
    },
  },
];

// ── نسب النبي ﷺ ───────────────────────────────────────────────────────────────

const chain = ['bukhari', 'hishamNasab'];
const up = (id, name, parent, cites, extra = {}) => ({ id, name, parent, link: { cites }, ...extra });

/** From Ismāʿīl to the Prophet ﷺ, with his mother's line, his father's brothers and sisters, his wives and children. */
export const NASAB = [
  { id: 'ismail', name: 'إسماعيل', hon: 'عليه السلام', prophet: true, story: q(9) },
  {
    id: 'adnan',
    name: 'عدنان',
    parent: 'ismail',
    link: {
      gap: true,
      disputed:
        'لا خلاف أن عدنان من ولد إسماعيل، واختُلف في عدد الآباء بينهما وفي أسمائهم: فأكثر ما قيل أربعون، وأقلّه سبعة، وكره بعض السلف الانتساب إلى ما بعد عدنان.',
      cites: ['f3Agreed', 'f3Count', 'f3BarrChain', 'f3Disliked'],
    },
  },
  up('maadd', 'معد', 'adnan', [...chain, 'f2Lower']),
  up('nizar', 'نزار', 'maadd', [...chain, 'f2Lower']),
  up('mudar', 'مضر', 'nizar', [...chain, 'f2Lower']),
  up('ilyasM', 'إلياس', 'mudar', [...chain, 'f2Lower']),
  up('mudrika', 'مدركة', 'ilyasM', [...chain, 'f2Lower'], {
    note: { text: 'اسمه عمرو عند ابن كثير، وعامر عند ابن هشام.', disputed: true, cites: ['f2Lower', 'hishamNasab'] },
  }),
  up('khuzayma', 'خزيمة', 'mudrika', [...chain, 'f2Lower']),
  up('kinana', 'كنانة', 'khuzayma', [...chain, 'f2Lower']),
  up('nadr', 'النضر', 'kinana', [...chain, 'f2Lower']),
  up('malik', 'مالك', 'nadr', [...chain, 'f2Lower']),
  up('fihr', 'فهر', 'malik', [...chain, 'f2Lower']),
  up('ghalib', 'غالب', 'fihr', [...chain, 'f2Lower']),
  up('luayy', 'لؤي', 'ghalib', [...chain, 'f2Upper']),
  up('kab', 'كعب', 'luayy', [...chain, 'f2Upper']),
  up('murra', 'مرة', 'kab', [...chain, 'f2Upper']),
  up('kilab', 'كلاب', 'murra', [...chain, 'f2Upper']),
  up('zuhra', 'زهرة', 'kilab', ['f2Upper', 'f3Mother'], { link: { text: 'أخو قصي', cites: ['f2Upper', 'f3Mother'] } }),
  up('abdmanafZ', 'عبد مناف', 'zuhra', ['f3Mother']),
  up('wahb', 'وهب', 'abdmanafZ', ['f3Mother']),
  up('amina', 'آمنة', 'wahb', ['f3Mother'], { role: 'أم النبي ﷺ' }),
  up('qusayy', 'قصي', 'kilab', [...chain, 'f2Upper'], { aka: 'زيد' }),
  up('abdmanaf', 'عبد مناف', 'qusayy', [...chain, 'f2Upper'], { aka: 'المغيرة' }),
  up('hashim', 'هاشم', 'abdmanaf', [...chain, 'f2Upper'], { aka: 'عمرو' }),
  up('abdalmuttalib', 'عبد المطلب', 'hashim', [...chain, 'f2Upper'], { aka: 'شيبة' }),
  {
    id: 'uncles',
    name: 'أعمامه',
    kind: 'group',
    collapsed: true,
    parent: 'abdalmuttalib',
    link: { text: 'إخوة عبد الله، من بني عبد المطلب', cites: ['f2Uncles', 'hishamAbdalmuttalib'] },
    note: {
      text: 'عدّ ابن هشام بني عبد المطلب عشرة مع عبد الله. وذكر ابن كثير معهم عبد الكعبة وقال: هو المقوم، وقيل: هما اثنان؛ والغيداق وقال: أصل اسمه نوفل، وقيل: هو حجل.',
      disputed: true,
      cites: ['f2Uncles', 'hishamAbdalmuttalib', 'hishamGhaydaq'],
    },
  },
  up('harith', 'الحارث', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib']),
  up('zubayr', 'الزبير', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib']),
  up('hamza', 'حمزة', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib']),
  up('abbas', 'العباس', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib']),
  up('abutalib', 'أبو طالب', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib'], { aka: 'عبد مناف' }),
  up('abulahab', 'أبو لهب', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib'], { aka: 'عبد العزى' }),
  up('muqawwim', 'المقوم', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib'], {
    note: { text: 'قال ابن كثير: «وعبد الكعبة، وهو المقوم، وقيل: هما اثنان».', disputed: true, cites: ['f2Uncles'] },
  }),
  up('hajl', 'حجل', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib'], {
    aka: 'المغيرة',
    note: {
      text: 'عند ابن هشام أنه كان يلقّب بالغيداق، وعند ابن كثير أن الغيداق عمّ آخر أصل اسمه نوفل، «وقيل: حجل».',
      disputed: true,
      cites: ['hishamGhaydaq', 'f2Uncles'],
    },
  }),
  up('dirar', 'ضرار', 'uncles', ['f2Uncles', 'hishamAbdalmuttalib']),
  {
    id: 'aunts',
    name: 'عماته',
    kind: 'group',
    collapsed: true,
    parent: 'abdalmuttalib',
    link: { text: 'بنات عبد المطلب', cites: ['f2Aunts', 'hishamAbdalmuttalib'] },
  },
  up('safiyyaA', 'صفية', 'aunts', ['f2Aunts', 'hishamAbdalmuttalib']),
  up('atika', 'عاتكة', 'aunts', ['f2Aunts', 'hishamAbdalmuttalib']),
  up('arwa', 'أروى', 'aunts', ['f2Aunts', 'hishamAbdalmuttalib']),
  up('umayma', 'أميمة', 'aunts', ['f2Aunts', 'hishamAbdalmuttalib']),
  up('barra', 'برة', 'aunts', ['f2Aunts', 'hishamAbdalmuttalib']),
  up('ummhakim', 'أم حكيم', 'aunts', ['f2Aunts', 'hishamAbdalmuttalib'], { aka: 'البيضاء' }),
  up('abdallah', 'عبد الله', 'abdalmuttalib', [...chain, 'f2Uncles']),
  {
    id: 'muhammad',
    name: 'محمد',
    hon: 'ﷺ',
    prophet: true,
    story: { b: 'fusul' },
    parent: 'abdallah',
    link: { cites: [...chain, 'f2Names'] },
    note: { text: 'أمه آمنة بنت وهب، في فرع زهرة بن كلاب.', cites: ['f3Mother'] },
  },
  {
    id: 'wives',
    name: 'أزواجه أمهات المؤمنين',
    kind: 'group',
    parent: 'muhammad',
    link: { text: 'اللاتي بنى بهن', cites: ['hishamWives', 'hishamEleven', 'f63Nine'] },
    note: {
      text: 'ذكر ابن كثير في «الفصول» خديجة والتسع اللاتي مات عنهن، وعدّهن ابن هشام إحدى عشرة بنى بهن، منهن زينب بنت خزيمة؛ ماتت هي وخديجة قبله، وتوفي عن تسع.',
      cites: ['f63Nine', 'hishamEleven'],
    },
  },
  up('khadija', 'خديجة بنت خويلد', 'wives', ['f63Khadija', 'hishamKhadija'], { kind: 'spouse' }),
  up('qasim', 'القاسم', 'khadija', ['f62Mothers', 'f62Names', 'hishamChildren']),
  up('zaynab', 'زينب', 'khadija', ['f62Mothers', 'f62Names', 'hishamChildren']),
  up('ruqayya', 'رقية', 'khadija', ['f62Mothers', 'f62Names', 'hishamChildren']),
  up('ummkulthum', 'أم كلثوم', 'khadija', ['f62Mothers', 'f62Names', 'hishamChildren']),
  up('fatima', 'فاطمة', 'khadija', ['f62Mothers', 'f62Names', 'hishamChildren']),
  up('abdallahS', 'عبد الله', 'khadija', ['f62Mothers', 'f62Abdallah'], {
    note: {
      text: 'قال ابن كثير: ويقال له الطيب والطاهر، وقيل: الطاهر غير الطيب. وعدّ ابن إسحاق من بنيه القاسم والطاهر والطيب.',
      disputed: true,
      cites: ['f62Abdallah', 'hishamChildren'],
    },
  }),
  up('sawda', 'سودة بنت زمعة', 'wives', ['f63Sawda', 'hishamWives'], { kind: 'spouse' }),
  up('aisha', 'عائشة بنت أبي بكر', 'wives', ['f63Aisha', 'hishamWives'], { kind: 'spouse' }),
  up('hafsa', 'حفصة بنت عمر بن الخطاب', 'wives', ['f63Hafsa', 'hishamWives'], { kind: 'spouse' }),
  up('ummsalama', 'أم سلمة', 'wives', ['f63UmmSalama', 'hishamWives'], { kind: 'spouse', aka: 'هند بنت أبي أمية' }),
  up('zaynabJ', 'زينب بنت جحش', 'wives', ['f63ZaynabJ', 'hishamWives'], { kind: 'spouse' }),
  up('juwayriya', 'جويرية بنت الحارث', 'wives', ['f63Juwayriya', 'hishamWives'], { kind: 'spouse' }),
  up('safiyya', 'صفية بنت حيي بن أخطب', 'wives', ['f63Safiyya', 'hishamWives'], { kind: 'spouse' }),
  up('ummhabiba', 'أم حبيبة', 'wives', ['f63UmmHabiba', 'hishamWives'], { kind: 'spouse', aka: 'رملة بنت أبي سفيان' }),
  up('maymuna', 'ميمونة بنت الحارث', 'wives', ['f63Maymuna', 'hishamWives'], { kind: 'spouse' }),
  up('zaynabK', 'زينب بنت خزيمة', 'wives', ['hishamZaynabK', 'hishamEleven'], { kind: 'spouse' }),
  up('mariya', 'مارية القبطية', 'muhammad', ['f63Mariya', 'hishamIbrahim'], { kind: 'spouse', role: 'سُرّيّته، أم إبراهيم' }),
  up('ibrahimS', 'إبراهيم', 'mariya', ['f62Mothers', 'f62Ibrahim', 'hishamIbrahim']),
];
