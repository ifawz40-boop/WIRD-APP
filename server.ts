import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import advisorHandler from './api/advisor';
import tafsirHandler from './api/tafsir';
import ruqyahHandler from './api/ruqyah';
import quranAudioHandler from './api/quran-audio';
import hadithReferencesHandler from './api/hadith-references';
import youtubePlaylistHandler from './api/youtube-playlist';
import seerahTtsHandler from './api/seerah-tts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// Keep the same read-only tafsir endpoint available in Google AI Studio/Vite
// development and in the production Express server. Register before Vite's SPA fallback.
app.all('/api/tafsir', (req: Request, res: Response) => {
  void tafsirHandler(req, res);
});

// Quran Foundation verse-to-hadith references. Credentials remain server-side.
app.all('/api/hadith-references', (req: Request, res: Response) => {
  void hadithReferencesHandler(req, res);
});

// Secure Arabic Ruqyah data proxy; the upstream API key remains server-side.
app.all('/api/ruqyah', (req: Request, res: Response) => {
  void ruqyahHandler(req, res);
});

// Read-only catalog proxy for Al Furqan's verified Quran reciter directory.
app.all('/api/quran-audio', (req: Request, res: Response) => {
  void quranAudioHandler(req, res);
});

// Read-only YouTube playlist metadata proxy for extensible learning series.
app.all('/api/youtube-playlist', (req: Request, res: Response) => {
  void youtubePlaylistHandler(req, res);
});

// Expressive classical Arabic TTS proxy for Seerah book chapters & biographies.
app.all('/api/seerah-tts', (req: Request, res: Response) => {
  void seerahTtsHandler(req, res);
});

// Unified server-side Gemini 4 Hydrogen analytical & thinking advisor endpoint (SSE + JSON).
// Shares the exact same rate-limiting, validation, and model configuration as Vercel serverless.
app.all(['/api/advisor', '/api/advisor/*'], (req: Request, res: Response) => {
  void advisorHandler(req, res);
});

// Setup Vite in Dev or Serve Static in Production
async function setupServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`✨ WIRD Platform server running on http://0.0.0.0:${PORT}`);
  });
}

setupServer().catch(err => {
  console.error('Failed to start server:', err);
});
