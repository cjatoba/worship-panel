import { loadSubscriptions, saveSubscriptions, json, readBody } from './_lib.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'POST') {
      const { subscription } = await readBody(req);
      if (!subscription || !subscription.endpoint || !subscription.keys) {
        return json(res, 400, { error: 'Assinatura inválida' });
      }
      const subs = await loadSubscriptions();
      const existing = subs.findIndex((s) => s.endpoint === subscription.endpoint);
      const entry = {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
        createdAt: existing >= 0 ? subs[existing].createdAt : new Date().toISOString(),
      };
      if (existing >= 0) subs[existing] = entry;
      else subs.push(entry);
      await saveSubscriptions(subs);
      return json(res, 200, { ok: true, total: subs.length });
    }
    if (req.method === 'DELETE') {
      const { endpoint } = await readBody(req);
      const subs = await loadSubscriptions();
      const next = subs.filter((s) => s.endpoint !== endpoint);
      await saveSubscriptions(next);
      return json(res, 200, { ok: true, total: next.length });
    }
    return json(res, 405, { error: 'Método não permitido' });
  } catch (err) {
    console.error(err);
    return json(res, 500, { error: 'Erro interno' });
  }
}
