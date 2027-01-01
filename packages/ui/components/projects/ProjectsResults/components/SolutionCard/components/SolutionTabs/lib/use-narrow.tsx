import { useSyncExternalStore } from "react";

/** The width of a phone, as the `phone` variant of the styles. */
const PHONE = "(max-width: 640px)";

function subscribe(onChange: () => void): () => void {
  const query = matchMedia(PHONE);

  query.addEventListener("change", onChange);

  return () => query.removeEventListener("change", onChange);
}

/** Whether the page is as narrow as on a phone; the server says no. */
export function useNarrow(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(PHONE).matches,
    () => false,
  );
}
