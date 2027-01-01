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
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  const utc = `${date.toISOString().slice(11, 16)} UTC`;
  return { local, utc };
}

export function formatSlotRange(iso: string | Date, durationMinutes = 60): string {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return '—';
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  const fmt = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}
