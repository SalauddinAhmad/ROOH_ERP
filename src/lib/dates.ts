// The one place that turns the clock into a school date. The school runs on Bangladesh time
// (UTC+6, no daylight saving), so "today" must not depend on the server's or device's time zone:
// with plain toISOString() everything entered between midnight and 6 AM got yesterday's date.
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** The school date ("YYYY-MM-DD") at the given moment. */
export const isoDate = (d: Date = new Date()): string =>
  new Date(d.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);

export const today = (): string => isoDate();

/** The school date of a saved moment ("2026-12-26T19:05:00.000Z" → "2026-12-27"). Plain dates stay as they are. */
export const dateOf = (saved: string): string =>
  saved.length > 10 ? isoDate(new Date(saved)) : saved;

/** A saved moment as school date and time: "2026-12-27 01:05". */
export const dateTimeOf = (saved: string): string =>
  new Date(Date.parse(saved) + DHAKA_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");

/** The current school month as "YYYY-MM". */
export const thisMonth = (): string => today().slice(0, 7);

/** The date `days` after `date` ("YYYY-MM-DD"); negative goes back. */
export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export const daysAgo = (days: number): string => addDays(today(), -days);

/** The month `months` after `month` ("YYYY-MM"); negative goes back. */
export const addMonths = (month: string, months: number): string => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1 + months, 1)).toISOString().slice(0, 7);
};

/** "2026-03" → "Mar 2026". */
export const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y!, mo! - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
};
