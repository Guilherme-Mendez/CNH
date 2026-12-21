// Produto, combos e preços. Os preços são definidos aqui no servidor;
// a página só mostra o que /api/config devolve.

export const PRODUCT_NAME = 'CNH no Seu Ritmo';

// Arquivos entregues. A chave aparece no link de download; o arquivo fica em /private.
export const FILES = {
  guia:      { name: 'Guia CNH no Seu Ritmo (PDF)',            file: 'guia-cnh-sem-autoescola.pdf' },
  bonus1:    { name: 'Bônus 1: Checklist do dia da prova',      file: 'bonus-1-checklist-dia-da-prova.pdf' },
  bonus2:    { name: 'Bônus 2: Roteiro para escolher instrutor', file: 'bonus-2-roteiro-escolher-instrutor.pdf' },
  bonus3:    { name: 'Bônus 3: Plano das aulas práticas',       file: 'bonus-3-plano-das-aulas.pdf' },
  bonus4:    { name: 'Bônus 4: Lista das faltas',               file: 'bonus-4-lista-das-faltas.pdf' },
  simulado:  { name: 'Simulado comentado da prova teórica',     file: 'simulado-comentado-prova-teorica.pdf' },
  planilha:  { name: 'Planilha de custo da CNH (.xlsx)',        file: 'planilha-custo-cnh.xlsx' },
};

const BASE_FILES = ['guia', 'bonus1', 'bonus2', 'bonus3', 'bonus4'];

// extra = quanto o combo soma ao preço do guia.
export const COMBOS = {
  guia:          { title: 'Guia + 4 bônus',                        extra: 0,     files: BASE_FILES },
  guia_planilha: { title: 'Guia + 4 bônus + planilha de custo',    extra: 9.90,  files: [...BASE_FILES, 'planilha'] },
  guia_simulado: { title: 'Guia + 4 bônus + simulado comentado',   extra: 19.90, files: [...BASE_FILES, 'simulado'] },
  completo:      { title: 'Completo: guia, bônus, simulado e planilha', extra: 24.90, files: [...BASE_FILES, 'simulado', 'planilha'] },
};

export const LAUNCH_PRICE = 47;
export const REGULAR_PRICE = 67;

const round2 = (n) => Math.round(n * 100) / 100;

// Preço de lançamento vale até LAUNCH_ENDS_AT (data ISO, ex.: 2027-01-12T23:59:59-03:00).
export function isLaunch(now = new Date(), env = process.env) {
  const end = env.LAUNCH_ENDS_AT ? new Date(env.LAUNCH_ENDS_AT) : null;
  return !!(end && !isNaN(end) && now < end);
}

export function priceOf(comboId, now = new Date(), env = process.env) {
  const c = COMBOS[comboId];
  if (!c) return null;
  return round2((isLaunch(now, env) ? LAUNCH_PRICE : REGULAR_PRICE) + c.extra);
}

// Menor preço que esse combo já teve: usado para aceitar pagamentos feitos no lançamento.
export function minPriceOf(comboId) {
  const c = COMBOS[comboId];
  return c ? round2(LAUNCH_PRICE + c.extra) : null;
}

export function requireEnv(name, env = process.env) {
  const v = env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export function siteUrl(env = process.env) {
  return requireEnv('SITE_URL', env).replace(/\/+$/, '');
}
