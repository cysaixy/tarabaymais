
// ─── Predictions ──────────────────────────────────────────────────────────

const DAY_NAMES = ["Linggo", "Lunes", "Martes", "Miyerkules", "Huwebes", "Biyernes", "Sabado"];

/** "Ngayon", "Bukas", or the weekday name for a YYYY-MM-DD date. */
export function dayLabel(date: string, todayDate: string): string {
  if (date === todayDate) return "Ngayon";
  const d = new Date(`${date}T00:00:00`);
  const t = new Date(`${todayDate}T00:00:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (diff === 1) return "Bukas";
  return DAY_NAMES[d.getDay()] ?? date;
}

/** "Alas-3 ng hapon" style label for an ISO local time. */
export function hourLabel(isoLocal: string): string {
  const hour = Number(isoLocal.slice(11, 13));
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const part =
    hour < 5 ? "madaling-araw" : hour < 12 ? "umaga" : hour < 13 ? "tanghali" : hour < 18 ? "hapon" : "gabi";
  return `${h12} ng ${part}`;
}
