import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const BE_PROXY = 'http://localhost:3010';
const ELECTRON = process.env.ELECTRON === '1';

const LOCAL_GIFS_VIRTUAL_ID = 'virtual:local-gifs';
const LOCAL_GIFS_RESOLVED_ID = `\0${LOCAL_GIFS_VIRTUAL_ID}`;
const GIF_EXT_RE = /\.(gif|webp)$/i;

function normalizeSearch(text: string): string {
  const nfc = text.normalize('NFC').toLowerCase();
  const ascii = nfc
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  return ascii === nfc ? nfc : `${nfc} ${ascii}`;
}

function scanLocalGifs(gifRoot: string) {
  if (!existsSync(gifRoot)) {
    return [];
  }
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) {
        continue;
      }
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && GIF_EXT_RE.test(entry.name)) {
        files.push(full);
      }
    }
  };
  walk(gifRoot);
  files.sort((a, b) => a.localeCompare(b, 'vi'));

  return files.map((full) => {
    const rel = relative(gifRoot, full).split(sep);
    const url = `/GIF/${rel.map(encodeURIComponent).join('/')}`;
    const filename = rel[rel.length - 1] ?? '';
    const baseName = filename.replace(GIF_EXT_RE, '').replace(/[-_]+/g, ' ').trim();
    const folder = rel.slice(0, -1).join(' ');
    return {
      id: `local:${rel.join('/')}`,
      url,
      preview: url,
      name: baseName || filename,
      search: normalizeSearch(`${folder} ${baseName}`),
      local: true as const,
    };
  });
}

/** Tự quét `public/GIF` (kể cả thư mục con) thành danh sách GIF nội bộ dùng chung với KLIPY */
function localGifsPlugin(): Plugin {
  const gifRoot = fileURLToPath(new URL('./public/GIF', import.meta.url));
  return {
    name: 'local-gifs',
    resolveId(id) {
      if (id === LOCAL_GIFS_VIRTUAL_ID) {
        return LOCAL_GIFS_RESOLVED_ID;
      }
    },
    load(id) {
      if (id === LOCAL_GIFS_RESOLVED_ID) {
        return `export const LOCAL_GIFS = ${JSON.stringify(scanLocalGifs(gifRoot))};`;
      }
    },
    configureServer(server) {
      if (existsSync(gifRoot)) {
        server.watcher.add(gifRoot);
      }
      const refresh = (changedPath: string) => {
        if (!changedPath.startsWith(gifRoot)) {
          return;
        }
        const mod = server.moduleGraph.getModuleById(LOCAL_GIFS_RESOLVED_ID);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        }
      };
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
    },
  };
}

export default defineConfig({
  base: ELECTRON ? './' : '/',
  plugins: [
    react(),
    localGifsPlugin(),
    VitePWA({
      // Bản Electron chạy từ file:// nên không có SW/manifest. Dùng `disable` thay vì bỏ plugin:
      // virtual:pwa-register vẫn resolve được (thành hàm rỗng) nên src/lib/pwa.ts không vỡ build Electron.
      disable: ELECTRON,
      // Tự viết SW (src/sw.ts) vì cần xử lý push + notificationclick, không chỉ cache
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // Có bản mới thì hỏi người dùng (đang gõ tin / đang gọi), không tự tải lại
      registerType: 'prompt',
      injectRegister: false,
      // Icon đã nằm trong globPatterns (png) bên dưới; để plugin thêm nữa thì danh sách precache bị trùng
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: 'CHATVCB',
        short_name: 'CHATVCB',
        description: 'Chat nội bộ CHATVCB',
        lang: 'vi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f0f2f5',
        theme_color: '#ffffff',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // Chỉ vỏ app: JS/CSS/HTML đã build, font, icon. /api và socket không bao giờ vào cache.
        globPatterns: ['**/*.{js,css,html,woff2,png,ico}'],
        // Logo gốc 1024px không trang nào dùng
        globIgnores: ['**/logo-chatvcb.png'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: BE_PROXY,
        changeOrigin: true,
        secure: false,
      },
      '/socket.io': {
        target: BE_PROXY,
        changeOrigin: true,
        ws: true,
        secure: false,
      },
    },
  },
  preview: {
    port: 5173,
    proxy: {
      '/api': {
        target: BE_PROXY,
        changeOrigin: true,
        secure: false,
      },
      '/socket.io': {
        target: BE_PROXY,
        changeOrigin: true,
        ws: true,
        secure: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    cssMinify: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('socket.io')) {
            return 'socket';
          }
          if (id.includes('antd') || id.includes('@ant-design') || id.includes('rc-')) {
            return 'antd';
          }
        },
      },
    },
  },
});
