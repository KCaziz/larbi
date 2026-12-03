import { CATEGORY_NAMES } from '../constants/finCategoryNames.js';
import { CATEGORY_FAMILY_CODES } from '../constants/finCategories.js';

// The official categories in the reading language (2026-12-03). The labels are
// stored once, in French, as the client wrote them; the page says which
// language it reads (`X-Lang`) and the answer carries the translated labels.
//
// Only what IS a category is translated — never a name the person typed (a
// goal, an account, a recurrence), which an edit form would otherwise save
// back translated:
//   - an object under a `category` key, or with a category `family` / `key`;
//   - a breakdown or envelope line (a `categoryId` and no amount of its own);
//   - a family of the picker (`code` of a category family);
//   - the `group` / `categoryGroup` fields, always category groups.
const OWN_FIELDS = ['value', 'target', 'frequency', 'amount', 'kind', 'allocated', 'occurredAt', 'monthlyContribution'];
// Fields that always hold a category or a category group.
const GROUP_FIELDS = new Set(['group', 'categoryGroup', 'categoryLabel', 'enveloppe']);

function categoryLike(object, parentKey) {
  // An envelope is named after its category or group, never by the person.
  if (parentKey === 'category' || parentKey === 'categorie' || parentKey === 'enveloppes') return true;
  if (typeof object.family === 'string' || (typeof object.key === 'string' && object.key.includes('.') && 'label' in object && 'icon' in object)) return true;
  if (typeof object.code === 'string' && CATEGORY_FAMILY_CODES.includes(object.code) && Array.isArray(object.categories)) return true;
  return 'categoryId' in object && !OWN_FIELDS.some((field) => field in object);
}

export function translateCategories(value, names, parentKey = null, depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => translateCategories(item, names, parentKey, depth + 1));
  if (value instanceof Date) return value;
  const isCategory = categoryLike(value, parentKey);
  const out = {};
  for (const [key, field] of Object.entries(value)) {
    if (typeof field === 'string' && ((key === 'label' && isCategory) || GROUP_FIELDS.has(key))) out[key] = names[field] ?? field;
    else out[key] = translateCategories(field, names, key, depth + 1);
  }
  return out;
}

export function categoryLanguage(req, res, next) {
  const language = String(req.get('X-Lang') ?? '').slice(0, 2);
  const names = CATEGORY_NAMES[language];
  if (!names) return next();
  const json = res.json.bind(res);
  res.json = (body) => json(translateCategories(body, names));
  return next();
}
