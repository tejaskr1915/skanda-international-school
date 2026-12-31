export function parseTimeToMinutes(raw: string): number {
  const s = String(raw || '').trim().toUpperCase();
  const ampmMatch = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    const mer = ampmMatch[3];
    if (h === 12) h = mer === 'AM' ? 0 : 12;
    else if (mer === 'PM') h += 12;
    return h * 60 + m;
  }
  const [h, m] = s.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return NaN;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMins: number): string {
  const h = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const m = String(totalMins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatHHMMTo12h(raw: string): string {
  const mins = parseTimeToMinutes(raw);
  if (Number.isNaN(mins)) return String(raw || '—');
  const h24 = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  const mer = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${m} ${mer}`;
}

export function getTodayIstDate(): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function formatIstTimestamp(iso?: string | Date | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return '';
  }
}

export const PTM_IST_TIME_OPTIONS: { label: string; value: string }[] = (() => {
  const list: { label: string; value: string }[] = [];
  for (let mins = 7 * 60; mins <= 19 * 60 + 30; mins += 10) {
    const hhmm = formatMinutesToHHMM(mins);
    list.push({ label: formatHHMMTo12h(hhmm), value: hhmm });
  }
  return list;
})();
