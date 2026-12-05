/** One date style across the app, in the viewer's local time: 2026-12-05 and 2026-12-05 14:30. */
const pad = (n: number) => String(n).padStart(2, "0");

export function fmtDay(iso: string | number | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fmtDayTime(iso: string | number | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${fmtDay(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
