/** One date style across the app, in the viewer's local time: 2026-12-05 and 2026-12-05 14:30. */
const pad = (n: number) => String(n).padStart(2, "0");

export function fmtDay(iso: string | number | Date): string {
  // A date with no time (2026-12-05) is a calendar day, not a moment: show it as written, never shifted by the viewer's time zone.
  if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso))) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fmtDayTime(iso: string | number | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${fmtDay(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
