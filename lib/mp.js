// Chamadas à API do Mercado Pago (Checkout Pro), sem SDK.
import crypto from 'node:crypto';
import { COMBOS, PRODUCT_NAME, priceOf, minPriceOf, siteUrl, requireEnv } from './config.js';

const API = 'https://api.mercadopago.com';

async function mp(path, { method = 'GET', body, env = process.env, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${requireEnv('MP_ACCESS_TOKEN', env)}`,
      'Content-Type': 'application/json',
      ...(method === 'POST' ? { 'X-Idempotency-Key': crypto.randomUUID() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Mercado Pago ${res.status}: ${data.message || 'erro'}`);
    err.status = res.status; throw err;
  }
  return data;
}

// external_reference = "<combo>:<código aleatório>". O código aleatório impede que alguém
// adivinhe o pedido de outra pessoa só pelo número do pagamento.
export function makeReference(comboId) {
  return `${comboId}:${crypto.randomUUID()}`;
}

export function parseReference(ref) {
  const [comboId, code] = String(ref || '').split(':');
  return COMBOS[comboId] && code ? { comboId, code } : null;
}

export function buildPreference(comboId, { now = new Date(), env = process.env } = {}) {
  const combo = COMBOS[comboId];
  if (!combo) throw new Error('Combo inválido');
  const base = siteUrl(env);
  const ref = makeReference(comboId);
  return {
    items: [{
      id: comboId,
      title: `${PRODUCT_NAME}: ${combo.title}`,
      description: 'Guia digital em PDF. Material independente, sem ligação com órgãos de trânsito.',
      category_id: 'learnings',
      quantity: 1,
      currency_id: 'BRL',
      unit_price: priceOf(comboId, now, env),
    }],
    external_reference: ref,
    back_urls: {
      success: `${base}/obrigado.html`,
      pending: `${base}/obrigado.html`,
      failure: `${base}/obrigado.html`,
    },
    auto_return: 'approved',
    notification_url: `${base}/api/webhook?source_news=webhooks`,
    statement_descriptor: 'CNHNOSEURITMO',
    payment_methods: { installments: Number(env.MAX_INSTALLMENTS || 3) },
    metadata: { combo: comboId },
  };
}

export async function createPreference(comboId, opts = {}) {
  const pref = buildPreference(comboId, opts);
  const data = await mp('/checkout/preferences', { method: 'POST', body: pref, ...opts });
  return { initPoint: data.init_point, reference: pref.external_reference };
}

export async function getPayment(paymentId, opts = {}) {
  if (!/^\d+$/.test(String(paymentId))) throw new Error('Pagamento inválido');
  return mp(`/v1/payments/${paymentId}`, opts);
}

// Confere se o pagamento está aprovado e bate com um combo e um valor válidos.
export function checkPaid(payment) {
  const ref = parseReference(payment?.external_reference);
  if (!ref) return { ok: false, reason: 'referência desconhecida' };
  if (payment.status !== 'approved') return { ok: false, reason: `status ${payment.status}`, ...ref };
  if (payment.currency_id && payment.currency_id !== 'BRL') return { ok: false, reason: 'moeda', ...ref };
  if (Number(payment.transaction_amount) + 0.01 < minPriceOf(ref.comboId)) return { ok: false, reason: 'valor', ...ref };
  return { ok: true, ...ref };
}
