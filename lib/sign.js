import crypto from 'node:crypto';

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Assinatura do webhook do Mercado Pago.
// Cabeçalho x-signature: "ts=...,v1=...". O texto assinado é
// "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" com HMAC-SHA256 e a chave secreta do webhook.
// data.id vem da query string; se for alfanumérico, vai em minúsculas.
export function verifyWebhookSignature({ xSignature, xRequestId, dataId, secret }) {
  if (!xSignature || !secret) return false;
  const parts = Object.fromEntries(
    String(xSignature).split(',').map((p) => p.trim().split('=').map((s) => s.trim()))
  );
  const ts = parts.ts; const v1 = parts.v1;
  if (!ts || !v1) return false;
  let manifest = '';
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? String(dataId).toLowerCase() : dataId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;
  return safeEqual(hmac(secret, manifest), v1);
}

// Links de download assinados: valem por DOWNLOAD_DAYS dias.
export function signDownload({ paymentId, fileKey, exp, secret }) {
  return hmac(secret, `${paymentId}|${fileKey}|${exp}`);
}

export function verifyDownload({ paymentId, fileKey, exp, sig, secret, now = Date.now() }) {
  if (!paymentId || !fileKey || !exp || !sig || !secret) return false;
  if (Number(exp) * 1000 < now) return false;
  return safeEqual(signDownload({ paymentId, fileKey, exp, secret }), sig);
}

export const sha256 = (s) => crypto.createHash('sha256').update(String(s).trim().toLowerCase()).digest('hex');
