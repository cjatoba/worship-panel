import { loadState, saveState, checkPin, sendPush, json, readBody } from './_lib.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      return json(res, 200, await loadState());
    }
    if (req.method === 'PUT') {
      if (!checkPin(req)) return json(res, 401, { error: 'PIN de edição incorreto' });
      const { state, notify } = await readBody(req);
      if (
        !state ||
        !Array.isArray(state.conjuntos) ||
        !Array.isArray(state.louvores) ||
        !Array.isArray(state.escala) ||
        !Array.isArray(state.cultosEspeciais) ||
        !Array.isArray(state.sabadosCeia)
      ) {
        return json(res, 400, { error: 'Estado inválido' });
      }
      await saveState(state);
      let push = null;
      if (notify && notify.title) {
        push = await sendPush({
          title: String(notify.title).slice(0, 120),
          body: String(notify.body || '').slice(0, 240),
          url: '/',
        });
      }
      return json(res, 200, { ok: true, push });
    }
    return json(res, 405, { error: 'Método não permitido' });
  } catch (err) {
    console.error(err);
    return json(res, 500, { error: 'Erro interno' });
  }
}
