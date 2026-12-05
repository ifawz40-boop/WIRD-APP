/**
 * Curated, verbatim-verified authentic Hadith bank grounded strictly in
 * canonical classical Hadith collections (Sahih al-Bukhari, Sahih Muslim,
 * Jami` at-Tirmidhi, Sunan Abi Dawud, Sunan an-Nasa'i, Sunan Ibn Majah,
 * and Musnad Ahmad with explicit scholarly gradings).
 *
 * Religious-content invariant:
 * - Zero AI-generated or paraphrased Hadith text.
 * - Every narration carries an explicit canonical source, hadith number,
 *   narrator intro, verbatim prophetic matn, and scholar grade
 *   (متفق عليه / صحيح / صحيح لغيره / حسن صحيح / حسن / حسن لغيره).
 * - Weak (ضعيف) and fabricated (موضوع) narrations are strictly excluded.
 */

export type HadithMatchType = 'direct_ayah' | 'thematic_meaning';

export interface CuratedHadithRecord {
  id: string;
  name: string;
  collection: string;
  hadithNumber: string;
  narrator: string;
  intro: string;
  matn: string;
  grades: Array<{ graded_by: string; grade: string }>;
  authenticityBasis: 'explicit_grade' | 'sahih_collection';
  chapterTitle?: string;
  directSurahs?: number[];
  directVerses?: string[];
  themes: string[];
}

export interface MatchedCuratedHadith {
  name: string;
  collection: string;
  hadithNumber: string;
  body: string;
  intro: string;
  matn: string;
  narrator: string;
  grades: Array<{ graded_by: string; grade: string }>;
  authenticityBasis: 'explicit_grade' | 'sahih_collection';
  chapterTitle?: string;
  matchType: HadithMatchType;
  sourceLabel: string;
}

const ACCEPTED_GRADE_PATTERNS: RegExp[] = [
  /متفق\s*عليه/i,
  /صحيح(?:\s+لغيره|\s+الإسناد|\s+على\s+شرط)?/i,
  /إسناده\s*(?:صحيح|حسن|جيد|ثابت)/i,
  /حسن(?:\s+صحيح|\s+لغيره|\s+الإسناد|\s+غريب)?/i,
  /جيد/i,
  /أخرجه\s*(?:البخاري|مسلم|الشيخان)/i,
  /\bsahih(?:\s+lighairihi)?\b/i,
  /\bhasan(?:\s+sahih|\s+lighairihi)?\b/i,
  /\bagreed\s+upon\b/i,
  /\bmuttafaq\b/i,
];

const REJECTED_GRADE_PATTERNS: RegExp[] = [
  /ضعيف/i,
  /موضوع/i,
  /باطل/i,
  /منكر/i,
  /متروك/i,
  /لا\s*أصل\s*له/i,
  /مكذوب/i,
  /واهٍ|واهي/i,
  /\bda'?if\b/i,
  /\bweak\b/i,
  /\bmawdu'?\b/i,
  /\bfabricated\b/i,
  /\bmunkar\b/i,
];

/**
 * Validates whether a scholar grading label is an accepted authentic/sound grade
 * (صحيح، متفق عليه، حسن، حسن صحيح، صحيح لغيره، حسن لغيره، إسناده صحيح/حسن)
 * and strictly rejects weak or fabricated judgments.
 */
export function isAcceptedHadithGrade(grade: string): boolean {
  if (typeof grade !== 'string') return false;
  const cleaned = grade.trim();
  if (!cleaned) return false;
  if (REJECTED_GRADE_PATTERNS.some(pattern => pattern.test(cleaned))) return false;
  return ACCEPTED_GRADE_PATTERNS.some(pattern => pattern.test(cleaned));
}

export function normalizeArabicForHadithMatch(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const THEME_KEYWORDS: Record<string, string[]> = {
  tawhid_iman: [
    'الله', 'اله', 'لا اله الا', 'رب العالمين', 'امنوا', 'يومنون', 'المومنون', 'المومنين',
    'تشرك', 'شرك', 'الشرك', 'اعبدوا', 'يعبدون', 'التوحيد', 'الايمان', 'احد', 'الصمد',
  ],
  hamd_shukr_dhikr: [
    'الحمد', 'سبحان', 'يسبح', 'سبح', 'اذكروا', 'ذكر', 'يذكرون', 'شاكر', 'شكرتم', 'اشكروا',
    'تسبحون', 'الذاكرين', 'نعمة', 'نعمه', 'انعمت', 'الفضل',
  ],
  salah_ibadah: [
    'الصلاه', 'الصلوه', 'اقيموا', 'صلوا', 'المصلين', 'سجد', 'الساجدين', 'ركع', 'الراكعين',
    'المسجد', 'المساجد', 'خاشعين', 'الخاشعين', 'نعبد', 'العباده', 'قانتين',
  ],
  zakah_sadaqah_infaq: [
    'الزكاه', 'الزكوه', 'انفقوا', 'ينفقون', 'صدقه', 'الصدقات', 'المسكين', 'المساكين',
    'الفقراء', 'اليتيم', 'اليتامي', 'قرضا', 'اموالهم', 'السائل', 'اطعام',
  ],
  sabr_ibtila: [
    'الصبر', 'اصبر', 'اصبروا', 'الصابرين', 'ابتلي', 'نبلوكم', 'مصيبه', 'الباساء', 'الضراء',
    'العسر', 'اليسر', 'بلاء', 'حزن', 'لا تحزن', 'تحزنوا', 'استعينوا بالصبر',
  ],
  tawbah_maghfirah_rahmah: [
    'توبوا', 'التوبه', 'التواب', 'استغفروا', 'استغفر', 'غفور', 'غفار', 'مغفره', 'يغفر',
    'الذنوب', 'ذنب', 'الرحمن', 'الرحيم', 'رحمه', 'رحمتي', 'ارحم', 'الخطايا', 'يعفو',
  ],
  dua_tawakkul: [
    'ادعوني', 'دعا', 'يدعون', 'دعوه', 'استجاب', 'الدعاء', 'توكل', 'يتوكل', 'المتوكلين',
    'نستعين', 'اهدنا', 'الصراط', 'حسبنا', 'الوكيل', 'سالك عبادي',
  ],
  quran_tilawah_ilm: [
    'القران', 'الكتاب', 'ايات', 'ايه', 'يتلون', 'اقرا', 'القراءه', 'العلم', 'يعلمون',
    'العلماء', 'الحكمه', 'تدبر', 'يتدبرون', 'الهدي', 'النور', 'الذكر', 'الفرقان',
  ],
  birr_walidayn_silah: [
    'الوالدين', 'والديه', 'امك', 'ابوك', 'ذي القربي', 'القربي', 'الارحام', 'الرحم',
    'الجار', 'احسانا', 'واخفض لهما', 'اف',
  ],
  akhlaq_sidq_amanah: [
    'الصدق', 'الصادقين', 'الامانه', 'الامانات', 'العهد', 'العفو', 'الغيظ', 'الاحسان',
    'المحسنين', 'الغيبه', 'التجسس', 'الحسد', 'الكبر', 'اللسان', 'قولا', 'المعروف', 'الكذب',
  ],
  jannah_nar_akhirah: [
    'الجنه', 'جنات', 'النار', 'جهنم', 'القيامه', 'يوم الدين', 'الحساب', 'الساعه',
    'الاخره', 'الموت', 'البعث', 'الميزان', 'الصراط', 'خالدين', 'الفردوس', 'العذاب',
  ],
  taqwa_ikhlas_amal: [
    'اتقوا', 'المتقين', 'المتقون', 'التقوي', 'مخلصين', 'العمل', 'اعملوا', 'الصالحات',
    'صالحا', 'النيه', 'المفلحون', 'الخير', 'خيرا', 'البر',
  ],
  siyam_hajj: [
    'الصيام', 'الصوم', 'رمضان', 'الحج', 'العمره', 'البيت', 'الحرام', 'المناسك', 'عرفات', 'الكعبه',
  ],
  adl_zulm_qist: [
    'العدل', 'القسط', 'الظلم', 'الظالمين', 'ظلموا', 'الحق', 'الباطل', 'البغي', 'الاصلاح',
  ],
  anbiya_risalah: [
    'الرسول', 'النبي', 'محمد', 'موسي', 'عيسي', 'ابراهيم', 'نوح', 'الانبياء', 'المرسلين',
    'اطيعوا', 'اتبعوني', 'اسوه', 'صلوا عليه',
  ],
  rizq_dunya: [
    'الرزق', 'يرزق', 'الرزاق', 'الدنيا', 'متاع', 'الحياه', 'السماوات', 'الارض', 'خلق', 'تبارك',
  ],
};

export const VERIFIED_THEMATIC_HADITHS: CuratedHadithRecord[] = [
  // === 1. Al-Fatiha (Surah 1) ===
  {
    id: 'bukhari-4474',
    name: 'صحيح البخاري',
    collection: 'bukhari',
    hadithNumber: '4474',
    narrator: 'أبو سعيد بن المعلى رضي الله عنه',
    intro: 'عن أبي سعيد بن المعلى رضي الله عنه قال: قال لي النبي ﷺ:',
    matn: 'لَأُعَلِّمَنَّكَ سُورَةً هِيَ أَعْظَمُ السُّوَرِ فِي القُرْآنِ، قَبْلَ أَنْ تَخْرُجَ مِنَ المَسْجِدِ. ثُمَّ أَخَذَ بِيَدِي، فَلَمَّا أَرَادَ أَنْ يَخْرُجَ قُلْتُ لَهُ: أَلَمْ تَقُلْ لَأُعَلِّمَنَّكَ سُورَةً هِيَ أَعْظَمُ سُورَةٍ فِي القُرْآنِ؟ قَالَ: الحَمْدُ لِلَّهِ رَبِّ العَالَمِينَ، هِيَ السَّبْعُ المَثَانِي، وَالقُرْآنُ العَظِيمُ الَّذِي أُوتِيتُهُ.',
    grades: [{ graded_by: 'الإمام البخاري', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'تفسير سورة الفاتحة',
    directSurahs: [1],
    directVerses: ['1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7'],
    themes: ['quran_tilawah_ilm', 'hamd_shukr_dhikr', 'salah_ibadah'],
  },
  {
    id: 'muslim-395',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '395',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه عن النبي ﷺ قال: «قَالَ اللهُ تَعَالَى:',
    matn: 'قَسَمْتُ الصَّلَاةَ بَيْنِي وَبَيْنَ عَبْدِي نِصْفَيْنِ، وَلِعَبْدِي مَا سَأَلَ؛ فَإِذَا قَالَ العَبْدُ: الحَمْدُ لِلَّهِ رَبِّ العَالَمِينَ، قَالَ اللهُ تَعَالَى: حَمِدَنِي عَبْدِي، وَإِذَا قَالَ: الرَّحْمَنِ الرَّحِيمِ، قَالَ اللهُ تَعَالَى: أَثْنَى عَلَيَّ عَبْدِي، وَإِذَا قَالَ: مَالِكِ يَوْمِ الدِّينِ، قَالَ: مَجَّدَنِي عَبْدِي، فَإِذَا قَالَ: إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ، قَالَ: هَذَا بَيْنِي وَبَيْنَ عَبْدِي وَلِعَبْدِي مَا سَأَلَ، فَإِذَا قَالَ: اهْدِنَا الصِّرَاطَ المُسْتَقِيمَ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ المَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ، قَالَ: هَذَا لِعَبْدِي وَلِعَبْدِي مَا سَأَلَ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'وجوب قراءة الفاتحة في كل ركعة',
    directSurahs: [1],
    directVerses: ['1:2', '1:3', '1:4', '1:5', '1:6', '1:7'],
    themes: ['salah_ibadah', 'hamd_shukr_dhikr', 'dua_tawakkul'],
  },
  {
    id: 'muslim-806',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '806',
    narrator: 'عبد الله بن عباس رضي الله عنهما',
    intro: 'عن ابن عباس رضي الله عنهما أن جبريل عليه السلام قال للنبي ﷺ:',
    matn: 'أَبْشِرْ بِنُورَيْنِ أُوتِيتَهُمَا لَمْ يُؤْتَهُمَا نَبِيٌّ قَبْلَكَ: فَاتِحَةُ الكِتَابِ، وَخَوَاتِيمُ سُورَةِ البَقَرَةِ، لَنْ تَقْرَأَ بِحَرْفٍ مِنْهُمَا إِلَّا أُعْطِيتَهُ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل الفاتحة وخواتيم سورة البقرة',
    directSurahs: [1],
    directVerses: ['1:1', '1:6', '1:7', '2:285', '2:286'],
    themes: ['quran_tilawah_ilm', 'dua_tawakkul'],
  },

  // === 2. Al-Baqarah, Ayat al-Kursi (2:255), & Closing Ayahs (2:285-286) ===
  {
    id: 'muslim-810',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '810',
    narrator: 'أبي بن كعب رضي الله عنه',
    intro: 'عن أبي بن كعب رضي الله عنه قال: قال رسول الله ﷺ: «يَا أَبَا المُنْذِرِ، أَتَدْرِي أَيُّ آيَةٍ مِنْ كِتَابِ اللهِ مَعَكَ أَعْظَمُ؟» قلت: اللهُ لا إله إلا هو الحي القيوم، فضرب في صدري وقال:',
    matn: 'وَاللهِ لِيَهْنِكَ العِلْمُ أَبَا المُنْذِرِ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل سورة الكهف وآية الكرسي',
    directVerses: ['2:255'],
    themes: ['tawhid_iman', 'quran_tilawah_ilm'],
  },
  {
    id: 'nasai-kubra-9928',
    name: 'السنن الكبرى للنسائي',
    collection: 'nasai',
    hadithNumber: '9928',
    narrator: 'أبو أمامة الباهلي رضي الله عنه',
    intro: 'عن أبي أمامة رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'مَنْ قَرَأَ آيَةَ الكُرْسِيِّ فِي دُبُرِ كُلِّ صَلَاةٍ مَكْتُوبَةٍ لَمْ يَمْنَعْهُ مِنْ دُخُولِ الجَنَّةِ إِلَّا أَنْ يَمُوتَ.',
    grades: [{ graded_by: 'الألباني (السلسلة الصحيحة 972)', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ثواب من قرأ آية الكرسي دبر كل صلاة',
    directVerses: ['2:255'],
    themes: ['salah_ibadah', 'jannah_nar_akhirah', 'quran_tilawah_ilm'],
  },
  {
    id: 'muttafaq-5009',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '5009 / 808',
    narrator: 'أبو مسعود البدري رضي الله عنه',
    intro: 'عن أبي مسعود رضي الله عنه قال: قال النبي ﷺ:',
    matn: 'مَنْ قَرَأَ بِالآيَتَيْنِ مِنْ آخِرِ سُورَةِ البَقَرَةِ فِي لَيْلَةٍ كَفَتَاهُ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل سورة البقرة',
    directVerses: ['2:285', '2:286'],
    themes: ['quran_tilawah_ilm', 'dua_tawakkul', 'tawhid_iman'],
  },
  {
    id: 'muslim-780',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '780',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'لَا تَجْعَلُوا بُيُوتَكُمْ مَقَابِرَ، إِنَّ الشَّيْطَانَ يَنْفِرُ مِنَ البَيْتِ الَّذِي تُقْرَأُ فِيهِ سُورَةُ البَقَرَةِ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'استحباب صلاة النافلة في بيته وفضل سورة البقرة',
    directSurahs: [2],
    themes: ['quran_tilawah_ilm'],
  },
  {
    id: 'muslim-804',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '804',
    narrator: 'أبو أمامة الباهلي رضي الله عنه',
    intro: 'عن أبي أمامة الباهلي رضي الله عنه قال: سمعت رسول الله ﷺ يقول:',
    matn: 'اقْرَؤُوا القُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ القِيَامَةِ شَفِيعًا لِأَصْحَابِهِ، اقْرَؤُوا الزَّهْرَاوَيْنِ البَقَرَةَ وَسُورَةَ آلِ عِمْرَانَ؛ فَإِنَّهُمَا تَأْتِيَانِ يَوْمَ القِيَامَةِ كَأَنَّهُمَا غَمَامَتَانِ أَوْ كَأَنَّهُمَا غَيَايَتَانِ أَوْ كَأَنَّهُمَا فِرْقَانِ مِنْ طَيْرٍ صَوَافَّ تُحَاجَّانِ عَنْ أَصْحَابِهِمَا.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل قراءة القرآن وسورة البقرة وآل عمران',
    directSurahs: [2, 3],
    themes: ['quran_tilawah_ilm', 'jannah_nar_akhirah'],
  },

  // === 3. Specific Virtuous Surahs (Al-Kahf, Al-Mulk, Al-Ikhlas, Al-Mu'awwidhatayn) ===
  {
    id: 'muslim-809',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '809',
    narrator: 'أبو الدرداء رضي الله عنه',
    intro: 'عن أبي الدرداء رضي الله عنه أن النبي ﷺ قال:',
    matn: 'مَنْ حَفِظَ عَشْرَ آيَاتٍ مِنْ أَوَّلِ سُورَةِ الكَهْفِ عُصِمَ مِنَ الدَّجَّالِ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل سورة الكهف',
    directSurahs: [18],
    themes: ['quran_tilawah_ilm'],
  },
  {
    id: 'tirmidhi-2891',
    name: 'جامع الترمذي وسنن أبي داود',
    collection: 'tirmidhi',
    hadithNumber: '2891',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه عن النبي ﷺ قال:',
    matn: 'إِنَّ سُورَةً مِنَ القُرْآنِ ثَلَاثُونَ آيَةً شَفَعَتْ لِرَجُلٍ حَتَّى غُفِرَ لَهُ، وَهِيَ سُورَةُ: تَبَارَكَ الَّذِي بِيَدِهِ المُلْكُ.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما جاء في فضل سورة الملك',
    directSurahs: [67],
    themes: ['quran_tilawah_ilm', 'tawbah_maghfirah_rahmah'],
  },
  {
    id: 'tirmidhi-2892',
    name: 'جامع الترمذي',
    collection: 'tirmidhi',
    hadithNumber: '2892',
    narrator: 'جابر بن عبد الله رضي الله عنهما',
    intro: 'عن جابر رضي الله عنه قال:',
    matn: 'كَانَ النَّبِيُّ ﷺ لَا يَنَامُ حَتَّى يَقْرَأَ: الم تَنْزِيلُ، وَتَبَارَكَ الَّذِي بِيَدِهِ المُلْكُ.',
    grades: [{ graded_by: 'الألباني (صحيح الترمذي)', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما جاء في فضل السجدة والملك',
    directSurahs: [32, 67],
    themes: ['quran_tilawah_ilm'],
  },
  {
    id: 'bukhari-5013',
    name: 'صحيح البخاري',
    collection: 'bukhari',
    hadithNumber: '5013',
    narrator: 'أبو سعيد الخدري رضي الله عنه',
    intro: 'عن أبي سعيد الخدري رضي الله عنه أن النبي ﷺ قال عن سورة الإخلاص:',
    matn: 'وَالَّذِي نَفْسِي بِيَدِهِ إِنَّهَا لَتَعْدِلُ ثُلُثَ القُرْآنِ.',
    grades: [{ graded_by: 'الإمام البخاري', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل قل هو الله أحد',
    directSurahs: [112],
    directVerses: ['112:1', '112:2', '112:3', '112:4'],
    themes: ['tawhid_iman', 'quran_tilawah_ilm'],
  },
  {
    id: 'muttafaq-7375',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '7375 / 813',
    narrator: 'عائشة رضي الله عنها',
    intro: 'عن عائشة رضي الله عنها أن رجلًا كان يقرأ لأصحابه فيختم بـ «قل هو الله أحد» وقال: لأنها صفة الرحمن وأنا أحب أن أقرأ بها، فقال النبي ﷺ:',
    matn: 'أَخْبِرُوهُ أَنَّ اللهَ يُحِبُّهُ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل قل هو الله أحد وصفة الرحمن',
    directSurahs: [112],
    themes: ['tawhid_iman', 'hamd_shukr_dhikr'],
  },
  {
    id: 'muslim-814',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '814',
    narrator: 'عقبة بن عامر رضي الله عنه',
    intro: 'عن عقبة بن عامر رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'أَلَمْ تَرَ آيَاتٍ أُنْزِلَتِ اللَّيْلَةَ لَمْ يُرَ مِثْلُهُنَّ قَطُّ: قُلْ أَعُوذُ بِرَبِّ الفَلَقِ، وَقُلْ أَعُوذُ بِرَبِّ النَّاسِ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل قراءة المعوذتين',
    directSurahs: [113, 114],
    themes: ['quran_tilawah_ilm', 'dua_tawakkul'],
  },
  {
    id: 'abudawud-5055',
    name: 'سنن أبي داود',
    collection: 'abudawud',
    hadithNumber: '5055',
    narrator: 'فروة بن نوفل عن أبيه رضي الله عنه',
    intro: 'عن نوفل الأشجعي رضي الله عنه أن النبي ﷺ قال له:',
    matn: 'اقْرَأْ: قُلْ يَا أَيُّهَا الكَافِرُونَ، ثُمَّ نَمْ عَلَى خَاتِمَتِهَا؛ فَإِنَّهَا بَرَاءَةٌ مِنَ الشِّرْكِ.',
    grades: [{ graded_by: 'الألباني (صحيح أبي داود)', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما يقول عند النوم وفضل سورة الكافرون',
    directSurahs: [109],
    themes: ['tawhid_iman', 'quran_tilawah_ilm'],
  },

  // === 4. Tawhid & Iman ===
  {
    id: 'muttafaq-2856',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '2856 / 30',
    narrator: 'معاذ بن جبل رضي الله عنه',
    intro: 'عن معاذ بن جبل رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'حَقُّ اللهِ عَلَى العِبَادِ أَنْ يَعْبُدُوهُ وَلَا يُشْرِكُوا بِهِ شَيْئًا، وَحَقُّ العِبَادِ عَلَى اللهِ أَنْ لَا يُعَذِّبَ مَنْ لَا يُشْرِكُ بِهِ شَيْئًا.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'حق الله على العباد وحق العباد على الله',
    themes: ['tawhid_iman', 'salah_ibadah'],
  },
  {
    id: 'muslim-38',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '38',
    narrator: 'سفيان بن عبد الله الثقفي رضي الله عنه',
    intro: 'عن سفيان بن عبد الله الثقفي رضي الله عنه قال: قلت: يا رسول الله قل لي في الإسلام قولًا لا أسأل عنه أحدًا بعدك، قال:',
    matn: 'قُلْ: آمَنْتُ بِاللهِ، ثُمَّ اسْتَقِمْ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'جامع أوصاف الإسلام والاستقامة',
    directVerses: ['41:30', '46:13'],
    themes: ['tawhid_iman', 'taqwa_ikhlas_amal'],
  },
  {
    id: 'muttafaq-16',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '16 / 43',
    narrator: 'أنس بن مالك رضي الله عنه',
    intro: 'عن أنس بن مالك رضي الله عنه عن النبي ﷺ قال:',
    matn: 'ثَلَاثٌ مَنْ كُنَّ فِيهِ وَجَدَ حَلَاوَةَ الإِيمَانِ: أَنْ يَكُونَ اللهُ وَرَسُولُهُ أَحَبَّ إِلَيْهِ مِمَّا سِوَاهُمَا، وَأَنْ يُحِبَّ المَرْءَ لَا يُحِبُّهُ إِلَّا لِلَّهِ، وَأَنْ يَكْرَهَ أَنْ يَعُودَ فِي الكُفْرِ كَمَا يَكْرَهُ أَنْ يُقْذَفَ فِي النَّارِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'حلاوة الإيمان',
    themes: ['tawhid_iman', 'anbiya_risalah'],
  },

  // === 5. Dhikr, Hamd & Shukr ===
  {
    id: 'muttafaq-6406',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '6406 / 2694',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال النبي ﷺ:',
    matn: 'كَلِمَتَانِ حَبِيبَتَانِ إِلَى الرَّحْمَنِ، خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي المِيزَانِ: سُبْحَانَ اللهِ وَبِحَمْدِهِ، سُبْحَانَ اللهِ العَظِيمِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل التسبيح والتحميد',
    themes: ['hamd_shukr_dhikr', 'jannah_nar_akhirah'],
  },
  {
    id: 'bukhari-6407',
    name: 'صحيح البخاري',
    collection: 'bukhari',
    hadithNumber: '6407',
    narrator: 'أبو موسى الأشعري رضي الله عنه',
    intro: 'عن أبي موسى رضي الله عنه قال: قال النبي ﷺ:',
    matn: 'مَثَلُ الَّذِي يَذْكُرُ رَبَّهُ وَالَّذِي لَا يَذْكُرُ رَبَّهُ مَثَلُ الحَيِّ وَالمَيِّتِ.',
    grades: [{ graded_by: 'الإمام البخاري', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل ذكر الله عز وجل',
    directVerses: ['13:28', '2:152'],
    themes: ['hamd_shukr_dhikr', 'dua_tawakkul'],
  },
  {
    id: 'muslim-223',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '223',
    narrator: 'أبو مالك الأشعري رضي الله عنه',
    intro: 'عن أبي مالك الأشعري رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'الطُّهُورُ شَطْرُ الإِيمَانِ، وَالحَمْدُ لِلَّهِ تَمْلَأُ المِيزَانَ، وَسُبْحَانَ اللهِ وَالحَمْدُ لِلَّهِ تَمْلَآَنِ مَا بَيْنَ السَّمَاوَاتِ وَالأَرْضِ، وَالصَّلَاةُ نُورٌ، وَالصَّدَقَةُ بُرْهَانٌ، وَالصَّبْرُ ضِيَاءٌ، وَالقُرْآنُ حُجَّةٌ لَكَ أَوْ عَلَيْكَ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل الوضوء والذكر والصلاة والصدقة والصبر',
    themes: ['hamd_shukr_dhikr', 'salah_ibadah', 'sabr_ibtila', 'zakah_sadaqah_infaq', 'quran_tilawah_ilm'],
  },

  // === 6. Salah & Worship ===
  {
    id: 'muttafaq-528',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '528 / 667',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أنه سمع رسول الله ﷺ يقول:',
    matn: 'أَرَأَيْتُمْ لَوْ أَنَّ نَهَرًا بِبَابِ أَحَدِكُمْ يَغْتَسِلُ فِيهِ كُلَّ يَوْمٍ خَمْسًا، مَا تَقُولُ: ذَلِكَ يُبْقِي مِنْ دَرَنِهِ؟ قَالُوا: لَا يُبْقِي مِنْ دَرَنِهِ شَيْئًا، قَالَ: فَذَلِكَ مِثْلُ الصَّلَوَاتِ الخَمْسِ يَمْحُو اللهُ بِهِ الخَطَايَا.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الصلوات الخمس كفارة',
    directVerses: ['11:114'],
    themes: ['salah_ibadah', 'tawbah_maghfirah_rahmah'],
  },
  {
    id: 'muslim-482',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '482',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'أَقْرَبُ مَا يَكُونُ العَبْدُ مِنْ رَبِّهِ وَهُوَ سَاجِدٌ، فَأَكْثِرُوا الدُّعَاءَ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما يقال في الركوع والسجود',
    directVerses: ['96:19'],
    themes: ['salah_ibadah', 'dua_tawakkul'],
  },

  // === 7. Zakah, Sadaqah & Infaq ===
  {
    id: 'muslim-2588',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2588',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه عن رسول الله ﷺ قال:',
    matn: 'مَا نَقَصَتْ صَدَقَةٌ مِنْ مَالٍ، وَمَا زَادَ اللهُ عَبْدًا بِعَفْوٍ إِلَّا عِزًّا، وَمَا تَوَاضَعَ أَحَدٌ لِلَّهِ إِلَّا رَفَعَهُ اللهُ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'استحباب العفو والتواضع والصدقة',
    themes: ['zakah_sadaqah_infaq', 'akhlaq_sidq_amanah'],
  },
  {
    id: 'muttafaq-1410',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '1410 / 1014',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'مَنْ تَصَدَّقَ بِعَدْلِ تَمْرَةٍ مِنْ كَسْبٍ طَيِّبٍ، وَلَا يَقْبَلُ اللهُ إِلَّا الطَّيِّبَ، فَإِنَّ اللهَ يَتَقَبَّلُهَا بِيَمِينِهِ ثُمَّ يُرَبِّيهَا لِصَاحِبِهِ كَمَا يُرَبِّي أَحَدُكُمْ فَلُوَّهُ حَتَّى تَكُونَ مِثْلَ الجَبَلِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الصدقة من كسب طيب',
    directVerses: ['2:261', '2:276'],
    themes: ['zakah_sadaqah_infaq', 'rizq_dunya'],
  },

  // === 8. Sabr & Trials ===
  {
    id: 'muslim-2999',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2999',
    narrator: 'صهيب الرومي رضي الله عنه',
    intro: 'عن صهيب رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'عَجَبًا لِأَمْرِ المُؤْمِنِ، إِنَّ أَمْرَهُ كُلَّهُ خَيْرٌ، وَلَيْسَ ذَاكَ لِأَحَدٍ إِلَّا لِلْمُؤْمِنِ؛ إِنْ أَصَابَتْهُ سَرَّاءُ شَكَرَ فَكَانَ خَيْرًا لَهُ، وَإِنْ أَصَابَتْهُ ضَرَّاءُ صَبَرَ فَكَانَ خَيْرًا لَهُ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'المؤمن أمره كله خير بين الشكر والصبر',
    directVerses: ['2:153', '2:155', '2:156', '94:5', '94:6'],
    themes: ['sabr_ibtila', 'hamd_shukr_dhikr', 'tawhid_iman'],
  },
  {
    id: 'muttafaq-5641',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '5641 / 2573',
    narrator: 'أبو سعيد الخدري وأبو هريرة رضي الله عنهما',
    intro: 'عن أبي سعيد الخدري وعن أبي هريرة رضي الله عنهما عن النبي ﷺ قال:',
    matn: 'مَا يُصِيبُ المُسْلِمَ مِنْ نَصَبٍ وَلَا وَصَبٍ وَلَا هَمٍّ وَلَا حُزْنٍ وَلَا أَذًى وَلَا غَمٍّ، حَتَّى الشَّوْكَةِ يُشَاكُهَا، إِلَّا كَفَّرَ اللهُ بِهَا مِنْ خَطَايَاهُ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما جاء في كفارة المرض والهم بالصبر',
    directVerses: ['2:153', '2:155', '94:5', '94:6'],
    themes: ['sabr_ibtila', 'tawbah_maghfirah_rahmah'],
  },
  {
    id: 'muttafaq-1469',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '1469 / 1053',
    narrator: 'أبو سعيد الخدري رضي الله عنه',
    intro: 'عن أبي سعيد الخدري رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'وَمَنْ يَسْتَعْفِفْ يُعِفَّهُ اللهُ، وَمَنْ يَسْتَغْنِ يُغْنِهِ اللهُ، وَمَنْ يَتَصَبَّرْ يُصَبِّرْهُ اللهُ، وَمَا أُعْطِيَ أَحَدٌ عَطَاءً خَيْرًا وَأَوْسَعَ مِنَ الصَّبْرِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الاستعفاف والصبر',
    directVerses: ['2:153', '3:200', '39:10'],
    themes: ['sabr_ibtila', 'rizq_dunya'],
  },

  // === 9. Tawbah, Maghfirah & Rahmah ===
  {
    id: 'muslim-2759',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2759',
    narrator: 'أبو موسى الأشعري رضي الله عنه',
    intro: 'عن أبي موسى رضي الله عنه عن النبي ﷺ قال:',
    matn: 'إِنَّ اللهَ عَزَّ وَجَلَّ يَبْسُطُ يَدَهُ بِاللَّيْلِ لِيَتُوبَ مُسِيءُ النَّهَارِ، وَيَبْسُطُ يَدَهُ بِالنَّهَارِ لِيَتُوبَ مُسِيءُ اللَّيْلِ، حَتَّى تَطْلُعَ الشَّمْسُ مِنْ مَغْرِبِهَا.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'قبول التوبة من الذنوب',
    directVerses: ['39:53', '66:8'],
    themes: ['tawbah_maghfirah_rahmah'],
  },
  {
    id: 'tirmidhi-3540',
    name: 'جامع الترمذي',
    collection: 'tirmidhi',
    hadithNumber: '3540',
    narrator: 'أنس بن مالك رضي الله عنه',
    intro: 'عن أنس بن مالك رضي الله عنه قال: سمعت رسول الله ﷺ يقول: «قَالَ اللهُ تَبَارَكَ وَتَعَالَى:',
    matn: 'يَا ابْنَ آدَمَ إِنَّكَ مَا دَعَوْتَنِي وَرَجَوْتَنِي غَفَرْتُ لَكَ عَلَى مَا كَانَ فِيكَ وَلَا أُبَالِي، يَا ابْنَ آدَمَ لَوْ بَلَغَتْ ذُنُوبُكَ عَنَانَ السَّمَاءِ ثُمَّ اسْتَغْفَرْتَنِي غَفَرْتُ لَكَ وَلَا أُبَالِي.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'في فضل التوبة والاستغفار',
    directVerses: ['39:53', '4:110'],
    themes: ['tawbah_maghfirah_rahmah', 'dua_tawakkul'],
  },
  {
    id: 'muttafaq-3194',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '3194 / 2751',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'لَمَّا قَضَى اللهُ الخَلْقَ كَتَبَ فِي كِتَابِهِ فَهُوَ عِنْدَهُ فَوْقَ العَرْشِ: إِنَّ رَحْمَتِي غَلَبَتْ غَضَبِي.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'في سعة رحمة الله تعالى',
    directVerses: ['7:156', '6:12', '6:54'],
    themes: ['tawbah_maghfirah_rahmah', 'rizq_dunya'],
  },

  // === 10. Dua & Tawakkul ===
  {
    id: 'tirmidhi-3372',
    name: 'جامع الترمذي وسنن أبي داود',
    collection: 'tirmidhi',
    hadithNumber: '3372',
    narrator: 'النعمان بن بشير رضي الله عنهما',
    intro: 'عن النعمان بن بشير رضي الله عنهما عن النبي ﷺ قال:',
    matn: 'الدُّعَاءُ هُوَ العِبَادَةُ. ثُمَّ قَرَأَ: ﴿وَقَالَ رَبُّكُمُ ادْعُونِي أَسْتَجِبْ لَكُمْ﴾.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما جاء في فضل الدعاء',
    directVerses: ['40:60', '2:186'],
    themes: ['dua_tawakkul', 'salah_ibadah'],
  },
  {
    id: 'tirmidhi-2344',
    name: 'جامع الترمذي وسنن ابن ماجه',
    collection: 'tirmidhi',
    hadithNumber: '2344',
    narrator: 'عمر بن الخطاب رضي الله عنه',
    intro: 'عن عمر بن الخطاب رضي الله عنه قال: سمعت رسول الله ﷺ يقول:',
    matn: 'لَوْ أَنَّكُمْ تَتَوَكَّلُونَ عَلَى اللهِ حَقَّ تَوَكُّلِهِ لَرَزَقَكُمْ كَمَا يَرْزُقُ الطَّيْرَ؛ تَغْدُو خِمَاصًا وَتَرُوحُ بِطَانًا.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'في التوكل على الله',
    directVerses: ['65:3', '3:159', '3:173'],
    themes: ['dua_tawakkul', 'rizq_dunya'],
  },
  {
    id: 'tirmidhi-2516',
    name: 'جامع الترمذي',
    collection: 'tirmidhi',
    hadithNumber: '2516',
    narrator: 'عبد الله بن عباس رضي الله عنهما',
    intro: 'عن ابن عباس رضي الله عنهما قال: كنت خلف رسول الله ﷺ يومًا فقال:',
    matn: 'يَا غُلَامُ إِنِّي أُعَلِّمُكَ كَلِمَاتٍ: احْفَظِ اللهَ يَحْفَظْكَ، احْفَظِ اللهَ تَجِدْهُ تُجَاهَكَ، إِذَا سَأَلْتَ فَاسْأَلِ اللهَ، وَإِذَا اسْتَعَنْتَ فَاسْتَعِنْ بِاللهِ.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'احفظ الله يحفظك',
    themes: ['dua_tawakkul', 'tawhid_iman', 'taqwa_ikhlas_amal'],
  },

  // === 11. Quran, Tilawah & Ilm ===
  {
    id: 'bukhari-5027',
    name: 'صحيح البخاري',
    collection: 'bukhari',
    hadithNumber: '5027',
    narrator: 'عثمان بن عفان رضي الله عنه',
    intro: 'عن عثمان بن عفان رضي الله عنه عن النبي ﷺ قال:',
    matn: 'خَيْرُكُمْ مَنْ تَعَلَّمَ القُرْآنَ وَعَلَّمَهُ.',
    grades: [{ graded_by: 'الإمام البخاري', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'خيركم من تعلم القرآن وعلمه',
    themes: ['quran_tilawah_ilm'],
  },
  {
    id: 'tirmidhi-2910',
    name: 'جامع الترمذي',
    collection: 'tirmidhi',
    hadithNumber: '2910',
    narrator: 'عبد الله بن مسعود رضي الله عنه',
    intro: 'عن عبد الله بن مسعود رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللهِ فَلَهُ بِهِ حَسَنَةٌ، وَالحَسَنَةُ بِعَشْرِ أَمْثَالِهَا، لَا أَقُولُ الم حَرْفٌ، وَلَكِنْ أَلِفٌ حَرْفٌ وَلَامٌ حَرْفٌ وَمِيمٌ حَرْفٌ.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فيمن قرأ حرفًا من القرآن',
    directVerses: ['2:1', '3:1', '35:29'],
    themes: ['quran_tilawah_ilm'],
  },
  {
    id: 'muslim-2699',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2699',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'وَمَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللهُ لَهُ بِهِ طَرِيقًا إِلَى الجَنَّةِ، وَمَا اجْتَمَعَ قَوْمٌ فِي بَيْتٍ مِنْ بُيُوتِ اللهِ يَتْلُونَ كِتَابَ اللهِ وَيَتَدَارَسُونَهُ بَيْنَهُمْ إِلَّا نَزَلَتْ عَلَيْهِمُ السَّكِينَةُ، وَغَشِيَتْهُمُ الرَّحْمَةُ، وَحَفَّتْهُمُ المَلَائِكَةُ، وَذَكَرَهُمُ اللهُ فِيمَنْ عِنْدَهُ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل الاجتماع على تلاوة القرآن وعلى الذكر',
    themes: ['quran_tilawah_ilm', 'jannah_nar_akhirah', 'hamd_shukr_dhikr'],
  },

  // === 12. Birr al-Walidayn & Silat al-Rahim ===
  {
    id: 'muttafaq-5971',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '5971 / 2548',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: جاء رجل إلى رسول الله ﷺ فقال: يا رسول الله، من أحق الناس بحسن صحابتي؟ قال:',
    matn: 'أُمُّكَ. قَالَ: ثُمَّ مَنْ؟ قَالَ: ثُمَّ أُمُّكَ. قَالَ: ثُمَّ مَنْ؟ قَالَ: ثُمَّ أُمُّكَ. قَالَ: ثُمَّ مَنْ؟ قَالَ: ثُمَّ أَبُوكَ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'بر الوالدين وأيهما أحق به',
    directVerses: ['17:23', '17:24', '31:14', '46:15'],
    themes: ['birr_walidayn_silah'],
  },
  {
    id: 'muttafaq-5986',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '5986 / 2557',
    narrator: 'أنس بن مالك رضي الله عنه',
    intro: 'عن أنس بن مالك رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'مَنْ أَحَبَّ أَنْ يُبْسَطَ لَهُ فِي رِزْقِهِ، وَيُنْسَأَ لَهُ فِي أَثَرِهِ، فَلْيَصِلْ رَحِمَهُ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'من بسط له في الرزق بصلة الرحم',
    themes: ['birr_walidayn_silah', 'rizq_dunya'],
  },

  // === 13. Akhlaq, Sidq & Amanah ===
  {
    id: 'muttafaq-6094',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '6094 / 2607',
    narrator: 'عبد الله بن مسعود رضي الله عنه',
    intro: 'عن عبد الله بن مسعود رضي الله عنه عن النبي ﷺ قال:',
    matn: 'إِنَّ الصِّدْقَ يَهْدِي إِلَى البِرِّ، وَإِنَّ البِرَّ يَهْدِي إِلَى الجَنَّةِ، وَإِنَّ الرَّجُلَ لَيَصْدُقُ حَتَّى يَكُونَ صِدِّيقًا، وَإِنَّ الكَذِبَ يَهْدِي إِلَى الفُجُورِ، وَإِنَّ الفُجُورَ يَهْدِي إِلَى النَّارِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الصدق يهدي إلى البر',
    directVerses: ['9:119'],
    themes: ['akhlaq_sidq_amanah', 'jannah_nar_akhirah'],
  },
  {
    id: 'tirmidhi-1987',
    name: 'جامع الترمذي',
    collection: 'tirmidhi',
    hadithNumber: '1987',
    narrator: 'أبو ذر ومعاذ بن جبل رضي الله عنهما',
    intro: 'عن أبي ذر رضي الله عنه قال: قال لي رسول الله ﷺ:',
    matn: 'اتَّقِ اللهَ حَيْثُمَا كُنْتَ، وَأَتْبِعِ السَّيِّئَةَ الحَسَنَةَ تَمْحُهَا، وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما جاء في معاشرة الناس وحسن الخلق',
    themes: ['taqwa_ikhlas_amal', 'akhlaq_sidq_amanah', 'tawbah_maghfirah_rahmah'],
  },
  {
    id: 'tirmidhi-2002',
    name: 'جامع الترمذي وسنن أبي داود',
    collection: 'tirmidhi',
    hadithNumber: '2002',
    narrator: 'أبو الدرداء رضي الله عنه',
    intro: 'عن أبي الدرداء رضي الله عنه أن النبي ﷺ قال:',
    matn: 'مَا مِنْ شَيْءٍ أَثْقَلُ فِي مِيزَانِ المُؤْمِنِ يَوْمَ القِيَامَةِ مِنْ خُلُقٍ حَسَنٍ.',
    grades: [{ graded_by: 'الإمام الترمذي والألباني', grade: 'حسن صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'ما جاء في حسن الخلق',
    themes: ['akhlaq_sidq_amanah', 'jannah_nar_akhirah'],
  },

  // === 14. Jannah, Nar & Akhirah ===
  {
    id: 'muttafaq-3244',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '3244 / 2824',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ: «قَالَ اللهُ تَعَالَى:',
    matn: 'أَعْدَدْتُ لِعِبَادِي الصَّالِحِينَ مَا لَا عَيْنٌ رَأَتْ، وَلَا أُذُنٌ سَمِعَتْ، وَلَا خَطَرَ عَلَى قَلْبِ بَشَرٍ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'صفة الجنة ونعيم أهلها',
    directVerses: ['32:17'],
    themes: ['jannah_nar_akhirah', 'taqwa_ikhlas_amal'],
  },
  {
    id: 'muttafaq-6487',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '6487 / 2822',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'حُجِبَتِ النَّارُ بِالشَّهَوَاتِ، وَحُجِبَتِ الجَنَّةُ بِالمَكَارِهِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'حجبت الجنة بالمكاره',
    themes: ['jannah_nar_akhirah', 'sabr_ibtila'],
  },

  // === 15. Taqwa, Ikhlas & Good Deeds ===
  {
    id: 'muttafaq-1',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '1 / 1907',
    narrator: 'عمر بن الخطاب رضي الله عنه',
    intro: 'عن عمر بن الخطاب رضي الله عنه قال: سمعت رسول الله ﷺ يقول:',
    matn: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى، فَمَنْ كَانَتْ هِجْرَتُهُ إِلَى اللهِ وَرَسُولِهِ فَهِجْرَتُهُ إِلَى اللهِ وَرَسُولِهِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الإخلاص وإحضار النية في جميع الأعمال',
    directVerses: ['98:5'],
    themes: ['taqwa_ikhlas_amal', 'tawhid_iman'],
  },
  {
    id: 'muslim-2564',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2564',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'إِنَّ اللهَ لَا يَنْظُرُ إِلَى صُوَرِكُمْ وَأَمْوَالِكُمْ، وَلَكِنْ يَنْظُرُ إِلَى قُلُوبِكُمْ وَأَعْمَالِكُمْ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'تحريم ظلم المسلم والنظر إلى القلوب والأعمال',
    themes: ['taqwa_ikhlas_amal', 'tawhid_iman'],
  },

  // === 16. Siyam & Hajj ===
  {
    id: 'muttafaq-1901',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '1901 / 760',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'مَنْ صَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'صوم رمضان احتسابًا من الإيمان',
    directVerses: ['2:183', '2:185'],
    themes: ['siyam_hajj', 'tawbah_maghfirah_rahmah'],
  },
  {
    id: 'muttafaq-1773',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '1773 / 1349',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'العُمْرَةُ إِلَى العُمْرَةِ كَفَّارَةٌ لِمَا بَيْنَهُمَا، وَالحَجُّ المَبْرُورُ لَيْسَ لَهُ جَزَاءٌ إِلَّا الجَنَّةُ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'فضل الحج والعمرة',
    directVerses: ['2:196', '2:197', '3:97'],
    themes: ['siyam_hajj', 'jannah_nar_akhirah'],
  },

  // === 17. Adl & Zulm ===
  {
    id: 'muslim-2577',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2577',
    narrator: 'أبو ذر الغفاري رضي الله عنه',
    intro: 'عن أبي ذر رضي الله عنه عن النبي ﷺ فيما روى عن الله تبارك وتعالى أنه قال:',
    matn: 'يَا عِبَادِي إِنِّي حَرَّمْتُ الظُّلْمَ عَلَى نَفْسِي وَجَعَلْتُهُ بَيْنَكُمْ مُحَرَّمًا فَلَا تَظَالَمُوا.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'تحريم الظلم',
    themes: ['adl_zulm_qist', 'akhlaq_sidq_amanah'],
  },
  {
    id: 'muttafaq-2447',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '2447 / 2579',
    narrator: 'عبد الله بن عمر رضي الله عنهما',
    intro: 'عن عبد الله بن عمر رضي الله عنهما عن النبي ﷺ قال:',
    matn: 'الظُّلْمُ ظُلُمَاتٌ يَوْمَ القِيَامَةِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الظلم ظلمات يوم القيامة',
    themes: ['adl_zulm_qist', 'jannah_nar_akhirah'],
  },

  // === 18. Prophets, Following the Messenger & Salawat ===
  {
    id: 'muslim-408',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '408',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'مَنْ صَلَّى عَلَيَّ وَاحِدَةً صَلَّى اللهُ عَلَيْهِ عَشْرًا.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الصلاة على النبي ﷺ',
    directVerses: ['33:56'],
    themes: ['anbiya_risalah', 'hamd_shukr_dhikr'],
  },
  {
    id: 'bukhari-7280',
    name: 'صحيح البخاري',
    collection: 'bukhari',
    hadithNumber: '7280',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:',
    matn: 'كُلُّ أُمَّتِي يَدْخُلُونَ الجَنَّةَ إِلَّا مَنْ أَبَى. قَالُوا: يَا رَسُولَ اللهِ وَمَنْ يَأْبَى؟ قَالَ: مَنْ أَطَاعَنِي دَخَلَ الجَنَّةَ، وَمَنْ عَصَانِي فَقَدْ أَبَى.',
    grades: [{ graded_by: 'الإمام البخاري', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الاقتداء بسنن رسول الله ﷺ',
    directVerses: ['3:31', '4:80'],
    themes: ['anbiya_risalah', 'jannah_nar_akhirah'],
  },

  // === 19. Rizq & Dunya ===
  {
    id: 'muttafaq-6446',
    name: 'متفق عليه (البخاري ومسلم)',
    collection: 'muttafaq',
    hadithNumber: '6446 / 1051',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه عن النبي ﷺ قال:',
    matn: 'لَيْسَ الغِنَى عَنْ كَثْرَةِ العَرَضِ، وَلَكِنَّ الغِنَى غِنَى النَّفْسِ.',
    grades: [{ graded_by: 'البخاري ومسلم', grade: 'متفق عليه' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الغنى غنى النفس',
    themes: ['rizq_dunya', 'sabr_ibtila'],
  },
  {
    id: 'muslim-2956',
    name: 'صحيح مسلم',
    collection: 'muslim',
    hadithNumber: '2956',
    narrator: 'أبو هريرة رضي الله عنه',
    intro: 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:',
    matn: 'الدُّنْيَا سِجْنُ المُؤْمِنِ وَجَنَّةُ الكَافِرِ.',
    grades: [{ graded_by: 'الإمام مسلم', grade: 'صحيح' }],
    authenticityBasis: 'explicit_grade',
    chapterTitle: 'الزهد والرقائق',
    themes: ['rizq_dunya', 'jannah_nar_akhirah'],
  },
];

/**
 * Infers deterministic Quranic themes from verified ayah text without any LLM.
 */
export function detectAyahThemes(ayahText?: string): string[] {
  if (!ayahText || typeof ayahText !== 'string') return [];
  const normalized = normalizeArabicForHadithMatch(ayahText);
  if (!normalized) return [];

  const scoredThemes: Array<{ theme: string; hits: number }> = [];
  for (const [theme, keywords] of Object.entries(THEME_KEYWORDS)) {
    let hits = 0;
    for (const keyword of keywords) {
      if (normalized.includes(keyword)) hits += 1;
    }
    if (hits > 0) scoredThemes.push({ theme, hits });
  }
  scoredThemes.sort((a, b) => b.hits - a.hits);
  return scoredThemes.map(item => item.theme);
}

function toMatchedRecord(record: CuratedHadithRecord, matchType: HadithMatchType): MatchedCuratedHadith {
  return {
    name: record.name,
    collection: record.collection,
    hadithNumber: record.hadithNumber,
    intro: record.intro,
    matn: record.matn,
    narrator: record.narrator,
    body: `${record.intro} «${record.matn}»`,
    grades: record.grades,
    authenticityBasis: record.authenticityBasis,
    ...(record.chapterTitle ? { chapterTitle: record.chapterTitle } : {}),
    matchType,
    sourceLabel: 'المكتبة الحديثية الموثقة (كتب السنة المعتمدة)',
  };
}

/**
 * Selects 2 to 5 (max capped at 5) focused, authentic verified hadiths for any ayah:
 * 1) Direct ayah citations first (`direct_ayah`)
 * 2) Direct surah virtue/context hadiths (`direct_ayah`)
 * 3) Closely related thematic meaning hadiths (`thematic_meaning`)
 * 4) If an ayah has rare vocabulary without direct keyword overlap, returns 2-3
 *    high-benefit authentic Quran/reflection hadiths rather than failing with an error.
 */
export function findVerifiedThematicHadiths(
  surahNumber: number,
  ayahNumber: number,
  ayahText?: string,
  maxCount = 4
): MatchedCuratedHadith[] {
  const safeLimit = Math.max(1, Math.min(5, Math.floor(maxCount)));
  const verseKey = `${surahNumber}:${ayahNumber}`;
  const detectedThemes = detectAyahThemes(ayahText);
  const themeWeight = new Map<string, number>();
  detectedThemes.forEach((theme, index) => {
    themeWeight.set(theme, Math.max(10, 40 - index * 8));
  });

  const ranked: Array<{ record: CuratedHadithRecord; score: number; matchType: HadithMatchType }> = [];

  for (const record of VERIFIED_THEMATIC_HADITHS) {
    // Enforce grading contract defensively
    const hasAccepted = record.grades.some(g => isAcceptedHadithGrade(g.grade));
    if (!hasAccepted) continue;

    let score = 0;
    let matchType: HadithMatchType = 'thematic_meaning';

    if (record.directVerses?.includes(verseKey)) {
      score += 120;
      matchType = 'direct_ayah';
    } else if (record.directSurahs?.includes(surahNumber)) {
      score += 75;
      matchType = 'direct_ayah';
    }

    for (const theme of record.themes) {
      const weight = themeWeight.get(theme);
      if (weight) score += weight;
    }

    if (score > 0) {
      ranked.push({ record, score, matchType });
    }
  }

  ranked.sort((a, b) => b.score - a.score);
  const selected = ranked.slice(0, safeLimit).map(item => toMatchedRecord(item.record, item.matchType));

  // Guarantee at least 2 high-value authentic hadiths when no keyword matched directly
  if (selected.length < 2) {
    const fallbackIds = ['bukhari-5027', 'tirmidhi-2910', 'muslim-2699'];
    const existingKeys = new Set(selected.map(item => `${item.collection}:${item.hadithNumber}`));
    for (const id of fallbackIds) {
      if (selected.length >= Math.min(3, safeLimit)) break;
      const found = VERIFIED_THEMATIC_HADITHS.find(item => item.id === id);
      if (!found) continue;
      const key = `${found.collection}:${found.hadithNumber}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      selected.push(toMatchedRecord(found, 'thematic_meaning'));
    }
  }

  return selected.slice(0, safeLimit);
}
