// Where Internal Revenue Code sections can exist: the number ranges of the
// Code's subtitles (26 U.S.C.). A number outside every range is not an IRC
// section. A number inside one may still be missing or repealed, so inside
// the ranges the section is opened at the source.
//
// From the Code's table of contents (subtitles A to K).

export const IRC_RANGES = [
  [1, 1564, 'Subtitle A: income taxes'],
  [2001, 2801, 'Subtitle B: estate and gift taxes'],
  [3101, 3512, 'Subtitle C: employment taxes'],
  [4001, 5000, 'Subtitle D: miscellaneous excise taxes'],
  [5001, 5891, 'Subtitle E: alcohol, tobacco and certain other excise taxes'],
  [6001, 7874, 'Subtitle F: procedure and administration'],
  [8001, 8023, 'Subtitle G: the Joint Committee on Taxation'],
  [9001, 9042, 'Subtitle H: financing of presidential election campaigns'],
  [9500, 9602, 'Subtitle I: trust fund code'],
  [9701, 9722, 'Subtitle J: coal industry health benefits'],
  [9801, 9834, 'Subtitle K: group health plan requirements'],
];

/** The subtitle a section number falls in, or null when no IRC section can have it. */
export function ircSubtitle(section) {
  const n = Number(String(section).match(/^\d+/)?.[0]);
  if (!Number.isFinite(n)) return null;
  const r = IRC_RANGES.find(([lo, hi]) => n >= lo && n <= hi);
  return r ? r[2] : null;
}
