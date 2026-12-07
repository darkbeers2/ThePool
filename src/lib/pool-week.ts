import {
  addDays,
  addHours,
  getDay,
  setHours,
  setMinutes,
  setSeconds,
  setMilliseconds,
  startOfWeek,
  isBefore,
  isAfter,
} from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";

const NY = "America/New_York";

/** Bowl / CFP first-round pick window (Week 15). */
const EXTENDED_PICK_OPEN = fromZonedTime("2026-12-09T12:00:00", NY);
const EXTENDED_PICK_CLOSE = fromZonedTime("2026-12-19T12:00:00", NY);

const EXTENDED_PICK_WINDOW_LABEL =
  "Wednesday, December 9, 2026 12:00 PM – Saturday, December 19, 2026 12:00 PM (ET)";

const WEEKLY_PICK_WINDOW_LABEL =
  "Wednesday 12:00 PM – Saturday 12:00 PM (ET)";

/** Temporary All Picks board: Week 15–16 started games. */
const EXTENDED_REVEAL_OPEN = fromZonedTime("2026-12-12T12:00:00", NY);
const EXTENDED_REVEAL_CLOSE = fromZonedTime("2027-01-05T06:00:00", NY);

const EXTENDED_REVEAL_WINDOW_LABEL =
  "Saturday, December 12, 2026 12:00 PM – Tuesday, January 5, 2027 6:00 AM (ET)";

const WEEKLY_REVEAL_WINDOW_LABEL =
  "Saturday 12:00 PM – Tuesday 6:00 AM (ET)";

export const TEMP_ALL_PICKS_WEEKS = [15, 16] as const;
export const MAX_ALL_PICKS_PER_PLAYER = 14;

export type PoolWindow =
  | { kind: "pick"; label: string }
  | { kind: "reveal"; label: string }
  | { kind: "closed"; label: string };

function atNy(
  weekStartSun: Date,
  dayOffsetFromSun: number,
  hour: number,
  minute: number,
): Date {
  const local = addDays(weekStartSun, dayOffsetFromSun);
  const h = setMilliseconds(
    setSeconds(setMinutes(setHours(local, hour), minute), 0),
    0,
  );
  return fromZonedTime(h, NY);
}

/** Sunday-start week in America/New_York for the given instant */
function nyWeekBounds(referenceUtc: Date) {
  const z = toZonedTime(referenceUtc, NY);
  const weekStartSun = startOfWeek(z, { weekStartsOn: 0 });
  const wedNoon = atNy(weekStartSun, 3, 12, 0);
  const satNoon = atNy(weekStartSun, 6, 12, 0);
  const prevSun = addDays(weekStartSun, -7);
  const prevSatNoon = atNy(prevSun, 6, 12, 0);
  return { wedNoon, satNoon, prevSatNoon };
}

/** Saturday 12:00 PM ET → following Tuesday 6:00 AM ET (66 hours later) */
function revealEndUtc(satNoonUtc: Date): Date {
  const z = toZonedTime(satNoonUtc, NY);
  return fromZonedTime(addHours(z, 66), NY);
}

function inRangeInclusiveStartExclusiveEnd(
  t: Date,
  start: Date,
  end: Date,
): boolean {
  return (
    (isAfter(t, start) || t.getTime() === start.getTime()) && isBefore(t, end)
  );
}

function isInExtendedPickWindow(now: Date): boolean {
  return inRangeInclusiveStartExclusiveEnd(
    now,
    EXTENDED_PICK_OPEN,
    EXTENDED_PICK_CLOSE,
  );
}

/**
 * Pick window: Wednesday 12:00 PM ET through Saturday 12:00 PM ET (same Sun-start week
 * as that Wednesday), plus an extended bowl-week window through Saturday, December 19,
 * 2026 12:00 PM ET.
 * Reveal window: Saturday 12:00 PM ET through the following Tuesday 6:00 AM ET,
 * plus a temporary All Picks window Saturday, December 12, 2026 12:00 PM ET through
 * Tuesday, January 5, 2027 6:00 AM ET.
 * Each page checks its own window independently.
 */
function isInPickWindow(now: Date): boolean {
  if (isInExtendedPickWindow(now)) {
    return true;
  }
  const { wedNoon, satNoon } = nyWeekBounds(now);
  return inRangeInclusiveStartExclusiveEnd(now, wedNoon, satNoon);
}

function isInRevealWindow(now: Date): boolean {
  if (isBefore(now, EXTENDED_REVEAL_CLOSE)) {
    return inRangeInclusiveStartExclusiveEnd(
      now,
      EXTENDED_REVEAL_OPEN,
      EXTENDED_REVEAL_CLOSE,
    );
  }
  const { satNoon, prevSatNoon } = nyWeekBounds(now);
  const prevRevealEnd = revealEndUtc(prevSatNoon);
  if (inRangeInclusiveStartExclusiveEnd(now, prevSatNoon, prevRevealEnd)) {
    return true;
  }
  const thisRevealEnd = revealEndUtc(satNoon);
  return inRangeInclusiveStartExclusiveEnd(now, satNoon, thisRevealEnd);
}

export function getPoolWindow(nowUtc: Date = new Date()): PoolWindow {
  const now = nowUtc;

  if (isInPickWindow(now)) {
    return {
      kind: "pick",
      label: pickWindowLabel(now),
    };
  }

  if (isInRevealWindow(now)) {
    return {
      kind: "reveal",
      label: revealWindowLabel(now),
    };
  }

  if (isBefore(now, EXTENDED_PICK_OPEN)) {
    return {
      kind: "closed",
      label:
        "Opens Wednesday, December 9, 2026 12:00 PM ET. Closes Saturday, December 19, 2026 12:00 PM ET.",
    };
  }

  const dow = getDay(toZonedTime(now, NY));
  const label =
    dow === 0 || dow === 1 || dow === 2
      ? "Opens Wednesday 12:00 PM ET for weekly picks"
      : "Next pick window: Wednesday 12:00 PM ET";

  return { kind: "closed", label };
}

export function isPickWindowOpen(nowUtc: Date = new Date()): boolean {
  return isInPickWindow(nowUtc);
}

export function pickWindowLabel(nowUtc: Date = new Date()): string {
  if (isBefore(nowUtc, EXTENDED_PICK_CLOSE)) {
    return EXTENDED_PICK_WINDOW_LABEL;
  }
  return WEEKLY_PICK_WINDOW_LABEL;
}

export function pickWindowClosedMessage(nowUtc: Date = new Date()): string {
  if (isBefore(nowUtc, EXTENDED_PICK_CLOSE)) {
    return `Player Picks are open ${EXTENDED_PICK_WINDOW_LABEL}.`;
  }
  return "Player Picks are only open Wednesday 12:00 PM – Saturday 12:00 PM ET.";
}

export function isRevealWindowOpen(nowUtc: Date = new Date()): boolean {
  return isInRevealWindow(nowUtc);
}

export function revealWindowLabel(nowUtc: Date = new Date()): string {
  if (isBefore(nowUtc, EXTENDED_REVEAL_CLOSE)) {
    return EXTENDED_REVEAL_WINDOW_LABEL;
  }
  return WEEKLY_REVEAL_WINDOW_LABEL;
}

export function revealWindowClosedMessage(nowUtc: Date = new Date()): string {
  if (isBefore(nowUtc, EXTENDED_REVEAL_CLOSE)) {
    return `All Picks are visible ${EXTENDED_REVEAL_WINDOW_LABEL}.`;
  }
  return "All Picks are only visible Saturday 12:00 PM ET – Tuesday 6:00 AM ET the following week.";
}


