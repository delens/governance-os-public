export const OPEN_TOUR_EVENT = "govos:open-tour";

/** Ask the tour dialog (mounted in the app shell) to open from the first slide. */
export function openTour() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_TOUR_EVENT));
}
