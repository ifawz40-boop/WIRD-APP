import fs from 'node:fs';

interface PublicFirebaseInitConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  storageBucket: string;
  messagingSenderId: string;
}

let cachedAppletConfig: Partial<PublicFirebaseInitConfig> | null = null;

function readPublicFirebaseConfig(): Partial<PublicFirebaseInitConfig> {
  if (cachedAppletConfig) return cachedAppletConfig;
  try {
    const raw = fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8');
    cachedAppletConfig = JSON.parse(raw) as Partial<PublicFirebaseInitConfig>;
    return cachedAppletConfig;
  } catch {
    return {};
  }
}

export default function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const appletConfig = readPublicFirebaseConfig();
  const canonicalApplet =
    appletConfig.projectId && appletConfig.projectId !== 'wird-quran-app'
      ? {}
      : appletConfig;
  const envProjectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const useEnv = !envProjectId || envProjectId === 'wird-quran-app';
  const host = String(req.headers?.host || '').split(':')[0];
  const authDomain =
    host === 'wird-app.vercel.app'
      ? 'wird-app.vercel.app'
      : (useEnv ? process.env.VITE_FIREBASE_AUTH_DOMAIN : '') ||
        canonicalApplet.authDomain ||
        'wird-quran-app.firebaseapp.com';

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.status(200).json({
    projectId: 'wird-quran-app',
    appId: (useEnv ? process.env.VITE_FIREBASE_APP_ID : '') || canonicalApplet.appId || '',
    apiKey: (useEnv ? process.env.VITE_FIREBASE_API_KEY : '') || canonicalApplet.apiKey || '',
    authDomain,
    storageBucket:
      (useEnv ? process.env.VITE_FIREBASE_STORAGE_BUCKET : '') ||
      canonicalApplet.storageBucket ||
      'wird-quran-app.firebasestorage.app',
    messagingSenderId:
      (useEnv ? process.env.VITE_FIREBASE_MESSAGING_SENDER_ID : '') ||
      canonicalApplet.messagingSenderId ||
      '741238306826',
  });
}
