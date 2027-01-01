import { useEffect, useState } from "react";
import { Flight } from "./flight";

/** The flight through a list of evidence, which starts at the latest, and how to go somewhere. */
export function useFlight(count: number): { flight: Flight; flyTo: (place: number) => void } {
  const [flight, setFlight] = useState(() => new Flight(0, 0));

  useEffect(() => {
    if (flight.hasLanded) {
      return undefined;
    }

    const timer = setTimeout(() => setFlight((now) => now.next()), flight.pauseMs);

    return () => clearTimeout(timer);
  }, [flight]);

  const flyTo = (place: number) => {
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    setFlight((now) => now.to(place, count, isStill));
  };

  return { flight, flyTo };
}
