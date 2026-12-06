import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig} from 'vite';
import type {Plugin} from 'vite';

function collectStaticPublicOfflineAssets(publicDir: string): string[] {
  const collected: string[] = [
    '/manifest.json',
    '/favicon.svg',
    '/icon-192.png',
    '/icon-512.png',
    '/apple-touch-icon.png'
  ];
  const seerahRoot = path.join(publicDir, 'data', 'seerah');
  const fontsRoot = path.join(publicDir, 'fonts');
  const adhkarAudioRoot = path.join(publicDir, 'audio', 'adhkar');
  const walk = (dir: string, urlPrefix: string, pattern: RegExp) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const nextUrl = `${urlPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(fullPath, nextUrl, pattern);
      } else if (entry.isFile() && pattern.test(entry.name)) {
        collected.push(nextUrl);
      }
    }
  };
  walk(seerahRoot, '/data/seerah', /\.json$/i);
  walk(fontsRoot, '/fonts', /\.(?:woff2?|ttf|otf)$/i);
  walk(adhkarAudioRoot, '/audio/adhkar', /\.(?:mp3|json)$/i);
  return collected;
}

function offlineShellManifestPlugin(): Plugin {
  return {
    name: 'wird-offline-shell-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find(
        item => item.type === 'chunk' && item.isEntry && item.name === 'index'
      );
      if (!entry) {
        this.error('WIRD offline shell: Vite entry chunk "index" was not found.');
      }

      const assets = new Set<string>();
      const visited = new Set<string>();
      const visitStaticChunk = (fileName: string) => {
        if (visited.has(fileName)) return;
        visited.add(fileName);
        const item = bundle[fileName];
        if (!item || item.type !== 'chunk') return;

        assets.add('/' + item.fileName);
        const metadata = (item as typeof item & {
          viteMetadata?: { importedCss?: Set<string> };
        }).viteMetadata;
        for (const cssFile of metadata?.importedCss || []) {
          assets.add('/' + cssFile);
        }
        for (const importedFile of item.imports) {
          visitStaticChunk(importedFile);
        }
      };

      visitStaticChunk(entry.fileName);
      const bundleAssets = Object.values(bundle)
        .filter(item => item.type === 'chunk' || (
          item.type === 'asset' &&
          /\.(?:css|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|json|webmanifest)$/i.test(item.fileName)
        ))
        .map(item => '/' + item.fileName);
      const publicOfflineAssets = collectStaticPublicOfflineAssets(path.resolve('public'));
      const mergedAllAssets = [...bundleAssets, ...publicOfflineAssets]
        .filter((asset, index, list) => list.indexOf(asset) === index)
        .sort();

      this.emitFile({
        type: 'asset',
        fileName: 'wird-precache-manifest.json',
        source: JSON.stringify({
          schemaVersion: 1,
          assets: [...assets].sort(),
          allAssets: mergedAllAssets
        })
      });
    }
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), offlineShellManifestPlugin()],
    resolve: {
      alias: {
        '@': import.meta.dirname ?? path.resolve('.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 650,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/node_modules/firebase/firestore') || id.includes('/node_modules/@firebase/firestore')) {
              return 'vendor-firestore';
            }
            if (id.includes('/node_modules/firebase/') || id.includes('/node_modules/@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('/node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('/node_modules/motion/') || id.includes('/node_modules/framer-motion/')) {
              return 'vendor-motion';
            }
            return undefined;
          }
        }
      }
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
