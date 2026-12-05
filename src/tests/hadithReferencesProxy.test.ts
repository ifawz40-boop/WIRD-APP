import hadithReferencesHandler, { __testing } from '../../api/hadith-references';
import {
  findVerifiedThematicHadiths,
  isAcceptedHadithGrade
} from '../data/verifiedThematicHadiths';
import { splitHadithSanadAndMatn } from '../utils/hadithSanitizer';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function mockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null,
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(value: unknown) {
      this.body = value;
      return this;
    }
  };
  return res;
}

export async function runHadithReferencesProxyTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;
  const test = async (name: string, callback: () => void | Promise<void>) => {
    try {
      await callback();
      passed++;
      console.log(`  ✅ ${name}`);
    } catch (error) {
      failed++;
      console.error(`  ❌ ${name}:`, error);
    }
  };

  const beforeId = process.env.QF_CLIENT_ID;
  const beforeSecret = process.env.QF_CLIENT_SECRET;
  const beforeScope = process.env.QF_CONTENT_SCOPE;
  const beforeEnv = process.env.QF_ENV;

  try {
    await test('hadith proxy rejects invalid coordinates before upstream access', async () => {
      let called = false;
      const res = mockResponse();
      await hadithReferencesHandler(
        { method: 'GET', query: { surah: '41', ayah: '55' }, headers: { 'x-forwarded-for': '198.51.100.201' } },
        res,
        {
          fetch: async () => {
            called = true;
            return new Response('{}');
          }
        }
      );
      assert(res.statusCode === 400 && !called, 'invalid coordinates should stop before upstream');
    });

    await test('hadith proxy returns 2-5 verified classical/thematic hadiths when QF credentials are absent', async () => {
      delete process.env.QF_CLIENT_ID;
      delete process.env.QF_CLIENT_SECRET;
      const res = mockResponse();
      await hadithReferencesHandler(
        { method: 'GET', query: { surah: '2', ayah: '255' }, headers: { 'x-forwarded-for': '198.51.100.202' } },
        res,
        { fetch: async () => new Response('{}'), enableLiveHadeethEnc: false }
      );
      assert(res.statusCode === 200, 'missing QF secrets should serve verified classical hadiths instead of 503');
      assert(res.body.verseKey === '2:255', 'response must preserve verseKey');
      assert(
        Array.isArray(res.body.hadiths) && res.body.hadiths.length >= 2 && res.body.hadiths.length <= 5,
        'response must return between 2 and 5 verified hadiths'
      );
      assert(
        res.body.hadiths.every((item: any) => item.grades.some((g: any) => isAcceptedHadithGrade(g.grade))),
        'every returned hadith must carry an explicit accepted scholarly grade'
      );
    });

    await test('hadith rate limiting ignores spoofed forwarded-for headers', async () => {
      delete process.env.QF_CLIENT_ID;
      delete process.env.QF_CLIENT_SECRET;
      for (let index = 0; index < 26; index++) {
        const res = mockResponse();
        await hadithReferencesHandler(
          {
            method: 'GET',
            query: { surah: '41', ayah: '7' },
            headers: { 'x-forwarded-for': `198.51.100.${index}` },
            socket: { remoteAddress: '192.0.2.254' }
          },
          res,
          { fetch: async () => new Response('{}'), enableLiveHadeethEnc: false }
        );
        if (index < 25) assert(res.statusCode === 200, 'first 25 requests should succeed');
        else assert(res.statusCode === 429, 'spoofed x-forwarded-for values must not evade throttling');
      }
    });

    await test('hadith HTML is converted to clean safe Arabic text', async () => {
      const clean = __testing.normalizeHadithBody(
        '<p>قال النبي <strong>ﷺ</strong></p><p>خيرٌ &amp; بركة &#x627;</p><script>alert(1)</script><a href="javascript:alert(2)">نص</a>'
      );
      assert(
        clean === 'قال النبي ﷺ\nخيرٌ & بركة ا\nنص',
        'HTML structure, entities and unsafe blocks must be normalized without losing Arabic text'
      );
      assert(!clean.includes('<') && !clean.includes('alert') && !clean.includes('javascript:'), 'HTML tags and executable content must never reach the UI');
    });

    await test('grade filter accepts Sahih, Muttafaq, and Hasan while strictly rejecting Daif and Mawdu', async () => {
      for (const accepted of ['صحيح', 'متفق عليه', 'حسن', 'حسن صحيح', 'صحيح لغيره', 'حسن لغيره', 'Sahih', 'Hasan', 'Hasan Sahih']) {
        assert(isAcceptedHadithGrade(accepted), `expected grade "${accepted}" to be accepted`);
      }
      for (const rejected of ['ضعيف', 'ضعيف جداً', 'موضوع', 'باطل', 'منكر', 'لا أصل له', "Da'if", 'Weak', 'Fabricated', '']) {
        assert(!isAcceptedHadithGrade(rejected), `expected grade "${rejected}" to be rejected`);
      }
    });

    await test('hadith extraction accepts Sahih and Hasan judgments while rejecting malformed envelopes and weak narrations', async () => {
      assert(__testing.extractSahihHadiths({ hadiths: [], has_more: false })?.length === 0, 'an empty valid page should remain an empty page');
      assert(__testing.extractSahihHadiths({ hadiths: [], has_more: 'false' }) === null, 'invalid pagination metadata must reject the envelope');

      const hasanRecord = {
        hadiths: [{ name: 'جامع الترمذي', collection: 'tirmidhi', hadithNumber: '2891', urn: 7, hadith: [{ lang: 'ar', body: 'متن حديث حسن', grades: [{ graded_by: 'الترمذي', grade: 'حسن' }] }] }],
        has_more: false
      };
      const extractedHasan = __testing.extractSahihHadiths(hasanRecord);
      assert(extractedHasan?.length === 1 && extractedHasan[0].grades[0].grade === 'حسن', 'explicitly graded Hasan narrations must be accepted and labeled clearly');

      const weakRecord = {
        hadiths: [{ name: 'مصدر', collection: 'sample', hadithNumber: '11', urn: 11, hadith: [{ lang: 'ar', body: 'متن ضعيف', grades: [{ graded_by: 'ناقد', grade: 'ضعيف' }] }] }],
        has_more: false
      };
      assert(__testing.extractSahihHadiths(weakRecord)?.length === 0, 'weak narrations must be strictly excluded');

      const bukhariWithoutIndividualGrade = {
        hadiths: [{ name: 'صحيح البخاري', collection: 'bukhari', hadithNumber: '8', urn: 8, hadith: [{ lang: 'ar', body: '<p>متن <strong>صحيح</strong></p><p>ﷺ</p>', grades: [] }] }],
        has_more: false
      };
      const acceptedCollection = __testing.extractSahihHadiths(bukhariWithoutIndividualGrade);
      assert(
        acceptedCollection?.length === 1 &&
        acceptedCollection[0].authenticityBasis === 'sahih_collection' &&
        acceptedCollection[0].grades.length === 0,
        'Bukhari collection authenticity must be labelled without fabricating an individual grade'
      );

      const englishGrade = { hadiths: [{ urn: 700, hadith: [{ lang: 'en', urn: 211, body: 'English', grades: [{ graded_by: 'Scholar', grade: 'Sahih' }] }] }], has_more: false };
      const arabicWithDifferentTextUrn = { hadiths: [{ name: 'مصدر', collection: 'sample', hadithNumber: '9', urn: 900, hadith: [{ lang: 'ar', urn: 111, body: 'متن عربي', grades: [] }] }], has_more: false };
      const officialPairs = { hadith_references: [{ arabic_urn: 111, english_urn: 211 }] };
      assert(__testing.extractSahihHadiths(arabicWithDifferentTextUrn, englishGrade)?.length === 0, 'different language-specific URNs must not be guessed or joined by hadith number');
      const joined = __testing.extractSahihHadiths(arabicWithDifferentTextUrn, englishGrade, officialPairs);
      assert(joined?.length === 1 && joined[0].grades.some(grade => grade.grade === 'Sahih'), 'the official Arabic-English URN pair must join the explicit Sahih judgment');
    });

    await test('HadeethEnc parser extracts intro, matn, attribution, and rejects weak grades', async () => {
      const parsed = __testing.parseHadeethEncRecord({
        id: '5907',
        hadeeth: 'عن أبي موسى الأشعري رضي الله عنه قال: «تَعَاهَدُوا هَذَا الْقُرْآنَ».',
        hadeeth_intro: 'عن أبي موسى الأشعري رضي الله عنه قال:',
        attribution: 'متفق عليه',
        grade: 'صحيح'
      });
      assert(parsed !== null && parsed.intro === 'عن أبي موسى الأشعري رضي الله عنه قال:', 'intro should be preserved separately');
      assert(parsed.matn === 'تَعَاهَدُوا هَذَا الْقُرْآنَ.', 'prophetic matn should be cleanly separated from intro');
      assert(parsed.grades[0].grade.includes('متفق عليه'), 'Muttafaq attribution should be reflected in grade label');

      const rejectedWeak = __testing.parseHadeethEncRecord({
        id: '9999',
        hadeeth: 'نص ضعيف',
        attribution: 'رواه غيرهم',
        grade: 'ضعيف'
      });
      assert(rejectedWeak === null, 'HadeethEnc parser must reject weak records');
    });

    await test('thematic matcher returns direct and semantic hadiths capped between 2 and 5', async () => {
      const kursy = findVerifiedThematicHadiths(2, 255, 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ', 5);
      assert(kursy.length >= 2 && kursy.length <= 5, 'Ayat al-Kursi should return 2-5 hadiths');
      assert(kursy[0].matchType === 'direct_ayah', 'direct ayah match must rank first');

      const sabr = findVerifiedThematicHadiths(2, 153, 'يَا أَيُّهَا الَّذِينَ آمَنُوا اسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ', 4);
      assert(sabr.length >= 2 && sabr.length <= 4, 'patience & prayer ayah should return 2-4 hadiths');

      const rareAyah = findVerifiedThematicHadiths(55, 64, 'مُدْهَامَّتَانِ', 4);
      assert(rareAyah.length >= 2 && rareAyah.length <= 4, 'rare single-word ayah should still return 2-4 relevant Quranic hadiths');
    });

    await test('splitHadithSanadAndMatn separates narrator intro from prophetic matn cleanly', async () => {
      const split1 = splitHadithSanadAndMatn('عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ: «الدعاء هو العبادة».');
      assert(split1.intro === 'عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ:', 'intro should be extracted before guillemets');
      assert(split1.matn === 'الدعاء هو العبادة.', 'matn inside guillemets should be isolated cleanly');

      const split2 = splitHadithSanadAndMatn('مَتْنُ حَدِيثٍ عَرَبِيٍّ بِالتَّشْكِيلِ');
      assert(split2.intro === null && split2.matn === 'مَتْنُ حَدِيثٍ عَرَبِيٍّ بِالتَّشْكِيلِ', 'plain matn without narrator prefix should stay intact');
    });

    await test('hadith proxy joins language-specific text URNs through official references when QF is configured', async () => {
      process.env.QF_CLIENT_ID = 'test-client';
      process.env.QF_CLIENT_SECRET = 'test-secret';
      process.env.QF_CONTENT_SCOPE = 'content.hadith.read';
      process.env.QF_ENV = 'prelive';
      __testing.clearTokenCache();
      let apiCalls = 0;
      let authHeader = '';
      const fetcher: typeof fetch = async (input, init) => {
        const url = String(input);
        if (url.endsWith('/oauth2/token')) {
          authHeader = new Headers(init?.headers).get('authorization') || '';
          return new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }), { status: 200 });
        }
        apiCalls++;
        if (url.includes('/hadith_references/by_ayah/41:7?language=ar')) {
          return new Response(
            JSON.stringify({
              hadith_references: [
                { id: 1, collection: 'bukhari', hadith_number: '1', arabic_urn: 111, english_urn: 211 },
                { id: 2, collection: 'sample', hadith_number: '2', arabic_urn: 112, english_urn: 212 }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.includes('language=en')) {
          return new Response(
            JSON.stringify({
              hadiths: [
                { urn: 922, name: 'Sahih al-Bukhari', collection: 'bukhari', hadithNumber: '1', hadith: [{ lang: 'en', urn: 211, body: 'English text', grades: [] }] },
                { urn: 933, name: 'Other source', collection: 'other', hadithNumber: '2', hadith: [{ lang: 'en', urn: 212, body: 'English text', grades: [{ graded_by: 'Verified scholar', grade: 'Sahih' }] }] }
              ],
              has_more: false
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            hadiths: [
              { name: 'صحيح البخاري', collection: 'bukhari', hadithNumber: '1', urn: 222, bookNumber: '1', hadith: [{ lang: 'ar', chapterNumber: '1', chapterTitle: 'بدء الوحي', urn: 111, body: '<p>متن <strong>صحيح</strong></p><p>ﷺ</p>', grades: [] }] },
              { name: 'مصدر آخر', collection: 'other', hadithNumber: '2', urn: 333, hadith: [{ lang: 'ar', body: 'متن آخر', urn: 112, grades: [] }] }
            ],
            has_more: false
          }),
          { status: 200 }
        );
      };
      const res = mockResponse();
      await hadithReferencesHandler(
        { method: 'GET', query: { surah: '41', ayah: '7' }, headers: { 'x-forwarded-for': '198.51.100.203' } },
        res,
        { fetch: fetcher }
      );
      assert(res.statusCode === 200 && res.body.verseKey === '41:7' && res.body.page === 1 && res.body.hasMore === false, 'success response must preserve verse coordinates and pagination');
      assert(res.body.hadiths.length === 2 && res.body.hadiths[0].body === 'متن صحيح\nﷺ' && res.body.hadiths[1].body === 'متن آخر', 'Arabic hadith text must be joined with its matching English grading record using the official URN pair');
      assert(res.body.hadiths[0].authenticityBasis === 'sahih_collection' && res.body.hadiths[1].authenticityBasis === 'explicit_grade', 'canonical collections and explicit judgments must retain distinct authenticity bases');
      assert(res.body.hadiths[0].bookNumber === '1' && res.body.hadiths[0].chapterTitle === 'بدء الوحي' && res.body.hadiths[0].chapterNumber === '1' && res.body.hadiths[0].referenceUrn === 222 && res.body.hadiths[0].urn === 111, 'top-level reference URN and Arabic hadith URN must remain distinct');
      assert(authHeader.startsWith('Basic ') && apiCalls === 3, 'backend must use client credentials and fetch references, Arabic text and English grading metadata');
      assert(!JSON.stringify(res.body).includes('test-secret') && !JSON.stringify(res.body).includes('test-token'), 'secrets and tokens must never reach the client');
    });
  } finally {
    __testing.clearTokenCache();
    if (beforeId === undefined) delete process.env.QF_CLIENT_ID;
    else process.env.QF_CLIENT_ID = beforeId;
    if (beforeSecret === undefined) delete process.env.QF_CLIENT_SECRET;
    else process.env.QF_CLIENT_SECRET = beforeSecret;
    if (beforeScope === undefined) delete process.env.QF_CONTENT_SCOPE;
    else process.env.QF_CONTENT_SCOPE = beforeScope;
    if (beforeEnv === undefined) delete process.env.QF_ENV;
    else process.env.QF_ENV = beforeEnv;
  }

  return { passed, failed };
}
