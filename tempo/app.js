import {
  projects, statuses, dateKey, parseDate, addDays, weekOf, weekDays, formatMinutes,
  parseMinutes, sumMinutes, statusOf, editable, entriesFor, transition, toCsv, seed,
} from './model.mjs';
import { seedPlanning } from './planning-model.mjs';
import { initPlanning } from './planning.mjs';

const storageKey = 'tempo-timesheets-v1';
const app = document.querySelector('#app');
const dialog = document.querySelector('#entry-dialog');
const form = document.querySelector('#entry-form');
const today = dateKey(new Date());
const currentWeek = weekOf(today);
let week = currentWeek;
let reviewWeek;
let reportFilter = 'all';
let dialogMode = 'entry';
let entryId;
let toastTimeout;
let state;
try {
  state = JSON.parse(localStorage.getItem(storageKey)) ?? seed(currentWeek);
} catch {
  state = seed(currentWeek);
}
const demoPlanning = seedPlanning(currentWeek);
state.planning ??= demoPlanning;

const monthDay = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat('es-CO', { weekday: 'short' });
const fullDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' });
const dayLabel = key => monthDay.format(parseDate(key)).replaceAll('.', '');
const weekLabel = key => `${dayLabel(key)} – ${dayLabel(addDays(key, 6))} ${parseDate(addDays(key, 6)).getFullYear()}`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const badge = status => `<span class="pill ${status}"><i></i>${statuses[status]}</span>`;

function notify(message) {
  const toast = document.querySelector('.toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 3800);
}

function commit(next, message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    notify('El navegador no pudo guardar los cambios.');
    return false;
  }
  state = next;
  render();
  notify(message);
  return true;
}

function heading(section, title, description, actions = '') {
  return `<section class="page-heading"><div><div class="section-label">${section}</div><h1>${title}</h1><p>${description}</p></div><div class="heading-actions">${actions}</div></section>`;
}

function metrics(entries) {
  const total = sumMinutes(entries);
  const billable = sumMinutes(entries.filter(entry => entry.billable));
  const percentage = total ? Math.round(billable * 100 / total) : 0;
  return `<section class="metrics" aria-label="Resumen semanal">
    <article class="metric"><span class="metric-icon mint" aria-hidden="true">◷</span><p>Horas registradas</p><strong>${formatMinutes(total)} <small>h</small></strong><span class="metric-note">Meta semanal de 40 h</span><div class="progress"><span style="width:${Math.min(100, total * 100 / 2400)}%"></span></div></article>
    <article class="metric"><span class="metric-icon lilac" aria-hidden="true">↗</span><p>Horas facturables</p><strong>${formatMinutes(billable)} <small>h</small></strong><span class="metric-note">${percentage}% del tiempo registrado</span></article>
    <article class="metric"><span class="metric-icon sand" aria-hidden="true">◫</span><p>Horas no facturables</p><strong>${formatMinutes(total - billable)} <small>h</small></strong><span class="metric-note">Tiempo interno y otras actividades</span></article>
  </section>`;
}

function projectLabel(id, task) {
  const project = projects[id];
  return `<span class="project"><span class="project-icon ${project.color}" aria-hidden="true">${project.name[0]}</span><span><strong>${project.name}</strong><small>${escape(task)}</small></span></span>`;
}

function grid(entries) {
  const days = weekDays(week);
  const byProjectTask = new Map();
  for (const entry of entries) {
    const key = `${entry.project}|${entry.task}|${entry.billable}`;
    const group = byProjectTask.get(key) ?? [];
    group.push(entry);
    byProjectTask.set(key, group);
  }
  const canEdit = editable(state, week);
  const rows = [...byProjectTask.values()].map(group => {
    const { project, task, billable } = group[0];
    const cells = days.map(day => {
      const recorded = group.filter(entry => entry.date === day);
      const buttons = recorded.map(entry => {
        const time = formatMinutes(entry.minutes);
        return canEdit ? `<button class="time-cell filled" data-action="edit" data-id="${escape(entry.id)}" aria-label="Editar ${time}, ${escape(task)}, ${dayLabel(day)}">${time}</button>` : `<span class="time-cell filled">${time}</span>`;
      }).join('');
      const add = canEdit && !recorded.length ? `<button class="time-cell empty" data-action="add-cell" data-date="${day}" data-project="${project}" data-task="${escape(task)}" data-billable="${billable}" aria-label="Agregar tiempo a ${escape(task)}, ${dayLabel(day)}">–</button>` : '';
      return `<td>${buttons || add || '<span class="empty">–</span>'}</td>`;
    }).join('');
    return `<tr><th scope="row">${projectLabel(project, task)}<span class="sr-only">${billable ? 'Facturable' : 'No facturable'}</span></th>${cells}<td class="row-total">${formatMinutes(sumMinutes(group))}</td></tr>`;
  }).join('');
  return `<div class="table-scroll"><table class="week-table">
    <thead><tr><th scope="col">Proyecto y tarea</th>${days.map(day => `<th scope="col" class="${day === today ? 'today' : ''}"><span>${weekday.format(parseDate(day)).replace('.', '')}</span><strong>${parseDate(day).getDate()}</strong></th>`).join('')}<th scope="col">Total</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="empty-state">Todavía no hay registros en esta semana.</td></tr>'}</tbody>
    <tfoot><tr><th scope="row">Total de la semana</th>${days.map(day => `<td>${formatMinutes(sumMinutes(entries.filter(entry => entry.date === day)))}</td>`).join('')}<td>${formatMinutes(sumMinutes(entries))}</td></tr></tfoot>
  </table></div>`;
}

function sheet() {
  const entries = entriesFor(state, week);
  const status = statusOf(state, week);
  const note = state.weeks[week]?.note;
  const timerAction = state.timer
    ? '<button class="button timer-running" data-action="stop"><span aria-hidden="true">■</span><span id="timer-value">00:00:00</span> Detener</button>'
    : '<button class="button" data-action="timer"><span aria-hidden="true">▷</span> Iniciar temporizador</button>';
  const addButton = editable(state, week) ? '<button class="button primary" data-action="add"><span aria-hidden="true">＋</span> Registrar horas</button>' : '';
  return heading('CONTROL DE TIEMPO', 'Mi hoja de horas', 'Registra y revisa el tiempo dedicado a tus proyectos.', timerAction + addButton) + metrics(entries) + `
    <section class="panel" aria-labelledby="sheet-title">
      <div class="panel-heading"><div><h2 id="sheet-title">Hoja semanal</h2><span class="muted">${weekLabel(week)}</span></div>
        <div class="week-controls"><div class="segmented"><button class="button icon" aria-label="Semana anterior" data-action="previous">‹</button><button class="button" data-action="current">Esta semana</button><button class="button icon" aria-label="Semana siguiente" data-action="next">›</button></div>${badge(status)}</div>
      </div>
      ${note ? `<p class="return-note"><strong>Motivo de devolución</strong> ${escape(note)}</p>` : ''}
      ${grid(entries)}
      <div class="panel-footer"><span class="muted">${status === 'pending' ? 'La hoja está pendiente de aprobación.' : status === 'approved' ? 'La hoja ya fue aprobada.' : 'Envía la hoja cuando termines de registrar la semana.'}</span>${editable(state, week) ? `<button class="button primary" data-action="submit-week" ${!entries.length || state.timer?.week === week ? 'disabled' : ''}>Enviar a revisión <span aria-hidden="true">→</span></button>` : ''}</div>
    </section>`;
}

function records(entries) {
  if (!entries.length) return '<p class="empty-state">No hay registros para mostrar.</p>';
  return `<div class="table-scroll"><table class="records"><thead><tr><th scope="col">Fecha</th><th scope="col">Proyecto y tarea</th><th scope="col">Duración</th><th scope="col">Facturable</th><th scope="col">Estado</th><th scope="col">Descripción</th></tr></thead>
  <tbody>${[...entries].sort((a, b) => b.date.localeCompare(a.date)).map(entry => `<tr><td>${dayLabel(entry.date)}</td><td>${projectLabel(entry.project, entry.task)}</td><td>${formatMinutes(entry.minutes)}</td><td>${entry.billable ? 'Sí' : 'No'}</td><td>${badge(statusOf(state, weekOf(entry.date)))}</td><td>${escape(entry.memo) || '–'}</td></tr>`).join('')}</tbody></table></div>`;
}

function approvals() {
  const weeks = Object.keys(state.weeks).filter(key => statusOf(state, key) !== 'draft').sort().reverse();
  const selected = reviewWeek && weeks.includes(reviewWeek) ? reviewWeek : weeks.find(key => statusOf(state, key) === 'pending') ?? weeks[0];
  reviewWeek = selected;
  const pending = selected && statusOf(state, selected) === 'pending';
  return heading('REVISIÓN', 'Aprobaciones', 'Revisa las hojas enviadas y consulta sus estados.') + `
    <section class="panel"><div class="panel-heading"><div><h2>Hojas enviadas</h2><span class="muted">${weeks.filter(key => statusOf(state, key) === 'pending').length} pendientes de revisión</span></div>${selected ? `<label class="filter">Semana<select id="review-week">${weeks.map(key => `<option value="${key}" ${key === selected ? 'selected' : ''}>${weekLabel(key)}</option>`).join('')}</select></label>` : ''}</div>
    ${selected ? records(entriesFor(state, selected)) : '<p class="empty-state">Todavía no hay hojas enviadas.</p>'}
    ${pending ? `<form class="panel-footer review-form" id="review-form"><label>Motivo de devolución<input name="note" maxlength="300" placeholder="Indica qué debe corregirse"></label><div class="heading-actions"><button class="button" value="returned">Devolver</button><button class="button primary" value="approved">Aprobar hoja</button></div></form>` : ''}
    </section>`;
}

function reportEntries() {
  return state.entries.filter(entry => reportFilter === 'all' || statusOf(state, weekOf(entry.date)) === reportFilter);
}

function reports() {
  const entries = reportEntries();
  return heading('REPORTES', 'Informes de tiempo', 'Consulta los registros históricos y descarga el detalle para conciliación.', `<button class="button primary" data-action="export" ${entries.length ? '' : 'disabled'}>↓ Descargar CSV</button>`) + `
    <section class="panel"><div class="panel-heading"><div><h2>Registros de tiempo</h2><span class="muted">${entries.length} registros · ${formatMinutes(sumMinutes(entries))} h</span></div>
    <label class="filter">Estado<select id="report-filter"><option value="all">Todos</option>${Object.entries(statuses).map(([key, value]) => `<option value="${key}" ${key === reportFilter ? 'selected' : ''}>${value}</option>`).join('')}</select></label></div>${records(entries)}</section>`;
}

function render() {
  const pages = { '#hoja': sheet, '#planificacion': planning, '#aprobaciones': approvals, '#informes': reports };
  const page = Object.hasOwn(pages, location.hash) ? location.hash : '#hoja';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  app.innerHTML = pages[page]();
  showTimer();
}

function selectTasks(task) {
  form.elements.task.replaceChildren(...projects[form.elements.project.value].tasks.map(name => new Option(name, name, false, name === task)));
}

function openEntry(mode, values = {}) {
  dialogMode = mode;
  entryId = values.id;
  form.reset();
  document.querySelector('#dialog-title').textContent = { entry: 'Registrar horas', edit: 'Editar registro', start: 'Iniciar temporizador', stop: 'Guardar tiempo registrado' }[mode];
  document.querySelector('#entry-submit').textContent = mode === 'start' ? 'Iniciar' : 'Guardar registro';
  form.querySelector('[data-action="delete"]').hidden = mode !== 'edit';
  form.querySelector('.form-error').hidden = true;
  form.elements.project.replaceChildren(...Object.entries(projects).map(([id, project]) => new Option(project.name, id, false, values.project === id)));
  selectTasks(values.task);
  form.elements.date.value = values.date ?? (week === currentWeek ? today : week);
  form.elements.date.min = values.lockedWeek ?? week;
  form.elements.date.max = addDays(values.lockedWeek ?? week, 6);
  form.elements.duration.required = mode !== 'start';
  form.elements.duration.closest('label').hidden = mode === 'start';
  form.elements.duration.value = values.minutes ? formatMinutes(values.minutes) : '';
  form.elements.billable.checked = values.billable ?? true;
  form.elements.memo.value = values.memo ?? '';
  dialog.showModal();
}

function showTimer() {
  const readout = document.querySelector('#timer-value');
  if (!readout || !state.timer) return;
  const seconds = Math.max(0, Math.floor((Date.now() - state.timer.started) / 1000));
  readout.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
}

function changeStatus(key, newStatus, note) {
  const next = transition(state, key, newStatus, note);
  if (next) commit(next, { pending: 'Hoja enviada a revisión.', approved: 'Hoja aprobada.', returned: 'Hoja devuelta.' }[newStatus]);
}

function exportCsv() {
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(reportEntries(), state)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `tempo-horas-${today}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action, id, project, task, date, billable } = button.dataset;
  switch (action) {
    case 'previous': week = addDays(week, -7); render(); break;
    case 'next': week = addDays(week, 7); render(); break;
    case 'current': week = currentWeek; render(); break;
    case 'add': if (editable(state, week)) openEntry('entry'); break;
    case 'add-cell': if (editable(state, week)) openEntry('entry', { project, task, date, billable: billable === 'true' }); break;
    case 'edit': {
      const entry = state.entries.find(item => item.id === id);
      if (entry && editable(state, weekOf(entry.date))) openEntry('edit', entry);
      break;
    }
    case 'timer':
      if (editable(state, week)) openEntry('start');
      else notify('Selecciona una semana editable para iniciar el temporizador.');
      break;
    case 'stop': {
      const timer = state.timer;
      if (!timer) break;
      const minutes = Math.max(1, Math.round((Date.now() - timer.started) / 60000));
      openEntry('stop', { ...timer, minutes: Math.min(minutes, 1440), lockedWeek: timer.week });
      if (minutes > 1440) notify('El temporizador superó las 24 horas. Revisa la duración.');
      break;
    }
    case 'close': dialog.close(); break;
    case 'delete': {
      const entry = state.entries.find(item => item.id === entryId);
      if (entry && editable(state, weekOf(entry.date)) &&
        commit({ ...state, entries: state.entries.filter(item => item.id !== entryId) }, 'Registro eliminado.')) dialog.close();
      break;
    }
    case 'submit-week': changeStatus(week, 'pending'); break;
    case 'export': exportCsv(); break;
  }
});

document.addEventListener('change', event => {
  if (event.target === form.elements.project) selectTasks();
  if (event.target.id === 'review-week') { reviewWeek = event.target.value; render(); document.querySelector('#review-week')?.focus(); }
  if (event.target.id === 'report-filter') { reportFilter = event.target.value; render(); document.querySelector('#report-filter')?.focus(); }
});

document.addEventListener('submit', event => {
  if (event.target.id !== 'review-form') return;
  event.preventDefault();
  const note = event.target.elements.note;
  if (event.submitter.value === 'returned' && !note.value.trim()) {
    note.setCustomValidity('Escribe el motivo de devolución.');
    note.reportValidity();
    note.addEventListener('input', () => note.setCustomValidity(''), { once: true });
    return;
  }
  changeStatus(reviewWeek, event.submitter.value, event.submitter.value === 'returned' ? note.value : '');
});

form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(form);
  const entry = {
    project: fields.get('project'), task: fields.get('task'), date: fields.get('date'),
    billable: fields.has('billable'), memo: fields.get('memo').trim(),
  };
  const error = form.querySelector('.form-error');
  const entryWeek = weekOf(entry.date);
  const existing = state.entries.find(item => item.id === entryId);
  if (!editable(state, entryWeek) || (dialogMode === 'edit' && (!existing || !editable(state, weekOf(existing.date))))) {
    error.textContent = 'La hoja ya no está disponible para edición.';
    error.hidden = false;
    return;
  }
  if (dialogMode === 'start') {
    if (!state.timer && commit({ ...state, timer: { ...entry, week: entryWeek, started: Date.now() } }, 'Temporizador iniciado.')) dialog.close();
    return;
  }
  const minutes = parseMinutes(fields.get('duration'));
  if (!minutes) {
    error.textContent = 'Escribe una duración entre 0:01 y 24:00, por ejemplo 1:30.';
    error.hidden = false;
    return;
  }
  const dayMinutes = sumMinutes(state.entries.filter(item => item.date === entry.date && item.id !== entryId));
  if (dayMinutes + minutes > 1440) {
    error.textContent = 'El total del día no puede superar las 24 horas.';
    error.hidden = false;
    return;
  }
  if (dialogMode === 'stop' && !state.timer) {
    error.textContent = 'El temporizador se guardó en otra pestaña.';
    error.hidden = false;
    return;
  }
  const saved = { ...entry, minutes, employee: existing?.employee ?? 'ana', id: entryId ?? crypto.randomUUID() };
  const entries = state.entries.filter(item => item.id !== saved.id).concat(saved);
  if (commit({ ...state, entries, timer: dialogMode === 'stop' ? null : state.timer }, 'Registro guardado.')) dialog.close();
});

window.addEventListener('hashchange', render);
window.addEventListener('storage', event => {
  if (event.key === storageKey && event.newValue) {
    state = JSON.parse(event.newValue);
    state.planning ??= demoPlanning;
    render();
  }
});
setInterval(showTimer, 1000);
const planning = initPlanning({ today, currentWeek, weekLabel, state: () => state, commit, render, heading, escape });
render();
