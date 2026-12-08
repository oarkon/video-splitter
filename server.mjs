import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 4173;
const HOST = '127.0.0.1';

const VENDOR_MOUNTS = [
  ['/vendor/ffmpeg/', path.join(__dirname, 'node_modules', '@ffmpeg', 'ffmpeg', 'dist', 'esm')],
  ['/vendor/core/', path.join(__dirname, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm')],
  ['/vendor/util/', path.join(__dirname, 'node_modules', '@ffmpeg', 'util', 'dist', 'esm')],
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function resolveFilePath(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split('?')[0]);

  for (const [prefix, baseDir] of VENDOR_MOUNTS) {
    if (cleanPath.startsWith(prefix)) {
      const rel = cleanPath.slice(prefix.length);
      const target = path.resolve(baseDir, rel);
      if (target.startsWith(path.resolve(baseDir))) {
        return target;
      }
      return null;
    }
  }

  const relPath = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
  const target = path.resolve(PUBLIC_DIR, relPath);
  if (target.startsWith(path.resolve(PUBLIC_DIR))) {
    return target;
  }
  return null;
}

const server = http.createServer((req, res) => {
  if (!req.url) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const filePath = resolveFilePath(req.url);
  if (!filePath) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache',
    });

    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log(`MP4 Bölme uygulaması çalışıyor: ${url}`);

  if (!process.argv.includes('--no-open')) {
    const cmd =
      process.platform === 'win32'
        ? `start "" "${url}"`
        : process.platform === 'darwin'
          ? `open "${url}"`
          : `xdg-open "${url}"`;
    exec(cmd);
  }
});
