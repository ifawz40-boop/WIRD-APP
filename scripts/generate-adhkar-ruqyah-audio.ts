/**
 * Idempotent, resumable pre-generator for ALL Prophetic Adhkar & Ruqyah Dua audio files.
 *
 * Uses the exact same Gemini TTS route (`/api/seerah-tts` with `stylePreset: 'adhkar_ruqyah'`)
 * used by Seerah, compresses each verified WAV to 24 kHz mono 32 kbps MP3 via ffmpeg,
 * verifies duration with ffprobe, and writes `public/audio/adhkar/manifest.json`.
 *
 * Strict religious-content rule: ONLY non-Quranic Prophetic adhkar (`kind !== 'quran'`)
 * and Ruqyah duas (`type === 'dua'`) are synthesized. Quranic ayahs ALWAYS use authentic
 * human Qari recitations.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ADHKAR_ITEMS } from '../src/data/adhkarData';
import { RUQYAH_ITEMS } from '../src/data/ruqyahData';
import {
  BUNDLED_ADHKAR_AUDIO_DIR,
  computeDhikrAudioKey,
  normalizeDhikrAudioLookupText,
  prepareDhikrSpokenText,
  type BundledDhikrAudioManifest,
  type BundledDhikrAudioManifestEntry,
} from '../src/services/adhkarRuqyahAudioKeys';
import { concatWavBuffers, splitArabicTextInHalf } from '../src/services/seerahAudioDownloadManager';

const execFileAsync = promisify(execFile);

const TTS_ENDPOINT = process.env.WIRD_TTS_URL || 'http://127.0.0.1:3000/api/seerah-tts';
const VOICE = 'Charon';
const BITRATE_KBPS = 32;
const SAMPLE_RATE_HZ = 24000;
const OUT_DIR = path.resolve('public', 'audio', 'adhkar');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const CONCURRENCY = 1;

interface UniqueTarget {
  key: string;
  normalizedText: string;
  spokenText: string;
  sampleTitle: string;
  itemIds: string[];
}

function collectUniqueTargets(): UniqueTarget[] {
  const byKey = new Map<string, UniqueTarget>();

  const register = (id: string, title: string, text: string) => {
    const normalizedText = normalizeDhikrAudioLookupText(text);
    if (!normalizedText) return;
    const key = computeDhikrAudioKey(normalizedText);
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.itemIds.includes(id)) existing.itemIds.push(id);
      return;
    }
    byKey.set(key, {
      key,
      normalizedText,
      spokenText: prepareDhikrSpokenText(normalizedText),
      sampleTitle: title,
      itemIds: [id],
    });
  };

  for (const item of ADHKAR_ITEMS) {
    if (item.kind !== 'quran') {
      register(`adhkar:${item.id}`, item.title, item.text);
    }
  }
  for (const item of RUQYAH_ITEMS) {
    if (item.type === 'dua') {
      register(`ruqyah:${item.id}`, item.title, item.text);
    }
  }

  return Array.from(byKey.values());
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

let adaptiveMinIntervalMs = 2_400;
let lastRequestStartMs = 0;

async function waitForRpmSlot(): Promise<void> {
  const elapsed = Date.now() - lastRequestStartMs;
  if (lastRequestStartMs > 0 && elapsed < adaptiveMinIntervalMs) {
    await sleep(adaptiveMinIntervalMs - elapsed);
  }
  lastRequestStartMs = Date.now();
}

async function probeMp3DurationSec(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const parsed = Number.parseFloat(stdout.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

async function fetchWavBuffer(text: string): Promise<ArrayBuffer> {
  let lastError = 'Unknown TTS error';
  for (let attempt = 1; attempt <= 10; attempt++) {
    await waitForRpmSlot();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35_000);
    try {
      const res = await fetch(TTS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: VOICE,
          stylePreset: 'adhkar_ruqyah',
        }),
        signal: controller.signal,
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const buf = await res.arrayBuffer();
        if (contentType.startsWith('audio/') && buf.byteLength >= 1024) {
          return buf;
        }
        lastError = `Invalid audio response (${contentType}, ${buf.byteLength} bytes)`;
      } else if (res.status === 429) {
        const retryHeader = Number(res.headers.get('retry-after') || '0');
        let waitSec = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 20;
        try {
          const payload = (await res.json()) as { retryAfterSeconds?: number };
          if (typeof payload.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0) {
            waitSec = Math.max(waitSec, payload.retryAfterSeconds);
          }
        } catch {
          // ignore
        }
        // Smoothly step up pacing so we stay cleanly underneath upstream RPM without wasting requests
        adaptiveMinIntervalMs = Math.min(7_000, Math.max(adaptiveMinIntervalMs + 1_200, 6_200));
        lastError = `HTTP 429 (waiting ${waitSec}s, pacing=${adaptiveMinIntervalMs}ms)`;
        console.log(`[WIRD Audio Gen] Rate-limited (429), sleeping ${waitSec + 1}s and pacing at ${adaptiveMinIntervalMs}ms...`);
        await sleep((waitSec + 1) * 1000);
        continue;
      } else {
        lastError = `HTTP ${res.status}`;
      }
    } catch (err: any) {
      lastError = err?.name === 'AbortError' ? 'TIMEOUT' : err?.message || 'NETWORK';
    } finally {
      clearTimeout(timer);
    }

    await sleep(Math.min(10_000, attempt * 2_000));
  }
  throw new Error(lastError);
}

async function synthesizeWithSplitFallback(spokenText: string): Promise<ArrayBuffer> {
  try {
    return await fetchWavBuffer(spokenText);
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('429')) throw err;
    const halves = splitArabicTextInHalf(spokenText);
    if (!halves) throw err;
    const first = await fetchWavBuffer(halves[0]);
    const second = await fetchWavBuffer(halves[1]);
    return concatWavBuffers([first, second]);
  }
}

async function transcodeWavToMp3(wavBuffer: ArrayBuffer, outMp3Path: string): Promise<void> {
  const tmpWav = path.join(
    os.tmpdir(),
    `wird-dhikr-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`
  );
  const tmpMp3 = `${outMp3Path}.tmp.mp3`;
  try {
    fs.writeFileSync(tmpWav, Buffer.from(wavBuffer));
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      tmpWav,
      '-ac',
      '1',
      '-ar',
      String(SAMPLE_RATE_HZ),
      '-codec:a',
      'libmp3lame',
      '-b:a',
      `${BITRATE_KBPS}k`,
      '-loglevel',
      'error',
      tmpMp3,
    ]);
    const dur = await probeMp3DurationSec(tmpMp3);
    if (dur < 0.35) {
      throw new Error(`Transcoded MP3 too short (${dur}s)`);
    }
    fs.renameSync(tmpMp3, outMp3Path);
  } finally {
    try { fs.unlinkSync(tmpWav); } catch { /* ignore */ }
    try { if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3); } catch { /* ignore */ }
  }
}

function writeManifest(entries: Record<string, BundledDhikrAudioManifestEntry>): BundledDhikrAudioManifest {
  const totalBytes = Object.values(entries).reduce((sum, e) => sum + e.bytes, 0);
  const manifest: BundledDhikrAudioManifest = {
    schemaVersion: 1,
    voice: VOICE,
    codec: 'mp3',
    bitrateKbps: BITRATE_KBPS,
    sampleRateHz: SAMPLE_RATE_HZ,
    totalEntries: Object.keys(entries).length,
    totalBytes,
    generatedAtIso: new Date().toISOString(),
    entries,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

async function main() {
  const manifestOnly = process.argv.includes('--manifest-only');
  const maxNewArg = process.argv.find(a => a.startsWith('--max-new='));
  const maxNew = maxNewArg ? Math.max(0, Number(maxNewArg.split('=')[1]) || 0) : Infinity;

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const targets = collectUniqueTargets();
  console.log(
    `[WIRD Audio Gen] Found ${targets.length} unique non-Quranic Adhkar & Ruqyah items${manifestOnly ? ' (manifest-only mode)' : ''}.`
  );

  const entries: Record<string, BundledDhikrAudioManifestEntry> = {};
  const failures: Array<{ key: string; title: string; error: string }> = [];
  let completed = 0;
  let skippedExisting = 0;
  let generatedNow = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < targets.length) {
      const target = targets[cursor++];
      if (!target) return;
      const fileName = `${target.key}.mp3`;
      const outPath = path.join(OUT_DIR, fileName);

      try {
        let dur = 0;
        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2048) {
          dur = await probeMp3DurationSec(outPath);
        }

        if (dur >= 0.35) {
          skippedExisting++;
        } else if (manifestOnly || generatedNow >= maxNew) {
          continue;
        } else {
          const wav = await synthesizeWithSplitFallback(target.spokenText);
          await transcodeWavToMp3(wav, outPath);
          dur = await probeMp3DurationSec(outPath);
          generatedNow++;
        }

        const bytes = fs.statSync(outPath).size;
        entries[target.key] = {
          key: target.key,
          url: `${BUNDLED_ADHKAR_AUDIO_DIR}/${fileName}`,
          bytes,
          durationSec: Math.round(dur * 100) / 100,
          sampleTitle: target.sampleTitle,
          itemIds: target.itemIds,
        };
        completed++;
        if (generatedNow > 0 && generatedNow % 5 === 0) {
          writeManifest(entries);
        }
        if (completed % 10 === 0 || completed === targets.length) {
          console.log(
            `[WIRD Audio Gen] Progress: ${completed}/${targets.length} (new=${generatedNow}, existing=${skippedExisting}, failed=${failures.length})`
          );
        }
      } catch (err: any) {
        failures.push({
          key: target.key,
          title: target.sampleTitle,
          error: err?.message || String(err),
        });
        console.error(`[WIRD Audio Gen] FAILED ${target.key} (${target.sampleTitle}): ${err?.message || err}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const manifest = writeManifest(entries);
  console.log(
    `[WIRD Audio Gen] DONE: ${manifest.totalEntries}/${targets.length} valid MP3s, ${(manifest.totalBytes / (1024 * 1024)).toFixed(2)} MB total.`
  );
  if (failures.length > 0 && !manifestOnly) {
    console.error(`[WIRD Audio Gen] Failures (${failures.length}):`, failures);
    process.exit(1);
  }
}

void main();
