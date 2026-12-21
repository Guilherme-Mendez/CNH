// Servidor local: páginas em /public e funções em /api, como na Vercel.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const API = path.join(ROOT, 'api');
const PORT = Number(process.env.PORT || 3000);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(ROOT, '.env.local'));

if (!process.env.SITE_URL) process.env.SITE_URL = `http://localhost:${PORT}`;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseBody(buf, contentType) {
  if (!buf.length) return {};
  const text = buf.toString('utf8');
  if ((contentType || '').includes('application/json')) {
    try { return JSON.parse(text); } catch { return {}; }
  }
  if ((contentType || '').includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  return text;
}

function wrapRes(nodeRes) {
  let statusCode = 200;
  const api = {
    status(code) { statusCode = code; return api; },
    setHeader(name, value) { nodeRes.setHeader(name, value); return api; },
    json(data) {
      if (!nodeRes.headersSent) {
        nodeRes.statusCode = statusCode;
        if (!nodeRes.getHeader('Content-Type')) {
          nodeRes.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        nodeRes.end(JSON.stringify(data));
      }
      return api;
    },
    send(data) {
      if (nodeRes.headersSent) return api;
      nodeRes.statusCode = statusCode;
      if (Buffer.isBuffer(data)) nodeRes.end(data);
      else if (data != null && typeof data === 'object') {
        if (!nodeRes.getHeader('Content-Type')) {
          nodeRes.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        nodeRes.end(JSON.stringify(data));
      } else {
        if (!nodeRes.getHeader('Content-Type')) {
          nodeRes.setHeader('Content-Type', 'text/plain; charset=utf-8');
        }
        nodeRes.end(data == null ? '' : String(data));
      }
      return api;
    },
    end(data) {
      if (!nodeRes.headersSent) nodeRes.statusCode = statusCode;
      nodeRes.end(data);
      return api;
    },
  };
  return api;
}

async function handleApi(req, res, url) {
  const name = url.pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
  if (!/^[a-z0-9_-]+$/i.test(name)) {
    res.statusCode = 404;
    res.end('Não encontrado');
    return;
  }
  const file = path.join(API, `${name}.js`);
  if (!file.startsWith(API) || !fs.existsSync(file)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Não encontrado' }));
    return;
  }

  const raw = await readBody(req);
  const query = Object.fromEntries(url.searchParams);
  const handlerReq = {
    method: req.method,
    url: req.url,
    headers: req.headers,
    query,
    body: parseBody(raw, req.headers['content-type']),
  };

  const mod = await import(pathToFileURL(file).href);
  await mod.default(handlerReq, wrapRes(res));
}

async function handleStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) {
    res.statusCode = 403;
    res.end('Acesso negado');
    return;
  }
  try {
    const stat = await fsp.stat(file);
    const target = stat.isDirectory() ? path.join(file, 'index.html') : file;
    const buf = await fsp.readFile(target);
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream');
    res.end(buf);
  } catch {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Não encontrado');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || `localhost:${PORT}`}`);
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
    else await handleStatic(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Erro interno');
    }
  }
});

server.listen(PORT, () => {
  const missing = ['MP_ACCESS_TOKEN', 'DOWNLOAD_SECRET'].filter((k) => !process.env[k]);
  console.log(`CNH no Seu Ritmo em http://localhost:${PORT}`);
  if (missing.length) {
    console.log(`Preencha no .env: ${missing.join(', ')}`);
  }
});
