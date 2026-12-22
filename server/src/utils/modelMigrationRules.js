/**
 * test.txt V2-V, SOC-F007 (2026-12-23): moving a project to a revised model.
 * Nothing the team wrote is destroyed: a section or a field the new model no longer has is set aside in the archive
 * (or carried to a section the user names), and the sections both models share keep what was entered.
 */

const sameField = (a, b) => a.key === b.key;

/** What changes between two models: sections gone, sections new, and the fields that moved in the shared ones. */
export function diffModels(from, to) {
  const fromById = new Map(from.map((s) => [s.id, s]));
  const toById = new Map(to.map((s) => [s.id, s]));
  const removed = from.filter((s) => !toById.has(s.id)).map((s) => s.id);
  const added = to.filter((s) => !fromById.has(s.id)).map((s) => s.id);
  const changed = [];
  for (const s of to) {
    const old = fromById.get(s.id);
    if (!old) continue;
    const fieldsAdded = s.fields.filter((f) => !old.fields.some((o) => sameField(o, f))).map((f) => f.key);
    const fieldsRemoved = old.fields.filter((o) => !s.fields.some((f) => sameField(o, f))).map((o) => o.key);
    const typeChanged = s.fields.filter((f) => old.fields.some((o) => sameField(o, f) && o.type !== f.type)).map((f) => f.key);
    if (old.list !== s.list || fieldsAdded.length || fieldsRemoved.length || typeChanged.length) {
      changed.push({ id: s.id, listChanged: old.list !== s.list, fieldsAdded, fieldsRemoved, typeChanged });
    }
  }
  return { removed, added, changed };
}

const hasData = (value) => (Array.isArray(value) ? value.length > 0 : value && typeof value === 'object' && Object.keys(value).length > 0);

/** A value is carried to a field only when its type and options still accept it. */
function fits(field, value) {
  switch (field.type) {
    case 'text': return typeof value === 'string';
    case 'date': return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    case 'amount': case 'int': return Number.isInteger(value);
    case 'pct': return typeof value === 'number';
    case 'bool': return typeof value === 'boolean';
    case 'select': return field.options.includes(value);
    default: return false;
  }
}

/** The sections of the old file that lose data and so need a choice. */
export function choicesNeeded(data, diff) {
  return diff.removed.filter((id) => hasData(data?.[id]));
}

/**
 * `choices[sectionId]` is 'archiver' or 'vers:<target section>'. Returns the new file, what was set aside, and a report.
 * A list section moved into a record section (or the reverse) is refused by the caller: only like for like is carried.
 */
export function migrate(data, from, to, choices = {}) {
  const toById = new Map(to.map((s) => [s.id, s]));
  const fromById = new Map(from.map((s) => [s.id, s]));
  const out = {};
  const archive = {};
  const report = [];
  const keepRow = (section, row, into) => {
    const kept = {};
    const aside = {};
    for (const [k, v] of Object.entries(row ?? {})) {
      const field = section.fields.find((f) => f.key === k);
      if (field && fits(field, v)) kept[k] = v;
      else aside[k] = v;
    }
    if (Object.keys(aside).length) report.push({ section: into, aside: Object.keys(aside) });
    return { kept, aside };
  };
  for (const [id, value] of Object.entries(data ?? {})) {
    const target = toById.get(id);
    if (target) {
      if (Array.isArray(value) !== target.list) { archive[id] = value; report.push({ section: id, aside: ['*'], reason: 'shapeChanged' }); continue; }
      if (target.list) {
        const rows = value.map((r) => keepRow(target, r, id));
        out[id] = rows.map((r) => r.kept);
        const leftovers = rows.map((r) => r.aside).filter((a) => Object.keys(a).length);
        if (leftovers.length) archive[id] = leftovers;
      } else {
        const { kept, aside } = keepRow(target, value, id);
        out[id] = kept;
        if (Object.keys(aside).length) archive[id] = aside;
      }
      continue;
    }
    if (!hasData(value)) continue;
    const choice = choices[id];
    const dest = typeof choice === 'string' && choice.startsWith('vers:') ? toById.get(choice.slice(5)) : null;
    if (dest && fromById.get(id) && Array.isArray(value) === dest.list) {
      const pieces = Array.isArray(value) ? value.map((r) => keepRow(dest, r, dest.id)) : [keepRow(dest, value, dest.id)];
      const merged = Array.isArray(value) ? pieces.map((p) => p.kept) : pieces[0].kept;
      out[dest.id] = dest.list ? [...(out[dest.id] ?? []), ...merged] : { ...(out[dest.id] ?? {}), ...merged };
      const left = pieces.map((p) => p.aside).filter((a) => Object.keys(a).length);
      if (left.length) archive[id] = left;
    } else archive[id] = value;
  }
  return { data: out, archive, report };
}
