import { addDays, dateKey, parseDate, projects, sumMinutes, weekDays, weekOf } from './model.mjs';

export const roles = { senior: 'Senior', assistant: 'Asistente' };
export const staff = {
  ana: { name: 'Ana Martínez', initials: 'AM', role: 'senior' },
  mateo: { name: 'Mateo Ríos', initials: 'MR', role: 'senior' },
  lucia: { name: 'Lucía Torres', initials: 'LT', role: 'assistant' },
};
export const clients = [...new Set(Object.values(projects).map(project => project.client))].sort();
const workdayMinutes = [510, 510, 510, 510, 480, 0, 0];

export function seedPlanning(week) {
  const schedules = [
    ['ana', ['atlas', 'atlas', 'norte', 'norte', 'interno'], [8, 8, 8, 8, 4]],
    ['mateo', ['norte', 'norte', 'auditoria', 'auditoria', 'auditoria'], [8, 8, 8, 8, 12]],
    ['lucia', ['atlas', 'atlas', 'atlas'], [8, 8, 8]],
  ];
  const assignments = schedules.flatMap(([employee, engagements, hours]) =>
    engagements.map((project, day) => ({
      employee, project, date: addDays(week, day), minutes: hours[day] * 60,
    })));
  const budgets = [
    ['atlas', 'senior', 20], ['atlas', 'assistant', 26], ['norte', 'senior', 30],
    ['auditoria', 'senior', 30], ['interno', 'senior', 8],
  ].map(([project, role, hours]) => ({ week, project, role, minutes: hours * 60 }));
  return { assignments, budgets, capacity: {} };
}

export function matchesAssignment(a, b) {
  return a.employee === b.employee && a.date === b.date && a.project === b.project;
}

export function matchesBudget(a, b) {
  return a.week === b.week && a.project === b.project && a.role === b.role;
}

export function capacityKey(employee, date) {
  return `${employee}|${date}`;
}

export function calendarFor(planning, week) {
  const days = weekDays(week);
  return Object.entries(staff).map(([employee, person]) => {
    const daily = days.map((date, index) => {
      const assignments = planning.assignments.filter(item => item.employee === employee && item.date === date);
      const capacity = planning.capacity[capacityKey(employee, date)] ?? workdayMinutes[index];
      const assigned = sumMinutes(assignments);
      return { date, assignments, capacity, assigned, excess: Math.max(0, assigned - capacity) };
    });
    const capacity = daily.reduce((total, day) => total + day.capacity, 0);
    const assigned = daily.reduce((total, day) => total + day.assigned, 0);
    const internal = sumMinutes(daily.flatMap(day => day.assignments.filter(item => item.project === 'interno')));
    return {
      employee, person, daily, capacity, assigned, excess: Math.max(0, assigned - capacity),
      free: Math.max(0, capacity - assigned), billableRate: capacity ? Math.round((assigned - internal) * 100 / capacity) : null,
    };
  });
}

export function startOfMonth(date, offset = 0) {
  const start = parseDate(date);
  start.setMonth(start.getMonth() + offset, 1);
  return dateKey(start);
}

export function calendarForMonth(planning, date) {
  const start = startOfMonth(date);
  const end = startOfMonth(start, 1);
  const weeks = [];
  for (let week = weekOf(start); week < end; week = addDays(week, 7)) {
    const people = calendarFor(planning, week);
    const days = weekDays(week).map((date, index) => ({
      date, inMonth: date >= start && date < end,
      people: people.map(({ person, daily }) => ({ person, ...daily[index] })),
    }));
    weeks.push({ days, weeklyAlerts: people.filter(person => person.excess > 0).length });
  }
  return weeks;
}

export function planRows(planning, entries, { week, client, project, role }) {
  const byKey = new Map();
  function rowFor(projectId, roleId) {
    const key = `${projectId}|${roleId}`;
    if (!byKey.has(key)) {
      byKey.set(key, { project: projectId, role: roleId, budgeted: null, assigned: 0, actual: 0 });
    }
    return byKey.get(key);
  }
  for (const budget of planning.budgets) {
    if (week && budget.week !== week) continue;
    const row = rowFor(budget.project, budget.role);
    row.budgeted = (row.budgeted ?? 0) + budget.minutes;
  }
  for (const assignment of planning.assignments) {
    if (week && weekOf(assignment.date) !== week) continue;
    rowFor(assignment.project, staff[assignment.employee].role).assigned += assignment.minutes;
  }
  for (const entry of entries) {
    if (week && weekOf(entry.date) !== week) continue;
    const employee = staff[entry.employee ?? 'ana'];
    if (employee) rowFor(entry.project, entry.role ?? employee.role).actual += entry.minutes;
  }
  return [...byKey.values()].filter(row =>
    (!client || projects[row.project].client === client) && (!project || row.project === project) && (!role || row.role === role))
    .sort((a, b) => projects[a.project].client.localeCompare(projects[b.project].client, 'es') ||
      projects[a.project].name.localeCompare(projects[b.project].name, 'es') || roles[a.role].localeCompare(roles[b.role], 'es'));
}
