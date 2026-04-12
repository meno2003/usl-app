import { Timestamp } from 'firebase/firestore';
import { degreeName } from './degrees';
import { isFeaturedStatus } from './matchStatus';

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
 * Non-parsed lines from the admin goal-scorer text fields (exactly as entered).
 * @param {unknown} text
 * @returns {string[]}
 */
export function rawGoalLinesFromField(text) {
  if (text == null || !String(text).trim()) return [];
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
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
  const rawStatus = d.status || 'finished';
  /** Shown on home hero — independent of finished/upcoming. */
  const featured =
    d.featured === true || isFeaturedStatus(rawStatus);
  /*
   * Tab filtering uses a simplified lifecycle: only `upcoming` stays in the Coming tab; everything
   * else (including legacy `featured` / `live`) counts as finished for lists, while `featured` still
   * drives the hero card via the `featured` flag above.
   */
  let status;
  if (rawStatus === 'upcoming') {
    status = 'upcoming';
  } else if (rawStatus === 'featured' || rawStatus === 'live') {
    status = 'finished';
  } else if (rawStatus === 'finished') {
    status = 'finished';
  } else {
    status = 'finished';
  }
  const hs = Number(d.homeScore);
  const as = Number(d.awayScore);
  // Badge next to the score: live minute, “Featured” label, empty for upcoming, or FT by default.
  let minute = 'FT';
  if (featured && d.liveMinute != null && String(d.liveMinute).trim() !== '') {
    minute = String(d.liveMinute).trim();
  } else if (featured && status === 'finished') {
    minute = 'Featured';
  } else if (status === 'upcoming') {
    minute = '';
  }

  const lid = Number(d.leagueId);
  const leagueId = Number.isFinite(lid) && lid >= 1 && lid <= 8 ? lid : null;

  const homeGoals = parseGoalLines(String(d.goalScorersHome ?? ''), 'home');
  const awayGoals = parseGoalLines(String(d.goalScorersAway ?? ''), 'away');
  const homeGoalTextLines = rawGoalLinesFromField(d.goalScorersHome);
  const awayGoalTextLines = rawGoalLinesFromField(d.goalScorersAway);
  const description = String(d.description ?? '').trim();

  return {
    id: row.id,
    team1: String(d.homeTeamName || 'Home'),
    team2: String(d.awayTeamName || 'Away'),
    score1: Number.isFinite(hs) ? hs : null,
    score2: Number.isFinite(as) ? as : null,
    status,
    featured,
    minute,
    league: String(leagueLabel),
    leagueId,
    date: dateStr,
    time: timeStr,
    homeGoals,
    awayGoals,
    homeGoalTextLines,
    awayGoalTextLines,
    description,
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
      // Optional minute in parentheses: "Sam Lee" or "Sam Lee (23)"
      const m = line.match(/^(.+?)\s*(?:\((\d+)['']?\))?\s*$/);
      if (!m) return null;
      return { side, playerName: m[1].trim(), minute: m[2] ? String(m[2]) : '' };
    })
    .filter(Boolean);
}

