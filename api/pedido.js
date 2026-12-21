// Usado pela página de obrigado: confere o pagamento e devolve os links.
// Exige o número do pagamento e a referência do pedido, que só o comprador recebe na volta do checkout.
import { getPayment, checkPaid } from '../lib/mp.js';
import { downloadLinks, purchaseEventId } from '../lib/delivery.js';

export default async function handler(req, res) {
  const { payment_id: paymentId, external_reference: ref } = req.query || {};
  if (!paymentId || !ref) return res.status(400).json({ error: 'Pedido não informado' });
  res.setHeader('Cache-Control', 'no-store');
  try {
    const payment = await getPayment(paymentId);
    if (payment.external_reference !== ref) return res.status(404).json({ error: 'Pedido não encontrado' });
    const paid = checkPaid(payment);
    if (!paid.ok) return res.status(200).json({ status: payment.status });
    return res.status(200).json({
      status: 'approved',
      value: Number(payment.transaction_amount),
      combo: paid.comboId,
      eventId: purchaseEventId(payment.id),
      links: downloadLinks(payment.id, paid.comboId),
    });
  } catch (e) {
    console.error('pedido', e.message);
    return res.status(502).json({ error: 'Não foi possível consultar o pedido agora.' });
  }
}
