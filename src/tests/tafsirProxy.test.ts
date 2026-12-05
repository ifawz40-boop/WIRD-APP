import tafsirHandler from '../../api/tafsir';

class MockResponse {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: any = null;
  ended = false;
  setHeader(name: string, value: string) { this.headers[name] = value; return this; }
  status(code: number) { this.statusCode = code; return this; }
  json(body: any) { this.body = body; return this; }
  end() { this.ended = true; return this; }
}

export async function runTafsirProxyTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    try { await fn(); passed++; console.log('  ✅ ' + name); }
    catch (error: any) { failed++; console.error('  ❌ ' + name + ': ' + (error?.message || error)); }
  };
  const assert = (condition: boolean, message: string) => { if (!condition) throw new Error(message); };

  await test('Tafsir proxy rejects invalid coordinates without contacting upstream', async () => {
    const originalFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => { called = true; throw new Error('Unexpected upstream call'); }) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { surah: '115', ayah: '1' }, headers: { 'x-forwarded-for': '198.51.100.1' } }, res);
      assert(res.statusCode === 400 && res.body?.error === 'INVALID_QURAN_COORDINATES', 'Invalid coordinates must return HTTP 400');
      assert(!called, 'Invalid coordinates must not reach upstream');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy rejects an ayah beyond the selected Surah verse count', async () => {
    const originalFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => { called = true; throw new Error('Unexpected upstream call'); }) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { surah: '1', ayah: '8' }, headers: { 'x-forwarded-for': '198.51.100.11' } }, res);
      assert(res.statusCode === 400 && res.body?.error === 'INVALID_QURAN_COORDINATES', 'Al-Fatihah ayah 8 must be rejected');
      assert(!called, 'Invalid Surah-specific coordinates must not reach upstream');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy forwards only the fixed book and caches successful responses', async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ book: { id: 27809 }, content: [{ text: 'تفسير موثوق.' }, { text: 'تكملة المعنى.' }] }), { status: 200 });
    }) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { surah: '2', ayah: '255' }, headers: { 'x-forwarded-for': '198.51.100.2' } }, res);
      assert(res.statusCode === 200, 'Valid request must return HTTP 200');
      assert(requestedUrl.endsWith('/ayah/2/255/book/27809'), 'Proxy must use the fixed Tafsir Muyassar book ID');
      assert(res.body?.book?.id === 27809 && res.body?.content?.length === 2, 'Proxy must return validated tafsir content');
      assert(res.headers['Cache-Control'].includes('s-maxage=86400'), 'Successful content must be CDN-cacheable');
      assert(res.headers['Access-Control-Allow-Origin'] === '*', 'Read-only endpoint must provide explicit CORS response');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy converts an upstream HTML page into a JSON 502 response', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(
      '<!doctype html><html><body>Upstream maintenance</body></html>',
      { status: 200, headers: { 'Content-Type': 'text/html' } }
    )) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { surah: '5', ayah: '3' }, headers: { 'x-forwarded-for': '198.51.100.30' } }, res);
      assert(res.statusCode === 502, 'HTML upstream payload must not be accepted as Tafsir content');
      assert(res.body?.error === 'INVALID_TAFSIR_SOURCE_RESPONSE', 'HTML upstream payload must return a stable JSON error code');
      assert(res.headers['Content-Type'].includes('application/json'), 'Proxy errors must retain JSON content type');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy rejects unexpected upstream book responses', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ book: { id: 1 }, content: [{ text: 'wrong book' }] }), { status: 200 })) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { surah: '3', ayah: '7' }, headers: { 'x-forwarded-for': '198.51.100.3' } }, res);
      assert(res.statusCode === 502 && res.body?.error === 'INVALID_TAFSIR_SOURCE_RESPONSE', 'Unexpected upstream book must be rejected');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy enforces per-IP request limits', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ book: { id: 27809 }, content: [{ text: 'تفسير.' }] }), { status: 200 })) as typeof fetch;
    try {
      let lastResponse = new MockResponse();
      for (let index = 0; index < 31; index++) {
        lastResponse = new MockResponse();
        await tafsirHandler({ method: 'GET', query: { surah: '4', ayah: '1' }, headers: { 'x-forwarded-for': '198.51.100.4' } }, lastResponse);
      }
      assert(lastResponse.statusCode === 429 && lastResponse.body?.error === 'RATE_LIMITED', 'Request 31 must be rate limited');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy type=asbab rejects invalid coordinates without contacting upstream', async () => {
    const originalFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => { called = true; throw new Error('Unexpected upstream call'); }) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { type: 'asbab', surah: '2', ayah: '999' }, headers: { 'x-forwarded-for': '198.51.100.41' } }, res);
      assert(res.statusCode === 400 && res.body?.error === 'INVALID_QURAN_COORDINATES', 'Invalid Asbab coordinates must return HTTP 400');
      assert(!called, 'Invalid Asbab coordinates must not reach upstream');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy type=asbab prioritizes Al-Muharrar (460), strips HTML/script safely, and caches', async () => {
    const originalFetch = globalThis.fetch;
    const calledUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.endsWith('/ayah/2/97/asbab')) {
        return new Response(
          JSON.stringify([
            { id: 2919, name: 'أسباب نزول القرآن للواحدي' },
            { id: 460, name: 'المحرر في أسباب نزول القرآن من خلال الكتب التسعة' },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/ayah/2/97/book/460')) {
        return new Response(
          JSON.stringify({
            book: { id: 460, name: 'المحرر في أسباب نزول القرآن من خلال الكتب التسعة' },
            content: [{ text: '<p><strong>سبب النزول:</strong> سأل عبد الله بن صوريا النبي صلى الله عليه وسلم.<script>alert(1)</script><br/>فنزلت الآية.</p>' }],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL ${url}`);
    }) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { type: 'asbab', surah: '2', ayah: '97' }, headers: { 'x-forwarded-for': '198.51.100.42' } }, res);
      assert(res.statusCode === 200, 'Valid Asbab request must return HTTP 200');
      assert(res.body?.available === true, 'Asbab response must report available=true');
      assert(res.body?.book?.id === 460, 'Must prioritize book 460 over 2919');
      assert(typeof res.body?.text === 'string' && res.body.text.includes('فنزلت الآية'), 'Sanitized Arabic story text must be preserved');
      assert(!res.body.text.includes('<script') && !res.body.text.includes('alert(1)') && !res.body.text.includes('<strong>'), 'All HTML/script tags must be stripped');
      assert(res.headers['Cache-Control'].includes('s-maxage=86400'), 'Asbab responses must be cacheable');
      assert(calledUrls.length === 2, 'Should fetch asbab index and selected book');
    } finally { globalThis.fetch = originalFetch; }
  });

  await test('Tafsir proxy type=asbab returns available=false cleanly when ayah has no recorded Asbab al-Nuzul', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify([]), { status: 200 })) as typeof fetch;
    const res = new MockResponse();
    try {
      await tafsirHandler({ method: 'GET', query: { type: 'asbab', surah: '2', ayah: '5' }, headers: { 'x-forwarded-for': '198.51.100.43' } }, res);
      assert(res.statusCode === 200, 'Unavailable Asbab must return HTTP 200 cleanly');
      assert(res.body?.available === false && res.body?.verseKey === '2:5', 'Unavailable Asbab must return available=false');
    } finally { globalThis.fetch = originalFetch; }
  });

  return { passed, failed };
}