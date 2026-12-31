// Painel de Louvores — PWA
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');

let state = null;
let config = { vapidPublicKey: null, pinRequired: false };
let editMode = false;
let weekOffset = 0;
const VIEWS = ['proximo', 'semana', 'repertorio', 'avisos'];
let currentView = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'proximo';
let saveTimer = null;
let deferredInstall = null;

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const CULTOS_REGULARES = [1, 3, 5, 0]; // segunda, quarta, sexta, domingo


const svgIcon = (paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICON = {
  play: svgIcon('<polygon points="6 3 20 12 6 21 6 3" fill="currentColor" stroke="none"/>'),
  music: svgIcon('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  pencil: svgIcon('<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>'),
  trash: svgIcon('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  chevronUp: svgIcon('<path d="m18 15-6-6-6 6"/>'),
  chevronDown: svgIcon('<path d="m6 9 6 6 6-6"/>'),
  chevronLeft: svgIcon('<path d="m15 18-6-6 6-6"/>'),
  chevronRight: svgIcon('<path d="m9 18 6-6-6-6"/>'),
  plus: svgIcon('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  contact: svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>'),
  copy: svgIcon('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  share: svgIcon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>'),
  whatsapp:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>',
};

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
    ? `<a class="linkbtn yt" href="${esc(l.youtubeUrl)}" target="_blank" rel="noopener">${ICON.play}YouTube</a>`
    : editMode
      ? `<button class="linkbtn yt" data-action="edit-louvor" data-id="${l.id}">+ YouTube</button>`
      : '';
  const cc = l.cifraUrl
    ? `<a class="linkbtn cc" href="${esc(l.cifraUrl)}" target="_blank" rel="noopener">${ICON.music}Cifra Club</a>`
    : editMode
      ? `<button class="linkbtn cc" data-action="edit-louvor" data-id="${l.id}">+ Cifra Club</button>`
      : '';
  const tools = editMode && cultoCtx
    ? `<div class="edit-tools">
         <button class="iconbtn" title="Subir" aria-label="Subir" data-action="move-up" data-escala="${item.id}">${ICON.chevronUp}</button>
         <button class="iconbtn" title="Descer" aria-label="Descer" data-action="move-down" data-escala="${item.id}">${ICON.chevronDown}</button>
         <button class="iconbtn" title="Editar louvor" aria-label="Editar louvor" data-action="edit-louvor" data-id="${l.id}">${ICON.pencil}</button>
         <button class="iconbtn" title="Tirar da escala" aria-label="Tirar da escala" data-action="remove-escala" data-escala="${item.id}">${ICON.trash}</button>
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
          <span class="dot" aria-hidden="true"></span>
          <h4>${esc(conjunto.nome)}</h4>
          <span class="count">${doConjunto.length ? doConjunto.length + (doConjunto.length === 1 ? ' louvor' : ' louvores') : 'sem louvores'}</span>
        </div>
        ${doConjunto.map((item, i) => louvorHTML(item, conjunto, i, { data, culto })).join('')}
        ${editMode ? `<div class="add-row"><button class="btn btn-small" data-action="add-to-culto" data-data="${data}" data-culto="${culto}" data-conjunto="${conjunto.id}">+ Adicionar louvor</button></div>` : ''}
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
    c.santaCeia ? '<span class="badge">Santa Ceia</span>' : '',
  ].join(' ');
  let extra = '';
  if (editMode) {
    const dow = parseISO(c.data).getDay();
    const botoes = [];
    if (dow === 6 && c.culto === 'regular') {
      botoes.push(
        state.sabadosCeia.includes(c.data)
          ? `<button class="btn btn-small" data-action="toggle-ceia" data-data="${c.data}">Desmarcar Santa Ceia</button>`
          : `<button class="btn btn-small" data-action="toggle-ceia" data-data="${c.data}">Marcar Santa Ceia</button>`,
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
    .map((c) => `<span class="chip" style="--cor:${esc(c.cor)}"><span class="dot"></span>${esc(c.nome)}</span>`)
    .join('');

  const heroHTML = prox
    ? `<section id="proximo">
         <div class="hero">
           <div class="kicker">${prox.data === hojeISO() ? 'Próximo culto · Hoje' : 'Próximo culto'}</div>
           <h2>${esc(prox.titulo)}</h2>
           <p class="when">${fmtData(prox.data)}${prox.santaCeia ? ' · Santa Ceia' : ''}</p>
           ${conjuntoAreasHTML(prox.data, prox.culto, { mostrarVazios: editMode })}
         </div>
       </section>`
    : '';

  const semanaLabel =
    weekOffset === 0 ? 'Esta semana' : weekOffset === 1 ? 'Próxima semana' : weekOffset === -1 ? 'Semana passada' : 'Semana';
  const cultos = cultosDaSemana(weekStart);

  const editToolbar = editMode
    ? `<div class="toolbar">
         <button class="btn btn-small" data-action="new-especial">Novo culto especial</button>
         <button class="btn btn-small" data-action="copy-prev-week">Copiar escala da semana anterior</button>
         <button class="btn btn-small" data-action="notify-team">Avisar equipe</button>
         <button class="btn btn-small" data-action="reorder-conjuntos">Ordem dos conjuntos</button>
       </div>`
    : '';

  const repertorio = conjuntosOrdenados()
    .map((conjunto) => {
      const louvores = state.louvores.filter((l) => l.conjuntoId === conjunto.id);
      return `
        <div class="conjunto-area" style="--cor:${esc(conjunto.cor)}">
          <div class="conjunto-head">
            <span class="dot" aria-hidden="true"></span>
            <h4>${esc(conjunto.nome)}</h4>
            <span class="count">${louvores.length} no repertório</span>
          </div>
          ${louvores.length ? louvores.map((l, i) => louvorHTML({ louvorId: l.id }, conjunto, i, null)).join('') : '<p class="empty" style="padding:10px">Nenhum louvor ainda.</p>'}
          ${editMode ? `<div class="add-row"><button class="btn btn-small" data-action="new-louvor" data-conjunto="${conjunto.id}">+ Novo louvor</button></div>` : ''}
        </div>`;
    })
    .join('');

  const semanaHTML = `
    <section id="semana">
      <h2 class="section-title">Escalas da semana</h2>
      <div class="chips" aria-label="Ordem dos conjuntos">${ordemChips}</div>
      <div class="weeknav">
        <button class="btn btn-small" data-action="week-prev" aria-label="Semana anterior">${ICON.chevronLeft}</button>
        <div class="label">${semanaLabel}<small>${fmtCurta(toISODate(weekStart))} a ${fmtCurta(toISODate(weekEnd))}</small></div>
        <button class="btn btn-small" data-action="week-next" aria-label="Próxima semana">${ICON.chevronRight}</button>
      </div>
      ${weekOffset !== 0 ? '<div class="toolbar"><button class="btn btn-small" data-action="week-today">Voltar para esta semana</button></div>' : ''}
      ${editToolbar}
      ${cultos.map(cultoCardHTML).join('') || '<p class="empty">Nenhum culto nesta semana.</p>'}
    </section>`;
  const repertorioHTML = `
    <section id="repertorio">
      <h2 class="section-title">Repertório</h2>
      <div class="card">${repertorio}</div>
    </section>`;
  const avisosHTML = `
    <section id="avisos">
      <h2 class="section-title">Notificações</h2>
      <div class="card" id="pushCard">${pushCardHTML()}</div>
    </section>`;

  const telas = {
    proximo: heroHTML || '<section id="proximo"><p class="empty">Nenhum culto próximo encontrado.</p></section>',
    semana: semanaHTML,
    repertorio: repertorioHTML,
    avisos: avisosHTML,
  };
  app.innerHTML = telas[currentView] || telas.proximo;
  document.querySelectorAll('.bottomnav a').forEach((a) => {
    const ativa = a.dataset.view === currentView;
    a.classList.toggle('active', ativa);
    if (ativa) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  $('#editToggle').textContent = editMode ? 'Concluir' : 'Editar';
}

// ---------- Navegação por telas (uma por vez) ----------
function irPara(view) {
  if (!VIEWS.includes(view)) view = 'proximo';
  currentView = view;
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  render();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll('.bottomnav a').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    irPara(a.dataset.view);
  });
});
window.addEventListener('hashchange', () => {
  const view = location.hash.slice(1);
  if (VIEWS.includes(view) && view !== currentView) irPara(view);
});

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
    .map((c) => `<option value="${c.id}" ${c.id === (louvor?.conjuntoId || conjuntoId) ? 'selected' : ''}>${esc(c.nome)}</option>`)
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
          <span>${esc(c.nome)}</span>
          <span class="edit-tools">
            <button class="iconbtn" data-reorder="up" data-id="${c.id}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>${ICON.chevronUp}</button>
            <button class="iconbtn" data-reorder="down" data-id="${c.id}" aria-label="Descer" ${i === state.conjuntos.length - 1 ? 'disabled' : ''}>${ICON.chevronDown}</button>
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
      title: 'Escala de louvores atualizada',
      body: 'A escala dos próximos cultos foi atualizada. Toque para ver.',
    });
    btn.disabled = false;
    if (ok) toast('Equipe avisada.');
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


// ---------- Compartilhar o app ----------
const APP_URL = 'https://painel-de-louvores.vercel.app';

function mensagemCompartilhar() {
  const prox = state ? proximoCulto() : null;
  const linhas = [
    'Olá! Este é o Painel de Louvores da igreja: as escalas dos cultos por conjunto, com o tom de cada louvor, link do YouTube e a cifra.',
  ];
  if (prox) linhas.push(`Próximo culto: ${prox.titulo}, ${fmtData(prox.data)}.`);
  linhas.push(`É só abrir e, se quiser, adicionar à tela inicial para usar como aplicativo: ${APP_URL}`);
  return linhas.join('\n\n');
}

function normalizarWhatsapp(valor) {
  let digitos = String(valor || '').replace(/\D/g, '');
  if (digitos.startsWith('0')) digitos = digitos.replace(/^0+/, '');
  if (digitos.length === 10 || digitos.length === 11) digitos = '55' + digitos;
  return digitos;
}

function abrirShare() {
  const temContatos = 'contacts' in navigator && 'ContactsManager' in window;
  openModal(`
    <h3>Compartilhar o app</h3>
    <p class="share-note">Envie o Painel de Louvores para alguém da equipe pelo WhatsApp. A mensagem já vai pronta, com o link do aplicativo.</p>
    ${temContatos
      ? `<button class="btn btn-block" id="pickContact" type="button">${ICON.contact}Escolher contato do aparelho</button>
         <div class="share-or">ou digite o número</div>`
      : ''}
    <form id="shareForm">
      <div class="field">
        <label for="sharePhone">Número do WhatsApp (com DDD)</label>
        <input id="sharePhone" name="phone" type="tel" inputmode="tel" autocomplete="tel"
               placeholder="(13) 99999-9999" />
      </div>
      <p class="share-contact-name" id="shareContactName" hidden></p>
      <div class="field">
        <label for="shareMessage">Mensagem</label>
        <textarea id="shareMessage" name="message">${esc(mensagemCompartilhar())}</textarea>
      </div>
      <button class="btn btn-whatsapp" type="submit">${ICON.whatsapp}Enviar pelo WhatsApp</button>
    </form>
    <div class="share-alt">
      ${navigator.share ? `<button class="btn" id="shareNative" type="button">${ICON.share}Outros apps</button>` : ''}
      <button class="btn" id="shareCopy" type="button">${ICON.copy}Copiar link</button>
    </div>
    ${temContatos ? '' : '<p class="share-note" style="margin:14px 0 0">Neste aparelho não dá para escolher da agenda, então é só digitar o número com DDD.</p>'}
  `);

  const phoneInput = $('#sharePhone');
  const nameEl = $('#shareContactName');

  const pickBtn = $('#pickContact');
  if (pickBtn) {
    pickBtn.onclick = async () => {
      try {
        const contatos = await navigator.contacts.select(['name', 'tel'], { multiple: false });
        const contato = contatos && contatos[0];
        if (!contato) return;
        const tel = (contato.tel && contato.tel[0]) || '';
        if (tel) phoneInput.value = tel;
        const nome = (contato.name && contato.name[0]) || '';
        if (nome) {
          nameEl.innerHTML = `Contato escolhido: <strong>${esc(nome)}</strong>`;
          nameEl.hidden = false;
        }
        if (!tel) toast('Esse contato não tem telefone cadastrado.');
      } catch {
        // pessoa cancelou a escolha; não faz nada
      }
    };
  }

  $('#shareForm').onsubmit = (e) => {
    e.preventDefault();
    const numero = normalizarWhatsapp(phoneInput.value);
    if (numero.length < 12 || numero.length > 13) {
      toast('Confira o número: precisa ter DDD e o número completo.');
      phoneInput.focus();
      return;
    }
    const texto = encodeURIComponent($('#shareMessage').value.trim() || mensagemCompartilhar());
    window.open(`https://wa.me/${numero}?text=${texto}`, '_blank', 'noopener');
    closeModal();
  };

  const nativeBtn = $('#shareNative');
  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      try {
        await navigator.share({
          title: 'Painel de Louvores',
          text: $('#shareMessage').value.trim(),
          url: APP_URL,
        });
        closeModal();
      } catch {
        // compartilhamento cancelado
      }
    };
  }

  $('#shareCopy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(APP_URL);
      toast('Link copiado.');
    } catch {
      toast(APP_URL);
    }
  };
}

$('#shareToggle').addEventListener('click', abrirShare);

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
    ? '<button class="btn btn-primary" id="installBtn">Instalar app</button>'
    : '';
  if (perm === 'granted') {
    return `
      <p class="notice"><strong>Notificações ativadas neste aparelho.</strong> Você será avisado quando a escala for atualizada.</p>
      <div class="toolbar" style="margin:14px 0 0">
        <button class="btn btn-small" id="testPush">Enviar teste para este aparelho</button>
        <button class="btn btn-small btn-danger" id="disablePush">Desativar</button>
        ${installBtn}
      </div>`;
  }
  if (perm === 'denied') {
    return `<p class="notice">As notificações estão <strong>bloqueadas</strong> nas configurações do navegador para este site. Libere nas configurações do aparelho/navegador e volte aqui.</p>
      <div class="toolbar" style="margin:14px 0 0">${installBtn}</div>`;
  }
  return `
    <p class="notice">Ative para receber um aviso no celular quando a <strong>escala de louvores</strong> for atualizada.${ehIOS() && !instalado() ? '<br>No iPhone, primeiro adicione o app à <strong>Tela de Início</strong> e abra por lá.' : ''}</p>
    <div class="toolbar" style="margin:14px 0 0">
      <button class="btn btn-primary" id="enablePush">Ativar notificações</button>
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
    toast('Notificações ativadas.');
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
        title: 'Painel de Louvores',
        body: 'Teste de notificação — está funcionando!',
        endpoint: sub.endpoint,
      }),
    });
    const data = await res.json();
    toast(data.sent ? 'Teste enviado. Veja a notificação.' : 'O teste não foi entregue.');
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
