// Entrega o arquivo se o link estiver assinado, dentro do prazo, e o pagamento ainda
// estiver aprovado (um pagamento estornado deixa de baixar).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, COMBOS } from '../lib/config.js';
import { verifyDownload } from '../lib/sign.js';
import { getPayment, checkPaid } from '../lib/mp.js';

const PRIVATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'private');
const TYPES = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

export default async function handler(req, res) {
  const { p, f, exp, sig } = req.query || {};
  if (!FILES[f] || !verifyDownload({ paymentId: p, fileKey: f, exp, sig, secret: process.env.DOWNLOAD_SECRET })) {
    return res.status(403).send('Link inválido ou vencido. Responda o e-mail da compra que enviamos um novo.');
  }
  try {
    const paid = checkPaid(await getPayment(p));
    if (!paid.ok || !COMBOS[paid.comboId].files.includes(f)) return res.status(403).send('Este arquivo não faz parte do seu pedido.');
    const name = FILES[f].file;
    const buf = await fs.readFile(path.join(PRIVATE, name));
    res.setHeader('Content-Type', TYPES[name.split('.').pop()] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).send(buf);
  } catch (e) {
    console.error('download', e.message);
    return res.status(502).send('Não foi possível baixar agora. Tente de novo em instantes.');
  }
}
