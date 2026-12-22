import { useTranslation } from 'react-i18next';

// 22/12 (REC-121, 182, 183): a text filter over an admin list already loaded.
export default function ListFilter({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <p role="search">
      <label>
        {t('admin.listFilter.label')}{' '}
        <input type="search" value={value} onChange={(e) => onChange(e.target.value)} maxLength={100} placeholder={t('admin.listFilter.placeholder')} />
      </label>
    </p>
  );
}
