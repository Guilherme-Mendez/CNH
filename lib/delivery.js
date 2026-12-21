// Links de download, e-mail de entrega e evento de compra na Meta.
import { COMBOS, FILES, PRODUCT_NAME, siteUrl, requireEnv } from './config.js';
import { signDownload, sha256 } from './sign.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function downloadLinks(paymentId, comboId, { env = process.env, now = Date.now() } = {}) {
  const secret = requireEnv('DOWNLOAD_SECRET', env);
  const days = Number(env.DOWNLOAD_DAYS || 30);
  const exp = Math.floor(now / 1000) + days * 86400;
  const base = siteUrl(env);
  return COMBOS[comboId].files.map((key) => {
    const sig = signDownload({ paymentId, fileKey: key, exp, secret });
    const url = `${base}/api/download?p=${encodeURIComponent(paymentId)}&f=${key}&exp=${exp}&sig=${sig}`;
    return { key, name: FILES[key].name, url };
  });
}

export function deliveryEmailHtml({ links, days }) {
  const items = links.map((l) => `<li style="margin:0 0 8px"><a href="${esc(l.url)}">${esc(l.name)}</a></li>`).join('');
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#16171a;max-width:560px">
<p>Oi! Seu pagamento foi aprovado. Aqui estão os seus arquivos do ${esc(PRODUCT_NAME)}:</p>
<ul style="padding-left:20px">${items}</ul>
<p>Os links valem por ${days} dias. Baixe e guarde os arquivos no seu celular ou computador.</p>
<p>Comece pelo capítulo 3 do guia, o mapa das etapas. Se tiver qualquer problema com os arquivos, é só responder este e-mail.</p>
<p style="font-size:13px;color:#55575e">Garantia de 15 dias: se o guia não for útil, responda este e-mail pedindo o reembolso. ${esc(PRODUCT_NAME)} é um material independente, sem ligação com o Detran, a Senatran ou o app CNH do Brasil.</p>
</div>`;
}

// Envio pelo Gmail (SMTP com senha de app do Google). Sem GMAIL_USER/GMAIL_APP_PASSWORD, só registra no log.
let transportFactory = async (env) => {
  const nodemailer = (await import('nodemailer')).default;
  return nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: env.GMAIL_USER, pass: String(env.GMAIL_APP_PASSWORD).replace(/\s+/g, '') },
  });
};
// Só para os testes: troca o transporte de e-mail por um simulado.
export function _setTransportFactory(fn) { transportFactory = fn; }

export async function sendDeliveryEmail({ to, links, env = process.env }) {
  const days = Number(env.DOWNLOAD_DAYS || 30);
  if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) {
    console.warn('GMAIL_USER ou GMAIL_APP_PASSWORD ausente: e-mail de entrega não enviado para', to);
    return { skipped: true };
  }
  const transport = await transportFactory(env);
  const fromName = env.EMAIL_FROM_NAME || PRODUCT_NAME;
  return transport.sendMail({
    from: `"${fromName}" <${env.GMAIL_USER}>`,
    to,
    replyTo: env.EMAIL_REPLY_TO || undefined,
    subject: `Seus arquivos do ${PRODUCT_NAME}`,
    html: deliveryEmailHtml({ links, days }),
    text: `Seu pagamento foi aprovado. Seus arquivos do ${PRODUCT_NAME}:\n\n` + links.map((l) => `${l.name}: ${l.url}`).join('\n') + `\n\nOs links valem por ${days} dias.`,
  });
}

// API de Conversões da Meta. O event_id é o mesmo do pixel na página de obrigado,
// para a Meta contar a compra uma vez só.
export const purchaseEventId = (paymentId) => `mp_${paymentId}`;

export async function sendMetaPurchase({ payment, comboId, env = process.env, fetchImpl = fetch }) {
  if (!env.META_PIXEL_ID || !env.META_CAPI_TOKEN) return { skipped: true };
  const email = payment?.payer?.email;
  const body = {
    data: [{
      event_name: 'Purchase',
      event_time: Math.floor(new Date(payment.date_approved || Date.now()).getTime() / 1000),
      event_id: purchaseEventId(payment.id),
      action_source: 'website',
      event_source_url: `${siteUrl(env)}/obrigado.html`,
      user_data: email ? { em: [sha256(email)] } : {},
      custom_data: { currency: 'BRL', value: Number(payment.transaction_amount), content_ids: [comboId], content_type: 'product' },
    }],
    ...(env.META_TEST_EVENT_CODE ? { test_event_code: env.META_TEST_EVENT_CODE } : {}),
  };
  const res = await fetchImpl(`https://graph.facebook.com/v21.0/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) console.warn('Meta CAPI respondeu', res.status);
  return { ok: res.ok };
}
