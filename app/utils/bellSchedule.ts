export function parseIstTimeToMinutes(raw: string): number | null {
  const s = String(raw || '').trim();
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (m12) {
    let h = Number(m12[1]);
    const m = Number(m12[2]);
    const ampm = m12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (ampm === 'AM' && h === 12) h = 0;
    if (ampm === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  const m24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const h = Number(m24[1]);
    const m = Number(m24[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

export function formatMinutesToIst(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;
}

export function createPeriodRowId(): string {
  return `period_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isBreakRow(label: string): boolean {
  return /\b(break|lunch|recess|assembly)\b/i.test(String(label || ''));
}

export function getNextBellPeriod(existing: Array<{ label?: string; period?: string; time?: string }>): {
  id: string;
  label: string;
  time: string;
} {
  const instructionalCount = existing.filter((row) => !isBreakRow(row.label ?? row.period ?? '')).length;
  const nextNumber = instructionalCount + 1;

  let startMinutes = 9 * 60; // fallback 09:00 AM
  if (existing.length > 0) {
    const lastTime = String(existing[existing.length - 1]?.time || '');
    const parts = lastTime.split('-').map((p) => p.trim());
    const lastEnd = parts.length >= 2 ? parseIstTimeToMinutes(parts[parts.length - 1]) : parseIstTimeToMinutes(parts[0]);
    if (lastEnd !== null) {
      startMinutes = lastEnd;
    }
  }
  const endMinutes = startMinutes + 45;
  return {
    id: createPeriodRowId(),
    label: `Period ${nextNumber}`,
    time: `${formatMinutesToIst(startMinutes)} - ${formatMinutesToIst(endMinutes)}`,
  };
}
