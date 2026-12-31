import { put, get, head } from '@vercel/blob';
import webpush from 'web-push';

const STATE_PATH = 'painel/state.json';
const SUBS_PATH = 'painel/subscriptions.json';

export const SEED = {
  version: 1,
  conjuntos: [
    { id: 'c-adolescentes', nome: 'Adolescentes', cor: '#f59e0b', icone: '🔥', ordem: 0 },
    { id: 'c-jovens', nome: 'Jovens', cor: '#06b6d4', icone: '✨', ordem: 1 },
    { id: 'c-novos', nome: 'Novos Convertidos', cor: '#22c55e', icone: '🌱', ordem: 2 },
    { id: 'c-irmas', nome: 'Irmãs', cor: '#ec4899', icone: '🌸', ordem: 3 },
    { id: 'c-criancas', nome: 'Crianças', cor: '#3b82f6', icone: '🧒', ordem: 4 },
    { id: 'c-momento', nome: 'Momento de Louvor', cor: '#8b5cf6', icone: '🎵', ordem: 5 },
  ],
  louvores: [
    { id: 'l-vigia', titulo: 'Vigia', artista: 'Sara Evelyn e Jessé Alcantara', tom: 'Sem tom', youtubeUrl: 'https://www.youtube.com/watch?v=-fm0XYTDiQk', cifraUrl: null, conjuntoId: 'c-criancas' },
    { id: 'l-sou-um-milagre', titulo: 'Sou um milagre', artista: 'Voz da Verdade', tom: 'C', youtubeUrl: 'https://www.youtube.com/watch?v=MOSg1KP_AM4', cifraUrl: null, conjuntoId: 'c-novos' },
    { id: 'l-com-muito-louvor', titulo: 'Com muito louvor', artista: 'Cassiane', tom: 'F', youtubeUrl: 'https://www.youtube.com/watch?v=6qmmG7v1eSk', cifraUrl: null, conjuntoId: 'c-novos' },
    { id: 'l-santo-pra-sempre', titulo: 'Santo pra Sempre', artista: 'Gabriel Guedes', tom: 'C#', youtubeUrl: 'https://www.youtube.com/watch?v=ijNCc7ICCck', cifraUrl: null, conjuntoId: 'c-novos' },
    { id: 'l-hino-da-vitoria', titulo: 'Hino da Vitória', artista: 'Gabriela Rocha', tom: 'E', youtubeUrl: 'https://www.youtube.com/watch?v=lTRNHofvCmU', cifraUrl: 'https://www.cifraclub.com.br/gabriela-rocha/hino-da-vitoria/', conjuntoId: 'c-momento' },
    { id: 'l-nada-temerei', titulo: 'Nada Temerei', artista: 'Ministério Atitude', tom: 'C', youtubeUrl: 'https://www.youtube.com/watch?v=0OeqfauPHqk', cifraUrl: 'https://www.cifraclub.com.br/ministerio-atitude/nada-temerei/', conjuntoId: 'c-momento' },
    { id: 'l-senhor-tu-es-bom', titulo: 'Senhor Tu És Bom', artista: 'Comunidade Zona Sul', tom: 'E', youtubeUrl: null, cifraUrl: null, conjuntoId: 'c-momento' },
    { id: 'l-he-is-god', titulo: 'He Is God', artista: 'Get Worship collab. One House', tom: 'A', youtubeUrl: null, cifraUrl: null, conjuntoId: 'c-momento' },
    { id: 'l-sou-grato', titulo: 'Sou Grato Por Seu Amor', artista: 'Get Worship', tom: 'D', youtubeUrl: 'https://www.youtube.com/watch?v=2B9hzpfkWVg', cifraUrl: null, conjuntoId: 'c-momento' },
    { id: 'l-algo-novo-vindo', titulo: 'Algo Novo Vindo', artista: 'Get Worship', tom: 'Sem tom', youtubeUrl: 'https://www.youtube.com/watch?v=RV3ZGs073Gc', cifraUrl: null, conjuntoId: 'c-momento' },
  ],
  escala: [
    { id: 'e-1', data: '2026-12-09', culto: 'regular', louvorId: 'l-santo-pra-sempre', ordem: 0 },
    { id: 'e-2', data: '2026-12-12', culto: 'regular', louvorId: 'l-sou-um-milagre', ordem: 0 },
    { id: 'e-3', data: '2026-12-13', culto: 'regular', louvorId: 'l-hino-da-vitoria', ordem: 0 },
    { id: 'e-4', data: '2026-12-13', culto: 'regular', louvorId: 'l-nada-temerei', ordem: 1 },
    { id: 'e-5', data: '2026-12-13', culto: 'regular', louvorId: 'l-vigia', ordem: 2 },
    { id: 'e-6', data: '2026-12-13', culto: 'regular', louvorId: 'l-com-muito-louvor', ordem: 3 },
    { id: 'e-7', data: '2026-12-31', culto: 'especial', louvorId: 'l-senhor-tu-es-bom', ordem: 0 },
    { id: 'e-8', data: '2026-12-31', culto: 'especial', louvorId: 'l-he-is-god', ordem: 1 },
    { id: 'e-9', data: '2026-12-31', culto: 'especial', louvorId: 'l-sou-grato', ordem: 2 },
    { id: 'e-10', data: '2026-12-31', culto: 'especial', louvorId: 'l-algo-novo-vindo', ordem: 3 },
  ],
  cultosEspeciais: [{ id: 'ce-virada-2026', data: '2026-12-31', titulo: 'Culto da Virada' }],
  sabadosCeia: ['2026-12-12'],
};

async function readJSON(pathname) {
  try {
    const result = await get(pathname, { access: 'private' });
    if (result && result.stream) {
      const text = await new Response(result.stream).text();
      return JSON.parse(text);
    }
  } catch {
    // cai para o fallback abaixo
  }
  try {
    const meta = await head(pathname);
    const res = await fetch(meta.url, {
      headers: { authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}` },
      cache: 'no-store',
    });
    if (res.ok) return await res.json();
  } catch {
    // não existe ainda
  }
  return null;
}

async function writeJSON(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  });
}

export async function loadState() {
  const state = await readJSON(STATE_PATH);
  if (state && Array.isArray(state.conjuntos) && Array.isArray(state.louvores)) return state;
  await writeJSON(STATE_PATH, SEED);
  return structuredClone(SEED);
}

export async function saveState(state) {
  await writeJSON(STATE_PATH, state);
}

export async function loadSubscriptions() {
  const doc = await readJSON(SUBS_PATH);
  return doc && Array.isArray(doc.subscriptions) ? doc.subscriptions : [];
}

export async function saveSubscriptions(subscriptions) {
  await writeJSON(SUBS_PATH, { subscriptions });
}

export function checkPin(req) {
  // Temporário: edição sem PIN até a migração completa para contas de
  // usuário (Neon + login por convite). Restaurar a verificação do
  // EDIT_PIN aqui se for preciso voltar atrás antes da migração.
  return true;
}

let vapidReady = false;
function ensureVapid() {
  if (vapidReady) return true;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:contato@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  vapidReady = true;
  return true;
}

// Envia push para as assinaturas informadas (ou todas). Remove as inválidas.
export async function sendPush({ title, body, url = '/', onlyEndpoint = null }) {
  if (!ensureVapid()) return { sent: 0, error: 'vapid-nao-configurado' };
  const subs = await loadSubscriptions();
  const targets = onlyEndpoint ? subs.filter((s) => s.endpoint === onlyEndpoint) : subs;
  const payload = JSON.stringify({ title, body, url });
  let sent = 0;
  const dead = new Set();
  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, payload, { TTL: 60 * 60 * 12 });
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) dead.add(sub.endpoint);
      }
    }),
  );
  if (dead.size) {
    await saveSubscriptions(subs.filter((s) => !dead.has(s.endpoint)));
  }
  return { sent, total: targets.length, removed: dead.size };
}

export function json(res, status, data) {
  res.status(status).setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(data));
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}
