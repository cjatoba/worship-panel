import { checkPin, sendPush, json, readBody } from './_lib.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido' });
    const { title, body, url, endpoint } = await readBody(req);
    // Com endpoint: teste apenas para o próprio aparelho (sem PIN).
    // Sem endpoint: aviso para toda a equipe (exige PIN de edição).
    if (!endpoint && !checkPin(req)) {
      return json(res, 401, { error: 'PIN de edição incorreto' });
    }
    const result = await sendPush({
      title: String(title || 'Painel de Louvores').slice(0, 120),
      body: String(body || '').slice(0, 240),
      url: typeof url === 'string' && url.startsWith('/') ? url : '/',
      onlyEndpoint: endpoint || null,
    });
    return json(res, 200, { ok: true, ...result });
  } catch (err) {
    console.error(err);
    return json(res, 500, { error: 'Erro interno' });
  }
}
