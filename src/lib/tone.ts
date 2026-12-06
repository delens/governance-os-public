export type Tone = "good" | "warn" | "bad" | undefined;

/** The same thresholds as Start here and Review, so a figure is the same colour wherever it appears. */
export const healthTone = (h: number): Tone => (h >= 75 ? "good" : h >= 50 ? "warn" : "bad");
export const ownedTone = (pct: number): Tone => (pct === 100 ? "good" : pct >= 85 ? "warn" : "bad");
export const issuesTone = (open: number, critical: number): Tone => (critical ? "bad" : open ? "warn" : "good");
