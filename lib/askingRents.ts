import raw from './askingRents.json';

/** Yearly rents asked for unfurnished apartments, read from Aqar's public listing pages (scripts/asking-rents.browser.js).
 *  Asking prices, not contracts: shown beside the official average and never used in the points.
 *  A district with fewer than `min` different ads is not in the file. */
export type AskingRent = { n: number; med: number; q1: number; q3: number };
export const ASKING_DATE = raw.date;
export const askingRent = (id: number): AskingRent | null => {
  const r = (raw.rows as Record<string, number[]>)[id];
  return r ? { n: r[0], med: r[1], q1: r[2], q3: r[3] } : null;
};
