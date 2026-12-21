// Cria a preferência do Checkout Pro e devolve o link de pagamento.
import { COMBOS } from '../lib/config.js';
import { createPreference } from '../lib/mp.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const combo = (req.body && req.body.combo) || 'guia';
  if (!COMBOS[combo]) return res.status(400).json({ error: 'Combo inválido' });
  try {
    const { initPoint } = await createPreference(combo);
    res.status(200).json({ url: initPoint });
  } catch (e) {
    console.error('checkout', e.message);
    res.status(502).json({ error: 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.' });
  }
}
