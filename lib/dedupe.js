// Evita e-mail repetido quando o Mercado Pago manda mais de um aviso para o mesmo pagamento.
// Usa Upstash Redis (ou Vercel KV, que usa a mesma API) se configurado. Sem ele, pode haver
// e-mail duplicado em casos raros, o que não causa problema para o comprador.
export async function firstTime(key, { env = process.env, fetchImpl = fetch } = {}) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return true;
  const res = await fetchImpl(`${url}/set/${encodeURIComponent(key)}/1/NX/EX/7776000`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return true;
  const data = await res.json().catch(() => ({}));
  return data.result === 'OK';
}
