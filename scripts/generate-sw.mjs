import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const distDir = path.resolve(dirname(fileURLToPath(import.meta.url)), '../dist')

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...await collectFiles(absolutePath))
    } else if (entry.isFile()) {
      files.push(absolutePath)
    }
  }

  return files
}

const files = (await collectFiles(distDir))
  .map((absolutePath) => ({
    absolutePath,
    relativePath: path.relative(distDir, absolutePath).split(path.sep).join('/'),
  }))
  // GitHub Pages metadata and its custom-domain 404 redirect are not app assets.
  .filter(({ relativePath }) => !['sw.js', '404.html', 'CNAME', '.nojekyll'].includes(relativePath))
  .sort((a, b) => a.relativePath.localeCompare(b.relativePath))

if (!files.some(({ relativePath }) => relativePath === 'index.html')) {
  throw new Error('Build output is missing dist/index.html')
}
if (!files.some(({ relativePath }) => relativePath === 'explain/index.html')) {
  throw new Error('Build output is missing dist/explain/index.html')
}

const digest = createHash('sha256')
for (const file of files) {
  digest.update(file.relativePath)
  digest.update(await readFile(file.absolutePath))
}
const cacheName = `chirp-shell-${digest.digest('hex').slice(0, 12)}`
const precacheUrls = files.map(({ relativePath }) => `/${relativePath}`)

const worker = `// Generated after the Vite build. Do not edit dist/sw.js by hand.
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('chirp-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

async function offlineNavigationFallback(request, cache) {
  const pathname = new URL(request.url).pathname.replace(/\\/+$/, '') || '/';
  const preferredPath = pathname === '/explain'
    ? '/explain/index.html'
    : pathname === '/'
      ? '/index.html'
      : '/index.html';

  return (await cache.match(request, { ignoreSearch: true }))
    || (await cache.match(preferredPath));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) return response;
        return (await offlineNavigationFallback(request, cache)) || response;
      } catch {
        return (await offlineNavigationFallback(request, cache))
          || new Response('Chirp is not available offline yet. Open it once while connected to finish setup.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response.ok) {
        try {
          await cache.put(request, response.clone());
        } catch {
          // Runtime caching is best-effort; the precached app shell remains intact.
        }
      }
      return response;
    } catch {
      return Response.error();
    }
  })());
});
`

await writeFile(path.join(distDir, 'sw.js'), worker, 'utf8')
process.stdout.write(`Generated dist/sw.js: ${precacheUrls.length} files, cache ${cacheName}\n`)
