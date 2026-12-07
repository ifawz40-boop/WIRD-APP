const [metadata, tafsir, ruqyah, quranAudio, hadithReferences, youtubePlaylist, seerahTts, firebaseInit, advisor] = await Promise.all([
  import('../src/data/quranMeta.ts'),
  import('../api/tafsir.ts'),
  import('../api/ruqyah.ts'),
  import('../api/quran-audio.ts'),
  import('../api/hadith-references.ts'),
  import('../api/youtube-playlist.ts'),
  import('../api/seerah-tts.ts'),
  import('../api/firebase-init.ts'),
  import('../api/advisor.ts')
]);

if (metadata.ALL_SURAHS.length !== 114) {
  throw new Error(`Expected 114 Quran surahs, received ${metadata.ALL_SURAHS.length}`);
}

for (const [name, route] of Object.entries({ tafsir, ruqyah, quranAudio, hadithReferences, youtubePlaylist, seerahTts, firebaseInit, advisor })) {
  if (typeof route.default !== 'function') {
    throw new Error(`Expected ${name} route to export a handler`);
  }
}

async function request(route, query, options = {}) {
  const response = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) { this.headers[name] = value; },
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; }
  };
  await route.default(
    {
      method: options.method || 'GET',
      url: options.url || '',
      query,
      body: options.body,
      headers: options.headers || {},
      ip: '127.0.0.1',
    },
    response
  );
  return response;
}

for (const [name, response] of [
  ['tafsir', await request(tafsir, { surah: '0', ayah: '0' })],
  ['ruqyah', await request(ruqyah, { type: 'unsupported' })],
  ['quran audio', await request(quranAudio, { type: 'ayah', reciter: 'invalid', ayah: '0' })],
  ['hadith references', await request(hadithReferences, { surah: '0', ayah: '0' })],
  ['youtube playlist', await request(youtubePlaylist, { list: '../invalid' })],
  ['seerah tts', await request(seerahTts, { text: '' })],
  ['advisor chat invalid', await request(advisor, { route: 'chat' }, { method: 'POST', url: '/api/advisor', body: {} })],
  ['advisor recitation invalid', await request(advisor, { route: 'recitation' }, { method: 'POST', url: '/api/advisor', body: { surahNumber: 0 } })]
]) {
  if (response.statusCode !== 400) {
    throw new Error(`Expected ${name} route to return HTTP 400 for invalid input, received ${response.statusCode}`);
  }
}

const advisorStatus = await request(advisor, { route: 'status' }, { method: 'GET', url: '/api/advisor?route=status' });
if (advisorStatus.statusCode !== 200 || typeof advisorStatus.body?.available !== 'boolean') {
  throw new Error(`Expected advisor status route to return HTTP 200 with boolean available flag, received ${advisorStatus.statusCode}`);
}

console.log('Native Node imports and invalid-input responses passed for all metadata-backed & advisor API routes.');
