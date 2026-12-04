import { useEffect, useState } from "react";

export const PAGE_STEP = 50;
/** On a phone a long list starts with at most this many rows. */
export const PHONE_STEP = 10;
const PHONE_QUERY = "(max-width: 767px)";

/** True on a phone-sized screen; false on the server and where matchMedia is missing. */
export function usePhoneWidth(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(PHONE_QUERY);
    const on = () => setPhone(mql.matches);
    on();
    mql.addEventListener?.("change", on);
    return () => mql.removeEventListener?.("change", on);
  }, []);
  return phone;
}

/** The first page size: the list's own step on a large screen, at most PHONE_STEP on a phone. Pure. */
export function stepFor(step: number, phone: boolean): number {
  return phone ? Math.min(step, PHONE_STEP) : step;
}

/** First `limit` rows, plus how many are hidden. Pure. */
export function pageSlice<T>(rows: readonly T[], limit: number): { shown: T[]; hidden: number } {
  const shown = rows.slice(0, Math.max(0, limit));
  return { shown, hidden: rows.length - shown.length };
}

/** Show the first 50 rows (10 on a phone) and grow by that much on request. Goes back to the first page when `resetKey` changes (a new search or filter). */
export function usePaged<T>(rows: readonly T[], resetKey = "", baseStep = PAGE_STEP) {
  const step = stepFor(baseStep, usePhoneWidth());
  const [limit, setLimit] = useState(step);
  useEffect(() => { setLimit(step); }, [resetKey, step]);
  const { shown, hidden } = pageSlice(rows, limit);
  return { shown, hidden, total: rows.length, more: () => setLimit((l) => l + step), all: () => setLimit(rows.length), step };
}
