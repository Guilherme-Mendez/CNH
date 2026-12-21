// Preços atuais e ID do pixel para a página de vendas.
import { COMBOS, priceOf, isLaunch, REGULAR_PRICE } from '../lib/config.js';

export default function handler(req, res) {
  const launch = isLaunch();
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.status(200).json({
    pixelId: process.env.META_PIXEL_ID || null,
    launch,
    launchEndsAt: launch ? process.env.LAUNCH_ENDS_AT : null,
    regularPrice: REGULAR_PRICE,
    combos: Object.entries(COMBOS).map(([id, c]) => ({ id, title: c.title, price: priceOf(id) })),
  });
}
