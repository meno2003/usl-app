import { Timestamp } from 'firebase/firestore';
import { degreeName } from './degrees';

/** Firestore `Matches` doc shape (subset used by the app). */

export function matchDateToMs(value) {
  if (value == null) return 0;
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : 0;
  }
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  return 0;
}

/**
 * Normalize a match document for Home / lists.
 * @param {{ id: string } & Record<string, unknown>} row
 */
export function normalizeMatchForHome(row) {
  const d = row && typeof row === 'object' ? row : {};
  const leagueLabel = d.leagueName || degreeName(d.leagueId);
  const dateMs = matchDateToMs(d.matchDate);
  const dateObj = dateMs ? new Date(dateMs) : new Date();
  const dateStr = dateObj.toISOString().slice(0, 10);
  const timeStr = `${dateObj.getHours()}:${String(dateObj.getMinutes()).padStart(2, '0')}`;
  const status = d.status || 'finished';
  const hs = Number(d.homeScore);
  const as = Number(d.awayScore);
  let minute = "FT";
  if (status === 'live') minute = d.liveMinute || "LIVE";
  else if (status === 'upcoming') minute = '';

  return {
    id: row.id,
    team1: String(d.homeTeamName || 'Home'),
    team2: String(d.awayTeamName || 'Away'),
    score1: Number.isFinite(hs) ? hs : null,
    score2: Number.isFinite(as) ? as : null,
    status,
    minute,
    league: String(leagueLabel),
    date: dateStr,
    time: timeStr,
    raw: d,
  };
}

/**
 * Parse multiline goal lines: `Name` or `Name (23)` per line.
 * @param {string} text
 * @param {'home' | 'away'} side
 */
export function parseGoalLines(text, side) {
  if (!text || !String(text).trim()) return [];
  return String(text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.+?)\s*(?:\((\d+)['']?\))?\s*$/);
      if (!m) return null;
      return { side, playerName: m[1].trim(), minute: m[2] ? String(m[2]) : '' };
    })
    .filter(Boolean);
}
