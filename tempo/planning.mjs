import { addDays, formatMinutes, parseDate, projects, weekDays, weekOf } from './model.mjs';
import { calendarFor, calendarForMonth, capacityKey, clients, matchesAssignment, matchesBudget, planRows, roles, staff, startOfMonth } from './planning-model.mjs';

const option = (value, name, selected) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${name}</option>`;
const projectOptions = (selected, client = '') => Object.entries(projects)
  .filter(([, project]) => !client || client === project.client)
  .map(([id, project]) => option(id, `${project.client} · ${project.name}`, selected)).join('');
const roleOptions = selected => Object.entries(roles).map(([id, name]) => option(id, name, selected)).join('');
const staffOptions = selected => Object.entries(staff).map(([id, person]) => option(id, person.name, selected)).join('');
const hours = minutes => `${formatMinutes(minutes)} h`;
const weekDay = new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric' });
const longDay = new Intl.DateTimeFormat('es-CO', { dateStyle: 'full' });
const monthYear = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' });
const shortWeekday = new Intl.DateTimeFormat('es-CO', { weekday: 'short' });

function budgetTable(rows) {
  if (!rows.length) return '<p class="empty-state">No hay horas para estos filtros. Puedes crear un presupuesto o una asignación.</p>';
  const totals = rows.reduce((sum, row) => ({
    budgeted: sum.budgeted + (row.budgeted ?? 0), assigned: sum.assigned + row.assigned, actual: sum.actual + row.actual,
    missing: sum.missing + Number(row.budgeted === null),
  }), { budgeted: 0, assigned: 0, actual: 0, missing: 0 });
  const body = Object.entries(Object.groupBy(rows, row => projects[row.project].client)).map(([client, items]) => `
    <tbody>
      <tr class="client-heading"><th colspan="7" scope="rowgroup">${client}</th></tr>
      ${items.map(row => {
        const remaining = row.budgeted === null ? null : row.budgeted - row.assigned;
        const balance = remaining === null ? '<span class="muted">Sin presupuesto</span>'
          : remaining < 0 ? `<span class="pill returned">Exceso ${hours(-remaining)}</span>` : hours(remaining);
        return `<tr><th scope="row">${projects[row.project].name}</th><td>${roles[row.role]}</td>
          <td>${row.budgeted === null ? '—' : hours(row.budgeted)}</td><td>${hours(row.assigned)}</td><td>${hours(row.actual)}</td>
          <td>${balance}</td><td><button class="button compact" data-plan="budget" data-project="${row.project}" data-role="${row.role}" aria-label="Editar presupuesto semanal de ${projects[row.project].name}, ${roles[row.role]}">Presupuesto semanal</button></td></tr>`;
      }).join('')}
    </tbody>`).join('');
  return `<div class="table-scroll"><table class="planning-table"><thead><tr>
    <th scope="col">Encargo</th><th scope="col">Cargo</th><th scope="col">Presupuestadas</th><th scope="col">Asignadas</th><th scope="col">Ejecutadas</th><th scope="col">Saldo por asignar</th><th scope="col"><span class="sr-only">Acciones</span></th>
    </tr></thead>${body}<tfoot><tr><th scope="row" colspan="2">Total visible</th><td>${totals.missing === rows.length ? '—' : hours(totals.budgeted)}${totals.missing > 0 && totals.missing < rows.length ? ' <small>(parcial)</small>' : ''}</td><td>${hours(totals.assigned)}</td><td>${hours(totals.actual)}</td><td colspan="2"></td></tr></tfoot></table></div>`;
}

function calendarTable(calendar, week, today, selectedDate) {
  const headers = weekDays(week).map(date =>
    `<th scope="col" data-week-date="${date}" tabindex="-1" class="${date === today || date === selectedDate ? 'today' : ''}">${weekDay.format(parseDate(date)).replaceAll('.', '')}</th>`).join('');
  const rows = calendar.map(({ employee, person, daily, capacity, assigned, excess, free, billableRate }) => {
    const cells = daily.map(day => {
      const dateLabel = longDay.format(parseDate(day.date));
      const assignments = day.assignments.map(item => {
        const project = projects[item.project];
        return `<button class="calendar-assignment ${project.color}" data-plan="assignment" data-edit data-employee="${employee}" data-date="${day.date}" data-project="${item.project}" aria-label="Editar ${project.name}, ${person.name}, ${dateLabel}">
          <span>${project.name}</span><strong>${hours(item.minutes)}</strong></button>`;
      }).join('');
      return `<td class="${day.excess ? 'calendar-over' : ''}">
        <div class="calendar-cell-top"><button class="capacity-button" data-plan="capacity" data-employee="${employee}" data-date="${day.date}" aria-label="Editar capacidad de ${person.name}, ${dateLabel}">${hours(day.capacity)} cap.</button>
        <button class="calendar-add" data-plan="assignment" data-employee="${employee}" data-date="${day.date}" aria-label="Asignar a ${person.name}, ${dateLabel}">＋</button></div>
        ${assignments || '<span class="calendar-empty">—</span>'}
        ${day.excess ? `<span class="over-day">Exceso ${hours(day.excess)}</span>` : ''}
      </td>`;
    }).join('');
    return `<tr><th scope="row"><span class="project"><span class="project-icon mint" aria-hidden="true">${person.initials}</span><span><strong>${person.name}</strong><small>${roles[person.role]}</small></span></span></th>
      ${cells}<td class="week-result"><strong>${formatMinutes(assigned)} / ${hours(capacity)}</strong>
      ${excess ? `<span class="pill returned">Exceso ${hours(excess)}</span>` : `<small>${hours(free)} libres</small>`}
      <small>${billableRate === null ? 'Cargabilidad sin capacidad' : `${billableRate}% cargable`}</small></td></tr>`;
  }).join('');
  return `<div class="table-scroll"><table class="planning-table calendar-table"><thead><tr><th scope="col">Funcionario</th>${headers}<th scope="col">Semana asignada / capacidad</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function monthTable(weeks, selectedDate, today) {
  const headers = weeks[0].days.map(({ date }) =>
    `<th scope="col">${shortWeekday.format(parseDate(date)).replaceAll('.', '')}</th>`).join('');
  const rows = weeks.map(({ days }) => `<tr>${days.map(day => {
    if (!day.inMonth) return '<td class="month-outside"></td>';
    const { date, people } = day;
    const assigned = people.filter(person => person.assigned > 0);
    return `<td data-month-date="${date}" class="${assigned.some(person => person.excess) ? 'calendar-over' : ''}">
      <button class="month-day ${date === selectedDate ? 'month-selected' : ''}" data-plan="open-day" data-date="${date}"
        ${date === today ? 'aria-current="date"' : ''} aria-label="Abrir semana del ${longDay.format(parseDate(date))}">${parseDate(date).getDate()}</button>
      ${assigned.map(({ person, assigned, excess, assignments }) => `<div class="month-person">
        <div><strong>${person.name}</strong><span>${hours(assigned)}</span></div>
        <small>${assignments.map(item => projects[item.project].name).join(' · ')}</small>
        ${excess ? `<small class="over-day">Exceso ${hours(excess)}</small>` : ''}
      </div>`).join('')}
    </td>`;
  }).join('')}</tr>`).join('');
  return `<div class="table-scroll month-scroll" tabindex="0" aria-label="Vista mensual desplazable">
    <table class="planning-table month-table" aria-label="Asignaciones del mes"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>
  </div>`;
}

function parseHours(value, maximum, minimum = 0) {
  const match = /^(\d{1,5})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2] ?? 0);
  return minutes >= minimum && minutes <= maximum ? minutes : null;
}

export function initPlanning({ today, currentWeek, weekLabel, state, commit, render, heading, escape }) {
  let selectedDate = today;
  let week = currentWeek;
  let calendarView = 'week';
  let filters = { client: '', project: '', role: '', scope: 'week' };
  let editing;
  let opener;
  const dialog = document.querySelector('#planning-dialog');
  const form = dialog.querySelector('form');
  const editor = dialog.querySelector('.planning-fields');
  const error = dialog.querySelector('.form-error');
  const removeButton = dialog.querySelector('[data-plan="remove"]');

  function selectDate(date) {
    selectedDate = date;
    week = weekOf(date);
  }

  function view() {
    const { planning, entries } = state();
    const rows = planRows(planning, entries, { ...filters, week: filters.scope === 'week' ? week : null });
    const monthly = calendarView === 'month';
    const calendar = monthly ? calendarForMonth(planning, selectedDate) : calendarFor(planning, week);
    const overDaily = monthly
      ? calendar.flatMap(item => item.days.filter(day => day.inMonth).flatMap(day => day.people)).filter(day => day.excess).length
      : calendar.flatMap(person => person.daily).filter(day => day.excess).length;
    const overWeekly = monthly
      ? calendar.reduce((total, item) => total + item.weeklyAlerts, 0) : calendar.filter(person => person.excess).length;
    const navigation = `<div class="segmented">
      <button class="button icon" data-plan="previous" aria-label="${monthly ? 'Mes anterior' : 'Semana anterior'}">‹</button>
      <button class="button" data-plan="current">${monthly ? 'Este mes' : 'Esta semana'}</button>
      <button class="button icon" data-plan="next" aria-label="${monthly ? 'Mes siguiente' : 'Semana siguiente'}">›</button>
    </div>`;
    return heading('CARGABILIDAD', 'Planificación', 'Distribuye horas por encargo y revisa la capacidad de cada funcionario.',
      '<button class="button" data-plan="budget">Presupuestar horas</button><button class="button primary" data-plan="assignment">＋ Asignar horas</button>') + `
      <div class="plan-toolbar">
        <div><strong>${weekLabel(week)}</strong><span class="muted">${monthly ? 'Semana del resumen' : 'Semana de planificación'}</span></div>
        <div class="plan-navigation">
          <form id="plan-jump">
            <label for="plan-jump-date">Ir ${monthly ? 'al mes' : 'a la semana'} de</label>
            <input id="plan-jump-date" name="date" type="date" value="${monthly ? selectedDate : week}" required>
            <button class="button" aria-label="${monthly ? 'Mostrar mes elegido' : 'Mostrar semana elegida'}">Ir</button>
          </form>
          ${monthly ? '' : navigation}
        </div>
      </div>
      <section class="panel plan-panel" aria-labelledby="plan-budget-title">
        <div class="panel-heading"><div><h2 id="plan-budget-title">Horas por cliente, encargo y cargo</h2><span class="muted">Las horas ejecutadas se actualizan con los registros guardados en Mi hoja.</span></div></div>
        <div class="plan-filters">
          <div><label for="plan-client">Cliente</label><select id="plan-client">${option('', 'Todos', filters.client)}${clients.map(client => option(escape(client), escape(client), escape(filters.client))).join('')}</select></div>
          <div><label for="plan-project">Encargo</label><select id="plan-project">${option('', 'Todos', filters.project)}${projectOptions(filters.project, filters.client)}</select></div>
          <div><label for="plan-role">Cargo</label><select id="plan-role">${option('', 'Todos', filters.role)}${roleOptions(filters.role)}</select></div>
          <div><label for="plan-scope">Período del resumen</label><select id="plan-scope">${option('week', 'Semana seleccionada', filters.scope)}${option('all', 'Acumulado de encargos', filters.scope)}</select></div>
        </div>
        ${budgetTable(rows)}
      </section>
      <section class="panel plan-panel" aria-labelledby="plan-calendar-title">
        <div class="panel-heading"><div><h2 id="plan-calendar-title">Calendario de asignaciones</h2><span class="muted">El calendario suma todos los encargos y las actividades internas.</span></div>
          <div class="calendar-controls">
            <div class="segmented" role="group" aria-label="Vista del calendario">
              <button class="button" data-plan="view-week" aria-pressed="${!monthly}">Semana</button>
              <button class="button" data-plan="view-month" aria-pressed="${monthly}">Mes</button>
            </div>
            <div class="calendar-alerts" aria-label="Alertas de sobreasignación">
              <span class="pill ${overDaily ? 'returned' : 'approved'}">${overDaily} ${overDaily === 1 ? 'alerta diaria' : 'alertas diarias'}</span>
              <span class="pill ${overWeekly ? 'returned' : 'approved'}">${overWeekly} ${overWeekly === 1 ? 'alerta semanal' : 'alertas semanales'}</span>
            </div>
          </div>
        </div>
        ${monthly ? `<div class="calendar-month-nav"><strong>${monthYear.format(parseDate(selectedDate))}</strong>${navigation}</div>
          ${monthTable(calendar, selectedDate, today)}` : calendarTable(calendar, week, today, selectedDate)}
        <div class="panel-footer"><span class="muted">${monthly
          ? 'Selecciona un día para ver su semana y editar las asignaciones. Las alertas semanales incluyen las semanas que cruzan de mes.'
          : 'Selecciona la capacidad de un día para ajustar la jornada o registrar una ausencia.'}</span></div>
      </section>`;
  }

  function open(kind, button) {
    opener = button;
    const defaultDate = calendarView === 'month' ? selectedDate : week === currentWeek ? today : week;
    const { project = '', role = '', employee = 'ana', date = defaultDate } = button.dataset;
    const { planning } = state();
    let current;
    if (kind === 'budget') current = planning.budgets.find(item => matchesBudget(item, { week, project, role }));
    if (kind === 'assignment' && button.hasAttribute('data-edit')) {
      current = planning.assignments.find(item => matchesAssignment(item, { employee, project, date }));
    }
    if (kind === 'capacity') current = calendarFor(planning, week).find(row => row.employee === employee).daily.find(day => day.date === date);

    editing = { kind, current, employee, date };
    error.hidden = true;
    const titles = { budget: 'Presupuesto semanal', assignment: current ? 'Editar asignación' : 'Asignar horas', capacity: 'Capacidad diaria' };
    dialog.querySelector('h2').textContent = titles[kind];
    const duration = (value, label = 'Horas (h:mm)') => `<label>${label}<input name="duration" required maxlength="8" autocomplete="off" placeholder="8:30" value="${value === undefined ? '' : formatMinutes(value)}"></label>`;
    const selectProject = `<label>Encargo<select required name="project"><option value="">Selecciona un encargo</option>${projectOptions(project || filters.project)}</select></label>`;
    const period = `<p class="muted">Semana del ${weekLabel(week)}</p>`;
    if (kind === 'budget') {
      editor.innerHTML = period + selectProject + `<label>Cargo<select required name="role">${roleOptions(role || filters.role)}</select></label>` + duration(current?.minutes);
      removeButton.hidden = !current;
    }
    if (kind === 'assignment') {
      editor.innerHTML = `<label>Funcionario<select required name="employee">${staffOptions(employee)}</select></label>` + selectProject +
        `<label>Fecha<input name="date" type="date" value="${date}" required></label>` + duration(current?.minutes);
      removeButton.hidden = !current;
    }
    if (kind === 'capacity') {
      editor.innerHTML = `<p class="muted">${staff[employee].name} · ${longDay.format(parseDate(date))}</p>` + duration(current.capacity, 'Capacidad disponible (h:mm)');
      removeButton.hidden = planning.capacity[capacityKey(employee, date)] === undefined;
    }
    removeButton.textContent = kind === 'capacity' ? 'Restaurar jornada' : 'Eliminar';
    dialog.showModal();
  }

  function updatePlanning(next, message, date = selectedDate) {
    const previousDate = selectedDate;
    selectDate(date);
    if (commit({ ...state(), planning: next }, message)) dialog.close();
    else selectDate(previousDate);
  }

  function remove() {
    const { kind, current, employee, date } = editing;
    const { planning } = state();
    if (kind === 'budget' && current) {
      updatePlanning({ ...planning, budgets: planning.budgets.filter(item => !matchesBudget(item, current)) }, 'Presupuesto eliminado.');
    }
    if (kind === 'assignment' && current) {
      updatePlanning({ ...planning, assignments: planning.assignments.filter(item => !matchesAssignment(item, current)) }, 'Asignación eliminada.');
    }
    if (kind === 'capacity') {
      const capacity = { ...planning.capacity };
      delete capacity[capacityKey(employee, date)];
      updatePlanning({ ...planning, capacity }, 'Jornada restaurada.');
    }
  }

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(form);
    const { kind, current, employee, date } = editing;
    const { planning } = state();
    const minutes = parseHours(values.get('duration'), kind === 'budget' ? 9999 * 60 + 59 : 1440, kind === 'assignment' ? 1 : 0);
    if (minutes === null) {
      showError(kind === 'budget' ? 'Escribe horas y minutos en formato h:mm, por ejemplo 120:30.'
        : `Escribe una duración entre ${kind === 'capacity' ? '0:00' : '0:01'} y 24:00.`);
      return;
    }
    if (kind === 'budget') {
      const budget = { week, project: values.get('project'), role: values.get('role'), minutes };
      const budgets = planning.budgets.filter(item => !current || !matchesBudget(item, current));
      if (budgets.some(item => matchesBudget(item, budget))) {
        showError('Ya existe un presupuesto semanal para ese encargo y cargo. Ábrelo desde la tabla para editarlo.');
        return;
      }
      updatePlanning({ ...planning, budgets: [...budgets, budget] }, 'Presupuesto guardado.');
    }
    if (kind === 'assignment') {
      const assignment = { employee: values.get('employee'), project: values.get('project'), date: values.get('date'), minutes };
      const assignments = planning.assignments.filter(item => !current || !matchesAssignment(item, current));
      if (assignments.some(item => matchesAssignment(item, assignment))) {
        showError('Ya existe una asignación para ese funcionario, encargo y día. Abre su registro en el calendario para editarla.');
        return;
      }
      updatePlanning({ ...planning, assignments: [...assignments, assignment] }, 'Asignación guardada.', assignment.date);
    }
    if (kind === 'capacity') {
      updatePlanning({ ...planning, capacity: { ...planning.capacity, [capacityKey(employee, date)]: minutes } }, 'Capacidad actualizada.');
    }
  });

  document.addEventListener('submit', event => {
    if (event.target.id !== 'plan-jump') return;
    event.preventDefault();
    selectDate(event.target.elements.date.value);
    render();
    document.querySelector('#plan-jump-date')?.focus();
  });

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-plan]');
    if (!button) return;
    const action = button.dataset.plan;
    if (['previous', 'current', 'next'].includes(action)) {
      const step = action === 'previous' ? -1 : 1;
      selectDate(action === 'current' ? today : calendarView === 'month'
        ? startOfMonth(selectedDate, step) : addDays(selectedDate, step * 7));
      render();
      document.querySelector(`[data-plan="${action}"]`)?.focus();
    }
    if (action === 'view-week' || action === 'view-month') {
      calendarView = action === 'view-month' ? 'month' : 'week';
      render();
      document.querySelector(`[data-plan="${action}"]`)?.focus();
    }
    if (action === 'open-day') {
      selectDate(button.dataset.date);
      calendarView = 'week';
      render();
      document.querySelector(`[data-week-date="${selectedDate}"]`)?.focus();
    }
    if (['assignment', 'budget', 'capacity'].includes(action)) open(action, button);
    if (action === 'remove') remove();
    if (action === 'close') dialog.close();
  });

  document.addEventListener('change', event => {
    const field = { 'plan-client': 'client', 'plan-project': 'project', 'plan-role': 'role', 'plan-scope': 'scope' }[event.target.id];
    if (!field) return;
    filters[field] = event.target.value;
    if (field === 'client' && filters.project && filters.client && projects[filters.project].client !== filters.client) filters.project = '';
    render();
    document.getElementById(event.target.id)?.focus();
  });

  dialog.addEventListener('close', () => {
    if (opener?.isConnected) opener.focus();
    else document.querySelector('[data-plan="assignment"]')?.focus({ preventScroll: true });
  });

  return view;
}
