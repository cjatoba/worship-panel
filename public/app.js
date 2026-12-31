// Painel de Louvores — PWA
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');

let state = null;
let config = { vapidPublicKey: null, pinRequired: false };
let editMode = false;
let weekOffset = 0;
let saveTimer = null;
let deferredInstall = null;

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const CULTOS_REGULARES = [1, 3, 5, 0]; // segunda, quarta, sexta, domingo

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2));

function toISODate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d, n) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}
function mondayOf(d) {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (c.getDay() + 6) % 7;
  return addDays(c, -dow);
}
function fmtData(iso) {
  const d = parseISO(iso);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}
function fmtCurta(iso) {
  const d = parseISO(iso);
  return `${DIAS_CURTO[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const hojeISO = () => toISODate(new Date());

const conjuntosOrdenados = () => [...state.conjuntos].sort((a, b) => a.ordem - b.ordem);
const conjuntoById = (id) => state.conjuntos.find((c) => c.id === id);
const louvorById = (id) => state.louvores.find((l) => l.id === id);
const escalaDoCulto = (data, culto) =>
  state.escala.filter((e) => e.data === data && e.culto === culto).sort((a, b) => a.ordem - b.ordem);

// Lista de cultos de uma semana (segunda = weekStart)
function cultosDaSemana(weekStart) {
  const cultos = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    const iso = toISODate(d);
    const dow = d.getDay();
    const especial = state.cultosEspeciais.find((c) => c.data === iso);
    if (especial) cultos.push({ data: iso, culto: 'especial', titulo: especial.titulo, especialId: especial.id });
    if (CULTOS_REGULARES.includes(dow)) {
      cultos.push({ data: iso, culto: 'regular', titulo: `Culto de ${DIAS[dow]}` });
    } else if (dow === 6 && (state.sabadosCeia.includes(iso) || escalaDoCulto(iso, 'regular').length)) {
      cultos.push({ data: iso, culto: 'regular', titulo: 'Culto de sábado', santaCeia: state.sabadosCeia.includes(iso) });
    } else if (editMode && dow === 6) {
      cultos.push({ data: iso, culto: 'regular', titulo: 'Sábado (sem culto)', sabadoVazio: true });
    }
  }
  return cultos;
}

function proximoCulto() {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  for (let i = 0; i < 21; i++) {
    const d = addDays(hoje, i);
    const iso = toISODate(d);
    const dow = d.getDay();
    const especial = state.cultosEspeciais.find((c) => c.data === iso);
    if (especial) return { data: iso, culto: 'especial', titulo: especial.titulo, especialId: especial.id };
    if (CULTOS_REGULARES.includes(dow)) return { data: iso, culto: 'regular', titulo: `Culto de ${DIAS[dow]}` };
    if (dow === 6 && state.sabadosCeia.includes(iso)) {
      return { data: iso, culto: 'regular', titulo: 'Culto de sábado', santaCeia: true };
    }
  }
  return null;
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 3200);
}

// ---------- Persistência ----------
function pin() {
  return localStorage.getItem('editPin') || '';
}
async function save(notify = null) {
  try {
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-edit-pin': pin() },
      body: JSON.stringify({ state, notify }),
    });
    if (res.status === 401) {
      localStorage.removeItem('editPin');
      toast('PIN de edição incorreto. Toque em Editar e tente de novo.');
      editMode = false;
      render();
      return false;
    }
    if (!res.ok) throw new Error('save');
    return true;
  } catch {
    toast('Não consegui salvar. Verifique a conexão.');
    return false;
  }
}
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save(), 400);
}

// ---------- Renderização ----------
function louvorHTML(item, conjunto, index, cultoCtx) {
  const l = louvorById(item.louvorId);
  if (!l) return '';
  const yt = l.youtubeUrl
    ? `<a class="linkbtn yt" href="${esc(l.youtubeUrl)}" target="_blank" rel="noopener">▶ YouTube</a>`
    : editMode
      ? `<button class="linkbtn yt" data-action="edit-louvor" data-id="${l.id}">+ YouTube</button>`
      : '';
  const cc = l.cifraUrl
    ? `<a class="linkbtn cc" href="${esc(l.cifraUrl)}" target="_blank" rel="noopener">🎸 Cifra Club</a>`
    : editMode
      ? `<button class="linkbtn cc" data-action="edit-louvor" data-id="${l.id}">+ Cifra Club</button>`
      : '';
  const tools = editMode && cultoCtx
    ? `<div class="edit-tools">
         <button class="iconbtn" title="Subir" data-action="move-up" data-escala="${item.id}">↑</button>
         <button class="iconbtn" title="Descer" data-action="move-down" data-escala="${item.id}">↓</button>
         <button class="iconbtn" title="Editar louvor" data-action="edit-louvor" data-id="${l.id}">✏️</button>
         <button class="iconbtn" title="Tirar da escala" data-action="remove-escala" data-escala="${item.id}">🗑️</button>
       </div>`
    : '';
  return `
    <div class="louvor">
      <div class="num">${index + 1}</div>
      <div class="info">
        <div class="title">${esc(l.titulo)}</div>
        ${l.artista ? `<div class="artist">${esc(l.artista)}</div>` : ''}
        ${yt || cc ? `<div class="actions">${yt}${cc}</div>` : ''}
      </div>
      <div class="tom" title="Tom">${esc(l.tom || 'Sem tom')}</div>
      ${tools}
    </div>`;
}

function conjuntoAreasHTML(data, culto, { mostrarVazios = false } = {}) {
  const itens = escalaDoCulto(data, culto);
  let html = '';
  for (const conjunto of conjuntosOrdenados()) {
    const doConjunto = itens.filter((e) => louvorById(e.louvorId)?.conjuntoId === conjunto.id);
    if (!doConjunto.length && !mostrarVazios) continue;
    html += `
      <div class="conjunto-area" style="--cor:${esc(conjunto.cor)}">
        <div class="conjunto-head">
          <div class="icone">${esc(conjunto.icone)}</div>
          <h4>${esc(conjunto.nome)}</h4>
          <span class="count">${doConjunto.length ? doConjunto.length + (doConjunto.length === 1 ? ' louvor' : ' louvores') : 'sem louvores'}</span>
        </div>
        ${doConjunto.map((item, i) => louvorHTML(item, conjunto, i, { data, culto })).join('')}
        ${editMode ? `<button class="btn btn-small" style="margin-top:10px" data-action="add-to-culto" data-data="${data}" data-culto="${culto}" data-conjunto="${conjunto.id}">+ Adicionar louvor</button>` : ''}
      </div>`;
  }
  if (!itens.length && !editMode) {
    html += `<p class="empty">Nenhum louvor escalado ainda para este culto.</p>`;
  }
  return html;
}

function cultoCardHTML(c) {
  const hoje = c.data === hojeISO();
  const badges = [
    hoje ? '<span class="badge badge-hoje">Hoje</span>' : '',
    c.culto === 'especial' ? '<span class="badge">Culto especial</span>' : '',
    c.santaCeia ? '<span class="badge badge-ceia">🍞 Santa Ceia</span>' : '',
  ].join(' ');
  let extra = '';
  if (editMode) {
    const dow = parseISO(c.data).getDay();
    const botoes = [];
    if (dow === 6 && c.culto === 'regular') {
      botoes.push(
        state.sabadosCeia.includes(c.data)
          ? `<button class="btn btn-small" data-action="toggle-ceia" data-data="${c.data}">Desmarcar Santa Ceia</button>`
          : `<button class="btn btn-small" data-action="toggle-ceia" data-data="${c.data}">🍞 Marcar Santa Ceia</button>`,
      );
    }
    if (c.culto === 'especial') {
      botoes.push(`<button class="btn btn-small btn-danger" data-action="delete-especial" data-id="${c.especialId}">Excluir culto especial</button>`);
    }
    if (botoes.length) extra = `<div class="toolbar" style="margin:10px 0 0">${botoes.join('')}</div>`;
  }
  return `
    <article class="card">
      <div class="culto-head">
        <div>
          <h3>${esc(c.titulo)}</h3>
          <div class="date">${fmtData(c.data)}</div>
        </div>
        <div>${badges}</div>
      </div>
      ${conjuntoAreasHTML(c.data, c.culto, { mostrarVazios: editMode })}
      ${extra}
    </article>`;
}

function render() {
  if (!state) return;
  const hoje = new Date();
  const weekStart = addDays(mondayOf(hoje), weekOffset * 7);
  const weekEnd = addDays(weekStart, 6);
  const prox = proximoCulto();
  const ordemChips = conjuntosOrdenados()
    .map((c) => `<span class="chip" style="--cor:${esc(c.cor)}">${esc(c.icone)} ${esc(c.nome)}</span>`)
    .join('');

  const heroHTML = prox
    ? `<section id="proximo">
         <div class="hero">
           <div class="kicker">${prox.data === hojeISO() ? 'Próximo culto · Hoje' : 'Próximo culto'}</div>
           <h2>${esc(prox.titulo)}</h2>
           <p class="when">${fmtData(prox.data)}${prox.santaCeia ? ' · 🍞 Santa Ceia' : ''}</p>
           ${conjuntoAreasHTML(prox.data, prox.culto, { mostrarVazios: editMode })}
         </div>
       </section>`
    : '';

  const semanaLabel =
    weekOffset === 0 ? 'Esta semana' : weekOffset === 1 ? 'Próxima semana' : weekOffset === -1 ? 'Semana passada' : 'Semana';
  const cultos = cultosDaSemana(weekStart);

  const editToolbar = editMode
    ? `<div class="toolbar">
         <button class="btn btn-small" data-action="new-especial">✨ Novo culto especial</button>
         <button class="btn btn-small" data-action="copy-prev-week">📋 Copiar escala da semana anterior</button>
         <button class="btn btn-small" data-action="notify-team">📣 Avisar equipe</button>
         <button class="btn btn-small" data-action="reorder-conjuntos">↕️ Ordem dos conjuntos</button>
       </div>`
    : '';

  const repertorio = conjuntosOrdenados()
    .map((conjunto) => {
      const louvores = state.louvores.filter((l) => l.conjuntoId === conjunto.id);
      return `
        <div class="conjunto-area" style="--cor:${esc(conjunto.cor)}">
          <div class="conjunto-head">
            <div class="icone">${esc(conjunto.icone)}</div>
            <h4>${esc(conjunto.nome)}</h4>
            <span class="count">${louvores.length} no repertório</span>
          </div>
          ${louvores.length ? louvores.map((l, i) => louvorHTML({ louvorId: l.id }, conjunto, i, null)).join('') : '<p class="empty" style="padding:10px">Nenhum louvor ainda.</p>'}
          ${editMode ? `<button class="btn btn-small" style="margin-top:10px" data-action="new-louvor" data-conjunto="${conjunto.id}">+ Novo louvor</button>` : ''}
        </div>`;
    })
    .join('');

  app.innerHTML = `
    ${heroHTML}
    <section id="semana">
      <h2 class="section-title">🗓️ Escalas da semana</h2>
      <div class="chips" aria-label="Ordem dos conjuntos">${ordemChips}</div>
      <div class="weeknav">
        <button class="btn btn-small" data-action="week-prev" aria-label="Semana anterior">←</button>
        <div class="label">${semanaLabel}<small>${fmtCurta(toISODate(weekStart))} a ${fmtCurta(toISODate(weekEnd))}</small></div>
        <button class="btn btn-small" data-action="week-next" aria-label="Próxima semana">→</button>
      </div>
      ${weekOffset !== 0 ? '<div class="toolbar"><button class="btn btn-small" data-action="week-today">Voltar para esta semana</button></div>' : ''}
      ${editToolbar}
      ${cultos.map(cultoCardHTML).join('') || '<p class="empty">Nenhum culto nesta semana.</p>'}
    </section>
    <section id="repertorio">
      <h2 class="section-title">🎼 Repertório</h2>
      <div class="card">${repertorio}</div>
    </section>
    <section id="avisos">
      <h2 class="section-title">🔔 Notificações</h2>
      <div class="card" id="pushCard">${pushCardHTML()}</div>
    </section>`;

  $('#editToggle').textContent = editMode ? '✓ Concluir edição' : '✏️ Editar';
}

// ---------- Modal ----------
function openModal(html) {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  root.querySelector('.modal-backdrop').addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-backdrop')) closeModal();
  });
  const first = root.querySelector('input, select, button');
  if (first) first.focus();
}
function closeModal() {
  $('#modalRoot').innerHTML = '';
}

function louvorFormHTML(louvor, conjuntoId) {
  const opcoes = conjuntosOrdenados()
    .map((c) => `<option value="${c.id}" ${c.id === (louvor?.conjuntoId || conjuntoId) ? 'selected' : ''}>${esc(c.icone)} ${esc(c.nome)}</option>`)
    .join('');
  return `
    <h3>${louvor ? 'Editar louvor' : 'Novo louvor'}</h3>
    <form id="louvorForm">
      <div class="field"><label>Título *</label><input name="titulo" required value="${esc(louvor?.titulo || '')}" placeholder="Nome do louvor" /></div>
      <div class="field"><label>Artista / ministério</label><input name="artista" value="${esc(louvor?.artista || '')}" placeholder="Ex.: Gabriela Rocha" /></div>
      <div class="field"><label>Conjunto</label><select name="conjuntoId">${opcoes}</select></div>
      <div class="field"><label>Tom</label><input name="tom" value="${esc(louvor?.tom || '')}" placeholder="Ex.: E, C#, Sem tom" /></div>
      <div class="field"><label>Link do YouTube</label><input name="youtubeUrl" type="url" value="${esc(louvor?.youtubeUrl || '')}" placeholder="https://www.youtube.com/watch?v=..." /></div>
      <div class="field"><label>Link da cifra (só Cifra Club)</label><input name="cifraUrl" type="url" value="${esc(louvor?.cifraUrl || '')}" placeholder="https://www.cifraclub.com.br/..." /></div>
      <div class="modal-actions">
        ${louvor ? '<button type="button" class="btn btn-danger" id="deleteLouvor">Excluir louvor</button>' : ''}
        <button type="button" class="btn" id="cancelModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>`;
}

function openLouvorForm(louvor, conjuntoId, onSaved) {
  openModal(louvorFormHTML(louvor, conjuntoId));
  $('#cancelModal').onclick = closeModal;
  const del = $('#deleteLouvor');
  if (del) {
    del.onclick = () => {
      if (!confirm(`Excluir "${louvor.titulo}" do repertório e de todas as escalas?`)) return;
      state.louvores = state.louvores.filter((l) => l.id !== louvor.id);
      state.escala = state.escala.filter((e) => e.louvorId !== louvor.id);
      closeModal();
      render();
      saveSoon();
      toast('Louvor excluído.');
    };
  }
  $('#louvorForm').onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cifra = String(fd.get('cifraUrl') || '').trim();
    if (cifra && !/^https:\/\/(www\.)?cifraclub\.com\.br\//.test(cifra)) {
      toast('A cifra precisa ser do Cifra Club (cifraclub.com.br).');
      return;
    }
    const dados = {
      titulo: String(fd.get('titulo')).trim(),
      artista: String(fd.get('artista') || '').trim(),
      conjuntoId: String(fd.get('conjuntoId')),
      tom: String(fd.get('tom') || '').trim() || 'Sem tom',
      youtubeUrl: String(fd.get('youtubeUrl') || '').trim() || null,
      cifraUrl: cifra || null,
    };
    let saved;
    if (louvor) {
      Object.assign(louvor, dados);
      saved = louvor;
    } else {
      saved = { id: uid(), ...dados };
      state.louvores.push(saved);
    }
    closeModal();
    render();
    saveSoon();
    toast('Louvor salvo.');
    if (onSaved) onSaved(saved);
  };
}

function openAddToCulto(data, culto, conjuntoId) {
  const conjunto = conjuntoById(conjuntoId);
  const jaNaEscala = new Set(escalaDoCulto(data, culto).map((e) => e.louvorId));
  const disponiveis = state.louvores.filter((l) => l.conjuntoId === conjuntoId && !jaNaEscala.has(l.id));
  openModal(`
    <h3>Adicionar louvor — ${esc(conjunto.nome)}</h3>
    <p class="notice">${fmtData(data)}. Escolha do repertório ou crie um novo.</p>
    <div style="margin-top:14px">
      ${disponiveis.length
        ? disponiveis.map((l) => `<button class="pick-item" data-pick="${l.id}"><span>${esc(l.titulo)}<small>${esc(l.artista || '')}</small></span><span class="tom">${esc(l.tom)}</span></button>`).join('')
        : '<p class="empty">Nenhum louvor disponível deste conjunto no repertório.</p>'}
    </div>
    <div class="modal-actions">
      <button class="btn" id="cancelModal">Cancelar</button>
      <button class="btn btn-primary" id="newLouvorHere">+ Novo louvor</button>
    </div>`);
  $('#cancelModal').onclick = closeModal;
  $('#newLouvorHere').onclick = () =>
    openLouvorForm(null, conjuntoId, (novo) => addToEscala(data, culto, novo.id));
  document.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.onclick = () => {
      addToEscala(data, culto, btn.dataset.pick);
      closeModal();
    };
  });
}

function addToEscala(data, culto, louvorId) {
  const itens = escalaDoCulto(data, culto);
  state.escala.push({ id: uid(), data, culto, louvorId, ordem: itens.length });
  render();
  saveSoon();
  toast('Louvor adicionado à escala.');
}

function openPinPrompt() {
  openModal(`
    <h3>Modo de edição</h3>
    <p class="notice">Digite o PIN de edição para alterar escalas e louvores.</p>
    <form id="pinForm" style="margin-top:14px">
      <div class="field"><label>PIN</label><input name="pin" inputmode="numeric" autocomplete="off" required placeholder="••••••" /></div>
      <div class="modal-actions">
        <button type="button" class="btn" id="cancelModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Entrar</button>
      </div>
    </form>`);
  $('#cancelModal').onclick = closeModal;
  $('#pinForm').onsubmit = (e) => {
    e.preventDefault();
    localStorage.setItem('editPin', String(new FormData(e.target).get('pin')).trim());
    closeModal();
    editMode = true;
    render();
    toast('Modo de edição ativado.');
  };
}

// ---------- Ações ----------
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action } = btn.dataset;

  if (action === 'week-prev') { weekOffset--; render(); }
  if (action === 'week-next') { weekOffset++; render(); }
  if (action === 'week-today') { weekOffset = 0; render(); }

  if (action === 'edit-louvor') openLouvorForm(louvorById(btn.dataset.id));
  if (action === 'new-louvor') openLouvorForm(null, btn.dataset.conjunto);
  if (action === 'add-to-culto') openAddToCulto(btn.dataset.data, btn.dataset.culto, btn.dataset.conjunto);

  if (action === 'remove-escala') {
    state.escala = state.escala.filter((x) => x.id !== btn.dataset.escala);
    render(); saveSoon(); toast('Louvor retirado da escala.');
  }
  if (action === 'move-up' || action === 'move-down') {
    const item = state.escala.find((x) => x.id === btn.dataset.escala);
    if (!item) return;
    const itens = escalaDoCulto(item.data, item.culto);
    const idx = itens.findIndex((x) => x.id === item.id);
    const swap = action === 'move-up' ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= itens.length) return;
    [itens[idx].ordem, itens[swap].ordem] = [itens[swap].ordem, itens[idx].ordem];
    render(); saveSoon();
  }
  if (action === 'toggle-ceia') {
    const data = btn.dataset.data;
    if (state.sabadosCeia.includes(data)) {
      state.sabadosCeia = state.sabadosCeia.filter((d) => d !== data);
      toast('Santa Ceia desmarcada.');
    } else {
      state.sabadosCeia.push(data);
      toast('Sábado marcado como Santa Ceia.');
    }
    render(); saveSoon();
  }
  if (action === 'new-especial') {
    openModal(`
      <h3>Novo culto especial</h3>
      <form id="especialForm">
        <div class="field"><label>Nome do culto *</label><input name="titulo" required placeholder="Ex.: Culto da Virada" /></div>
        <div class="field"><label>Data *</label><input name="data" type="date" required value="${hojeISO()}" /></div>
        <div class="modal-actions">
          <button type="button" class="btn" id="cancelModal">Cancelar</button>
          <button type="submit" class="btn btn-primary">Criar</button>
        </div>
      </form>`);
    $('#cancelModal').onclick = closeModal;
    $('#especialForm').onsubmit = (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const data = String(fd.get('data'));
      if (state.cultosEspeciais.some((c) => c.data === data)) {
        toast('Já existe um culto especial nessa data.');
        return;
      }
      state.cultosEspeciais.push({ id: uid(), data, titulo: String(fd.get('titulo')).trim() });
      closeModal(); render(); saveSoon(); toast('Culto especial criado.');
    };
  }
  if (action === 'delete-especial') {
    const esp = state.cultosEspeciais.find((c) => c.id === btn.dataset.id);
    if (!esp || !confirm(`Excluir "${esp.titulo}" (${fmtData(esp.data)}) e a escala dele?`)) return;
    state.cultosEspeciais = state.cultosEspeciais.filter((c) => c.id !== esp.id);
    state.escala = state.escala.filter((x) => !(x.data === esp.data && x.culto === 'especial'));
    render(); saveSoon(); toast('Culto especial excluído.');
  }
  if (action === 'copy-prev-week') {
    const weekStart = addDays(mondayOf(new Date()), weekOffset * 7);
    let copiados = 0;
    for (let i = 0; i < 7; i++) {
      const destino = toISODate(addDays(weekStart, i));
      const origem = toISODate(addDays(weekStart, i - 7));
      for (const item of escalaDoCulto(origem, 'regular')) {
        const jaTem = escalaDoCulto(destino, 'regular').some((x) => x.louvorId === item.louvorId);
        if (!jaTem) {
          state.escala.push({ id: uid(), data: destino, culto: 'regular', louvorId: item.louvorId, ordem: escalaDoCulto(destino, 'regular').length });
          copiados++;
        }
      }
      if (state.sabadosCeia.includes(origem) && !state.sabadosCeia.includes(destino)) {
        state.sabadosCeia.push(destino);
      }
    }
    render(); saveSoon();
    toast(copiados ? `${copiados} louvor(es) copiado(s) da semana anterior.` : 'Nada para copiar da semana anterior.');
  }
  if (action === 'reorder-conjuntos') {
    const lista = conjuntosOrdenados()
      .map((c, i) => `
        <div class="pick-item" style="cursor:default">
          <span>${esc(c.icone)} ${esc(c.nome)}</span>
          <span class="edit-tools">
            <button class="iconbtn" data-reorder="up" data-id="${c.id}" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="iconbtn" data-reorder="down" data-id="${c.id}" ${i === state.conjuntos.length - 1 ? 'disabled' : ''}>↓</button>
          </span>
        </div>`)
      .join('');
    openModal(`<h3>Ordem dos conjuntos</h3><p class="notice">Essa é a ordem em que os conjuntos louvam no culto.</p><div style="margin-top:14px">${lista}</div>
      <div class="modal-actions"><button class="btn btn-primary" id="cancelModal">Pronto</button></div>`);
    $('#cancelModal').onclick = closeModal;
    document.querySelectorAll('[data-reorder]').forEach((b) => {
      b.onclick = () => {
        const ordenados = conjuntosOrdenados();
        const idx = ordenados.findIndex((c) => c.id === b.dataset.id);
        const swap = b.dataset.reorder === 'up' ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= ordenados.length) return;
        [ordenados[idx].ordem, ordenados[swap].ordem] = [ordenados[swap].ordem, ordenados[idx].ordem];
        saveSoon();
        render();
        btn.click(); // reabre o modal atualizado
      };
    });
  }
  if (action === 'notify-team') {
    btn.disabled = true;
    const ok = await save({
      title: '🎵 Escala de louvores atualizada',
      body: 'A escala dos próximos cultos foi atualizada. Toque para ver.',
    });
    btn.disabled = false;
    if (ok) toast('Equipe avisada! 📣');
  }
});

$('#editToggle').addEventListener('click', () => {
  if (editMode) {
    editMode = false;
    render();
  } else if (config.pinRequired && !pin()) {
    openPinPrompt();
  } else {
    editMode = true;
    render();
    toast('Modo de edição ativado.');
  }
});

// ---------- Notificações push ----------
const pushSuportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalado = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function pushCardHTML() {
  if (!pushSuportado()) {
    return `<p class="notice">Este navegador não suporta notificações push.${ehIOS() ? ' No iPhone, adicione o app à <strong>Tela de Início</strong> (Compartilhar → Adicionar à Tela de Início) e abra por lá para ativar.' : ''}</p>`;
  }
  const perm = Notification.permission;
  const installBtn = deferredInstall
    ? '<button class="btn btn-primary" id="installBtn">📲 Instalar app</button>'
    : '';
  if (perm === 'granted') {
    return `
      <p class="notice">✅ <strong>Notificações ativadas neste aparelho.</strong> Você será avisado quando a escala for atualizada.</p>
      <div class="toolbar" style="margin:14px 0 0">
        <button class="btn btn-small" id="testPush">Enviar teste para este aparelho</button>
        <button class="btn btn-small btn-danger" id="disablePush">Desativar</button>
        ${installBtn}
      </div>`;
  }
  if (perm === 'denied') {
    return `<p class="notice">🚫 As notificações estão <strong>bloqueadas</strong> nas configurações do navegador para este site. Libere nas configurações do aparelho/navegador e volte aqui.</p>
      <div class="toolbar" style="margin:14px 0 0">${installBtn}</div>`;
  }
  return `
    <p class="notice">Ative para receber um aviso no celular quando a <strong>escala de louvores</strong> for atualizada.${ehIOS() && !instalado() ? '<br>No iPhone, primeiro adicione o app à <strong>Tela de Início</strong> e abra por lá.' : ''}</p>
    <div class="toolbar" style="margin:14px 0 0">
      <button class="btn btn-primary" id="enablePush">🔔 Ativar notificações</button>
      ${installBtn}
    </div>`;
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function ativarPush() {
  try {
    if (!config.vapidPublicKey) {
      toast('Notificações ainda não configuradas no servidor.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      render();
      toast('Permissão de notificação não concedida.');
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
      });
    }
    const res = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    if (!res.ok) throw new Error('subscribe');
    render();
    toast('Notificações ativadas! 🔔');
  } catch (err) {
    console.error(err);
    toast('Não consegui ativar as notificações.');
  }
}

async function desativarPush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch('/api/subscribe', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      await sub.unsubscribe();
    }
    render();
    toast('Notificações desativadas neste aparelho.');
  } catch {
    toast('Não consegui desativar.');
  }
}

async function testarPush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) {
      toast('Ative as notificações primeiro.');
      return;
    }
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '🎵 Painel de Louvores',
        body: 'Teste de notificação — está funcionando!',
        endpoint: sub.endpoint,
      }),
    });
    const data = await res.json();
    toast(data.sent ? 'Teste enviado! Veja a notificação. 🔔' : 'O teste não foi entregue.');
  } catch {
    toast('Não consegui enviar o teste.');
  }
}

document.addEventListener('click', (e) => {
  if (e.target.id === 'enablePush') ativarPush();
  if (e.target.id === 'disablePush') desativarPush();
  if (e.target.id === 'testPush') testarPush();
  if (e.target.id === 'installBtn' && deferredInstall) {
    deferredInstall.prompt();
    deferredInstall.userChoice.then(() => {
      deferredInstall = null;
      render();
    });
  }
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  if (state) render();
});

// ---------- Inicialização ----------
async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  try {
    const [stateRes, configRes] = await Promise.all([fetch('/api/state'), fetch('/api/config')]);
    if (!stateRes.ok) throw new Error('state');
    state = await stateRes.json();
    if (configRes.ok) config = await configRes.json();
  } catch {
    app.innerHTML = '<p class="empty">Não consegui carregar o painel. Verifique a conexão e recarregue a página.</p>';
    return;
  }
  render();
  // Se já tem permissão, garante que a assinatura está registrada no servidor
  if (pushSuportado() && Notification.permission === 'granted') {
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (sub) {
          fetch('/api/subscribe', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ subscription: sub.toJSON() }),
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }
}

init();
