export const projects = {
  atlas: { name: 'Implementación Atlas', client: 'Grupo Atlas', color: 'mint', tasks: ['Configuración ERP', 'Validación funcional'] },
  norte: { name: 'Portal Norte', client: 'Comercial Norte', color: 'lilac', tasks: ['Diseño y desarrollo', 'Revisión con cliente'] },
  auditoria: { name: 'Auditoría financiera', client: 'Grupo Atlas', color: 'mint', tasks: ['Pruebas de auditoría', 'Revisión de papeles de trabajo'] },
  interno: { name: 'Operaciones internas', client: 'Tempo', color: 'sand', tasks: ['Reuniones y coordinación', 'Capacitación'] },
};

export const statuses = {
  draft: 'Borrador', pending: 'En revisión', approved: 'Aprobada', returned: 'Devuelta',
};

export function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDate(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(key, amount) {
  const date = parseDate(key);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}

export function weekOf(key) {
  return addDays(key, -((parseDate(key).getDay() + 6) % 7));
}

export function weekDays(week) {
  return Array.from({ length: 7 }, (_, index) => addDays(week, index));
}

export function formatMinutes(minutes) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

export function parseMinutes(value) {
  const match = /^(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2] ?? 0);
  return minutes >= 1 && minutes <= 1440 ? minutes : null;
}

export function sumMinutes(entries) {
  return entries.reduce((total, entry) => total + entry.minutes, 0);
}

export function statusOf(state, week) {
  return state.weeks[week]?.status ?? 'draft';
}

export function editable(state, week) {
  return ['draft', 'returned'].includes(statusOf(state, week));
}

export function entriesFor(state, week) {
  return state.entries.filter(entry => weekOf(entry.date) === week);
}

export function transition(state, week, status, note = '') {
  const current = statusOf(state, week);
  const entries = entriesFor(state, week);
  const allowed = { draft: ['pending'], pending: ['approved', 'returned'], returned: ['pending'], approved: [] };
  if (!allowed[current].includes(status) || entries.length === 0 || state.timer?.week === week) return null;
  if (status === 'returned' && !note.trim()) return null;
  return { ...state, weeks: { ...state.weeks, [week]: { status, note: note.trim() } } };
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function toCsv(entries, state) {
  const rows = [['Fecha', 'Empleado', 'Cliente', 'Proyecto', 'Tarea', 'Duración', 'Minutos', 'Facturable', 'Estado', 'Descripción']];
  for (const entry of entries) {
    const project = projects[entry.project];
    rows.push([entry.date, 'Ana Martínez', project.client, project.name, entry.task, formatMinutes(entry.minutes), entry.minutes, entry.billable ? 'Sí' : 'No', statuses[statusOf(state, weekOf(entry.date))], entry.memo]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}

export function seed(week) {
  const definitions = [
    ['atlas', 0, true, [180, 240, 180, 225, 0]],
    ['norte', 0, true, [120, 120, 150, 120, 0]],
    ['interno', 0, false, [60, 60, 90, 60, 0]],
    ['atlas', 1, true, [120, 60, 60, 0, 0]],
  ];
  const entries = [week, addDays(week, -7)].flatMap((start, offset) =>
    definitions.flatMap(([project, task, billable, minutes], row) =>
      minutes.flatMap((length, day) => length ? [{
        id: `demo-${offset}-${row}-${day}`, project, task: projects[project].tasks[task], billable,
        date: addDays(start, day), minutes: length, memo: '',
      }] : [])));
  return { entries, weeks: { [addDays(week, -7)]: { status: 'pending', note: '' } }, timer: null };
}
