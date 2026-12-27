/**
 * test.txt V2-U, SOC-F026 (2026-12-23): the load of each person against the capacity a manager declared.
 * Hours are compared with hours only. A person whose capacity nobody declared is shown « capacité non renseignée »:
 * the server never guesses a number of hours and never raises an overload on a missing figure.
 */

const round = (n) => Math.round(n * 100) / 100;

/**
 * `tasks`: { ownerName, effortHours, status }. `capacity`: [{ name, hours }] (hours available over the project).
 * planned = the effort still to do (every task not yet accepted); done = the effort of accepted tasks; a task without an estimate
 * is counted apart and adds nothing.
 */
export function loadOf(tasks, capacity) {
  const people = new Map();
  const slot = (name) => {
    if (!people.has(name)) people.set(name, { name, planned: 0, done: 0, withoutEstimate: 0, tasks: 0 });
    return people.get(name);
  };
  const unassigned = { tasks: 0, withoutEstimate: 0, hours: 0 };
  for (const task of tasks) {
    const open = task.status !== 'accepted';
    const hours = typeof task.effortHours === 'number' && task.effortHours >= 0 ? task.effortHours : null;
    if (!task.ownerName) {
      unassigned.tasks += 1;
      if (hours === null) unassigned.withoutEstimate += 1;
      else if (open) unassigned.hours += hours;
      continue;
    }
    const row = slot(task.ownerName.trim());
    row.tasks += 1;
    if (hours === null) row.withoutEstimate += 1;
    else if (open) row.planned += hours;
    else row.done += hours;
  }
  const declared = new Map((capacity ?? []).map((c) => [c.name.trim(), c.hours]));
  for (const name of declared.keys()) slot(name);
  const rows = [...people.values()].map((row) => {
    const cap = declared.has(row.name) ? declared.get(row.name) : null;
    const total = row.planned + row.done;
    const status = cap === null ? 'unknown' : total > cap ? 'overload' : 'ok';
    return { ...row, planned: round(row.planned), done: round(row.done), capacity: cap, remaining: cap === null ? null : round(cap - total), status };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name));
  return { people: rows, unassigned: { ...unassigned, hours: round(unassigned.hours) }, overloaded: rows.filter((r) => r.status === 'overload').map((r) => r.name) };
}

/**
 * TST-00124 (2026-12-24): the need of a new team member. The hours to cover are what the overloaded people carry above their capacity
 * plus the hours of the tasks nobody owns; they are divided by the average capacity of the declared team. With no declared capacity,
 * nothing is guessed: the number of people is « non calculé ».
 */
export function teamNeed(load) {
  const over = load.people.filter((p) => p.status === 'overload').reduce((s, p) => s + (p.planned + p.done - p.capacity), 0);
  const toCover = round(over + load.unassigned.hours);
  const caps = load.people.map((p) => p.capacity).filter((c) => typeof c === 'number' && c > 0);
  const perPerson = caps.length > 0 ? round(caps.reduce((a, b) => a + b, 0) / caps.length) : null;
  return { heuresACouvrir: toCover, heuresParPersonne: perPerson, personnesAAjouter: toCover <= 0 ? 0 : perPerson === null ? null : Math.ceil(toCover / perPerson) };
}
