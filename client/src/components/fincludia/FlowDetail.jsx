import { useTranslation } from 'react-i18next';
import { formatAmount } from '../../lib/format.js';

// R32 (client, 2026-12-05): « le flux doit traduire toutes les opérations qui entrent et sortent du
// compte ». Under the net flow, what makes it beside income and spending: the transfers in and out,
// the money set aside for a goal or taken back. Only the lines that are not zero.
export const FLOW_PARTS = [
  ['virementsEntrants', 'transfersIn', 1],
  ['virementsSortants', 'transfersOut', -1],
  ['epargneReprise', 'savingsBack', 1],
  ['epargneMise', 'savingsSet', -1],
];

export default function FlowDetail({ detail, currency }) {
  const { t, i18n } = useTranslation();
  if (!detail) return null;
  const rows = FLOW_PARTS.filter(([key]) => detail[key] > 0);
  if (rows.length === 0) return null;
  return (
    <ul className="fin-hint flow-detail">
      {rows.map(([key, label, sign]) => (
        <li key={key}>
          {t(`flowDetail.${label}`)} : {sign < 0 ? '−' : '+'}
          {formatAmount(i18n.language, detail[key], currency)}
        </li>
      ))}
    </ul>
  );
}
