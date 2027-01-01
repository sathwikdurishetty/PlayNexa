export function formatCurrencyINR(paise: number | null | undefined): string {
  const value = Number(paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatSlotTime(iso: string | Date): { local: string; utc: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { local: '—', utc: '—' };
  }
  const local = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  const utc = `${date.toISOString().slice(11, 16)} UTC`;
  return { local, utc };
}
