import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { priceOf, minPriceOf, isLaunch, COMBOS } from '../lib/config.js';
import { verifyWebhookSignature, signDownload, verifyDownload } from '../lib/sign.js';
import { buildPreference, parseReference, checkPaid, makeReference } from '../lib/mp.js';
import { downloadLinks, deliveryEmailHtml, _setTransportFactory } from '../lib/delivery.js';
import webhook from '../api/webhook.js';
import pedido from '../api/pedido.js';
import download from '../api/download.js';

const ENV = { SITE_URL: 'https://exemplo.com.br/', LAUNCH_ENDS_AT: '2027-01-12T23:59:59-03:00', MP_ACCESS_TOKEN: 'TEST-x', DOWNLOAD_SECRET: 's3gredo', MP_WEBHOOK_SECRET: 'whsec' };
const NOW = new Date('2026-12-22T12:00:00-03:00');
const LATER = new Date('2027-02-01T12:00:00-03:00');

function mockRes() { const r = { code: 0, body: null, headers: {} }; r.status = (c) => (r.code = c, r); r.json = (b) => (r.body = b, r); r.send = (b) => (r.body = b, r); r.end = () => r; r.setHeader = (k, v) => (r.headers[k] = v); return r; }

test('preços: lançamento e depois', () => {
  assert.equal(isLaunch(NOW, ENV), true);
  assert.equal(priceOf('guia', NOW, ENV), 47);
  assert.equal(priceOf('completo', NOW, ENV), 71.9);
  assert.equal(priceOf('guia', LATER, ENV), 67);
  assert.equal(priceOf('guia_planilha', LATER, ENV), 76.9);
  assert.equal(priceOf('guia', NOW, {}), 67, 'sem data de lançamento, vale o preço cheio');
  assert.equal(priceOf('xxx', NOW, ENV), null);
});

test('preferência do Checkout Pro', () => {
  const p = buildPreference('guia_simulado', { now: NOW, env: ENV });
  assert.equal(p.items[0].unit_price, 66.9);
  assert.equal(p.items[0].currency_id, 'BRL');
  assert.equal(p.back_urls.success, 'https://exemplo.com.br/obrigado.html');
  assert.equal(p.notification_url, 'https://exemplo.com.br/api/webhook');
  assert.equal(p.auto_return, 'approved');
  assert.equal(parseReference(p.external_reference).comboId, 'guia_simulado');
  assert.ok(p.statement_descriptor.length <= 22);
});

test('assinatura do webhook', () => {
  const ts = '1704908010', rid = 'req-123', id = '123456789';
  const v1 = crypto.createHmac('sha256', 'whsec').update(`id:${id};request-id:${rid};ts:${ts};`).digest('hex');
  assert.equal(verifyWebhookSignature({ xSignature: `ts=${ts},v1=${v1}`, xRequestId: rid, dataId: id, secret: 'whsec' }), true);
  assert.equal(verifyWebhookSignature({ xSignature: `ts=${ts},v1=${v1}`, xRequestId: rid, dataId: '999', secret: 'whsec' }), false);
  assert.equal(verifyWebhookSignature({ xSignature: '', xRequestId: rid, dataId: id, secret: 'whsec' }), false);
});

test('links de download assinados e com prazo', () => {
  const exp = Math.floor(Date.now() / 1000) + 100;
  const sig = signDownload({ paymentId: '1', fileKey: 'guia', exp, secret: 'k' });
  assert.equal(verifyDownload({ paymentId: '1', fileKey: 'guia', exp, sig, secret: 'k' }), true);
  assert.equal(verifyDownload({ paymentId: '1', fileKey: 'simulado', exp, sig, secret: 'k' }), false);
  assert.equal(verifyDownload({ paymentId: '2', fileKey: 'guia', exp, sig, secret: 'k' }), false);
  const old = Math.floor(Date.now() / 1000) - 10;
  assert.equal(verifyDownload({ paymentId: '1', fileKey: 'guia', exp: old, sig: signDownload({ paymentId: '1', fileKey: 'guia', exp: old, secret: 'k' }), secret: 'k' }), false);
  const links = downloadLinks('77', 'completo', { env: ENV });
  assert.equal(links.length, COMBOS.completo.files.length);
  assert.ok(links[0].url.startsWith('https://exemplo.com.br/api/download?p=77&f=guia'));
  assert.ok(!deliveryEmailHtml({ links: [{ name: '<b>', url: 'x"y' }], days: 30 }).includes('<b>'));
});

test('conferência do pagamento', () => {
  const ref = makeReference('guia');
  assert.equal(checkPaid({ status: 'approved', external_reference: ref, transaction_amount: 47, currency_id: 'BRL' }).ok, true);
  assert.equal(checkPaid({ status: 'approved', external_reference: ref, transaction_amount: 67, currency_id: 'BRL' }).ok, true);
  assert.equal(checkPaid({ status: 'approved', external_reference: ref, transaction_amount: 1, currency_id: 'BRL' }).ok, false);
  assert.equal(checkPaid({ status: 'pending', external_reference: ref, transaction_amount: 47 }).ok, false);
  assert.equal(checkPaid({ status: 'approved', external_reference: 'outra:coisa', transaction_amount: 47 }).ok, false);
  assert.equal(minPriceOf('completo'), 71.9);
});

// Testes das rotas com fetch simulado
function withEnv(fn) { return async () => { const save = { ...process.env }; Object.assign(process.env, ENV, { GMAIL_USER: 'guia@gmail.com', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' }); try { await fn(); } finally { process.env = save; } }; }

test('webhook: pagamento aprovado envia e-mail pelo Gmail; assinatura errada é recusada', withEnv(async () => {
  const ref = makeReference('guia_planilha');
  const sent = []; let authUsed;
  _setTransportFactory(async (env) => { authUsed = { user: env.GMAIL_USER }; return { sendMail: async (m) => { sent.push(m); return { messageId: 'x' }; } }; });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/v1/payments/555')) return new Response(JSON.stringify({ id: 555, status: 'approved', external_reference: ref, transaction_amount: 56.9, currency_id: 'BRL', payer: { email: 'comprador@exemplo.com' } }));
    return new Response('{}', { status: 404 });
  };
  try {
    const ts = '1', rid = 'r';
    const v1 = crypto.createHmac('sha256', 'whsec').update(`id:555;request-id:${rid};ts:${ts};`).digest('hex');
    const ok = mockRes();
    await webhook({ method: 'POST', query: { 'data.id': '555', type: 'payment' }, body: { type: 'payment', data: { id: '555' } }, headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': rid } }, ok);
    assert.equal(ok.code, 200); assert.equal(ok.body.delivered, true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'comprador@exemplo.com');
    assert.equal(sent[0].from, '"CNH no Seu Ritmo" <guia@gmail.com>');
    assert.ok(sent[0].html.includes('Planilha'));
    assert.equal(authUsed.user, 'guia@gmail.com');
    const bad = mockRes();
    await webhook({ method: 'POST', query: { 'data.id': '555', type: 'payment' }, body: {}, headers: { 'x-signature': 'ts=1,v1=errado', 'x-request-id': rid } }, bad);
    assert.equal(bad.code, 401);
    assert.equal(sent.length, 1);
  } finally { globalThis.fetch = realFetch; }
}));

test('página de obrigado: exige a referência certa', withEnv(async () => {
  const ref = makeReference('guia');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 9, status: 'approved', external_reference: ref, transaction_amount: 47, currency_id: 'BRL' }));
  try {
    const r1 = mockRes(); await pedido({ query: { payment_id: '9', external_reference: ref } }, r1);
    assert.equal(r1.body.status, 'approved'); assert.equal(r1.body.links.length, 5); assert.equal(r1.body.eventId, 'mp_9');
    const r2 = mockRes(); await pedido({ query: { payment_id: '9', external_reference: 'guia:outro' } }, r2);
    assert.equal(r2.code, 404);
  } finally { globalThis.fetch = realFetch; }
}));

test('download: entrega arquivo do pedido e recusa arquivo fora do combo', withEnv(async () => {
  const ref = makeReference('guia');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 9, status: 'approved', external_reference: ref, transaction_amount: 47, currency_id: 'BRL' }));
  try {
    const exp = Math.floor(Date.now() / 1000) + 1000;
    const ok = mockRes();
    await download({ query: { p: '9', f: 'guia', exp: String(exp), sig: signDownload({ paymentId: '9', fileKey: 'guia', exp: String(exp), secret: ENV.DOWNLOAD_SECRET }) } }, ok);
    assert.equal(ok.code, 200); assert.ok(ok.body.length > 10000); assert.equal(ok.headers['Content-Type'], 'application/pdf');
    const no = mockRes();
    await download({ query: { p: '9', f: 'simulado', exp: String(exp), sig: signDownload({ paymentId: '9', fileKey: 'simulado', exp: String(exp), secret: ENV.DOWNLOAD_SECRET }) } }, no);
    assert.equal(no.code, 403);
  } finally { globalThis.fetch = realFetch; }
}));
