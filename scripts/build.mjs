// Confere se o projeto está pronto para a Vercel: páginas, funções e arquivos vendidos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FILES } from '../lib/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const required = [
  'public/index.html',
  'public/obrigado.html',
  'public/img/capa.jpg',
  'public/img/pagina-custos.jpg',
  'public/img/pagina-onde-trava.jpg',
  'public/img/pagina-prova-pratica.jpg',
  'api/config.js',
  'api/checkout.js',
  'api/pedido.js',
  'api/webhook.js',
  'api/download.js',
  'lib/config.js',
  'lib/mp.js',
  'lib/sign.js',
  'lib/delivery.js',
  'lib/dedupe.js',
  'vercel.json',
  'package.json',
];

const missing = [];

for (const rel of required) {
  if (!fs.existsSync(path.join(ROOT, rel))) missing.push(rel);
}

for (const item of Object.values(FILES)) {
  const rel = path.join('private', item.file);
  if (!fs.existsSync(path.join(ROOT, rel))) missing.push(rel.replaceAll('\\', '/'));
  const leaked = path.join(ROOT, 'public', item.file);
  if (fs.existsSync(leaked)) missing.push(`arquivo privado em public/: ${item.file}`);
}

if (missing.length) {
  console.error('Build falhou. Faltando ou inválido:');
  for (const item of missing) console.error(`- ${item}`);
  process.exit(1);
}

for (const name of ['config', 'checkout', 'pedido', 'webhook', 'download']) {
  const file = path.join(ROOT, 'api', `${name}.js`);
  const mod = await import(pathToFileURL(file).href);
  if (typeof mod.default !== 'function') {
    console.error(`Build falhou. api/${name}.js precisa exportar a função padrão.`);
    process.exit(1);
  }
}

console.log('Build ok: páginas em public/, funções em api/ e arquivos em private/.');
