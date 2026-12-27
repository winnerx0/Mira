import type { TFunction } from 'i18next';

function calendarDay(date: Date) {
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
}

export function formatDisplayDate(
  timestamp: number,
  locale: string,
  t: TFunction,
  now = new Date(),
) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return '';
  const days = calendarDay(now) - calendarDay(date);
  if (days === 0) return t('date_today');
  if (days === 1) return t('date_yesterday');
  if (days > 1 && days < 7) return t('date_days_ago', { count: days });
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
