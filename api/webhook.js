// Recebe os avisos do Mercado Pago. Mesmo com assinatura válida, o pagamento é sempre
// consultado de novo na API, então um aviso falso não libera nenhum arquivo.
import { verifyWebhookSignature } from '../lib/sign.js';
import { getPayment, checkPaid } from '../lib/mp.js';
import { downloadLinks, sendDeliveryEmail, sendMetaPurchase } from '../lib/delivery.js';
import { firstTime } from '../lib/dedupe.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const q = req.query || {}; const b = req.body || {};
  const type = q.type || q.topic || b.type || b.topic;
  const dataId = q['data.id'] || q.id || b?.data?.id;

  if (process.env.MP_WEBHOOK_SECRET) {
    const ok = verifyWebhookSignature({
      xSignature: req.headers['x-signature'],
      xRequestId: req.headers['x-request-id'],
      dataId: q['data.id'] || dataId,
      secret: process.env.MP_WEBHOOK_SECRET,
    });
    if (!ok) return res.status(401).json({ error: 'assinatura inválida' });
  }

  if (type !== 'payment' || !dataId) return res.status(200).json({ ignored: true });

  try {
    const payment = await getPayment(dataId);
    const paid = checkPaid(payment);
    if (!paid.ok) return res.status(200).json({ delivered: false, reason: paid.reason });

    if (await firstTime(`entregue:${payment.id}`)) {
      const links = downloadLinks(payment.id, paid.comboId);
      if (payment.payer?.email) await sendDeliveryEmail({ to: payment.payer.email, links });
      await sendMetaPurchase({ payment, comboId: paid.comboId });
    }
    return res.status(200).json({ delivered: true });
  } catch (e) {
    console.error('webhook', e.message);
    // 500 faz o Mercado Pago tentar de novo mais tarde.
    return res.status(500).json({ error: 'erro temporário' });
  }
}
