export const toSlotKey = (date) => {
  const d = new Date(date);
  return `${d.toISOString().slice(0, 16)}Z`;
};

export const buildSlotKeysForRange = (startAt, endAt, stepMinutes) => {
  const startMs = new Date(startAt).getTime();
  const endMs = new Date(endAt).getTime();
  const stepMs = stepMinutes * 60 * 1000;

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || stepMs <= 0) {
    return [];
  }

  const keys = [];
  for (let cursor = startMs; cursor < endMs; cursor += stepMs) {
    keys.push(toSlotKey(cursor));
  }
  return keys;
};

export const parseUtcDateStart = (dateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const computeSlotUnitPricePaise = ({ resource, slotStartAt }) => {
  const date = new Date(slotStartAt);
  const day = date.getUTCDay();
  const isWeekend = day === 0 || day === 6;

  let unitPrice = resource.pricing.basePricePaise;
  if (isWeekend && resource.pricing.weekendPricePaise != null) {
    unitPrice = resource.pricing.weekendPricePaise;
  }

  const minuteOfDay = date.getUTCHours() * 60 + date.getUTCMinutes();
  const peakHours = resource.pricing.peakHours || [];
  const inPeak = peakHours.some(
    (win) => minuteOfDay >= win.startMinute && minuteOfDay < win.endMinute
  );
  if (inPeak && resource.pricing.peakPricePaise != null) {
    unitPrice = Math.max(unitPrice, resource.pricing.peakPricePaise);
  }

  return unitPrice;
};
