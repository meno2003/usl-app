/**
 * Match-level team stats (stored on `Matches` as homeStats / awayStats).
 * Used for the match detail "Team stats" table and admin forms.
 */

/** @param {unknown} v */
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * @param {number | null} h
 * @param {number | null} a
 * @param {{ lowerIsBetter?: boolean }} opts
 * @returns {'home' | 'away' | null}
 */
export function statHighlightSide(h, a, opts = {}) {
  const lower = !!opts.lowerIsBetter;
  if (h == null || a == null) return null;
  if (h === a) return null;
  if (lower) return h < a ? 'home' : 'away';
  return h > a ? 'home' : 'away';
}

/** If any of these keys are set on `homeStats` / `awayStats`, we show the table even before kickoff. */
const OPTIONAL_STAT_KEYS = [
  'shots',
  'shotsOnTarget',
  'possession',
  'passes',
  'fouls',
  'yellowCards',
  'redCards',
  'saves',
];

/**
 * True if either side has any optional team stat field saved (used to show the table on upcoming matches).
 * @param {Record<string, unknown> | null | undefined} match
 * @returns {boolean}
 */
export function matchHasTeamStatsContent(match) {
  if (!match || typeof match !== 'object') return false;
  const hs = match.homeStats;
  const as = match.awayStats;
  const sideHas = (s) => {
    if (!s || typeof s !== 'object') return false;
    return OPTIONAL_STAT_KEYS.some((k) => s[k] !== undefined && s[k] !== null && String(s[k]).trim() !== '');
  };
  return sideHas(hs) || sideHas(as);
}

/**
 * Rows for the match detail UI: label, display strings, which side to highlight.
 * @param {Record<string, unknown> | null | undefined} match
 * @returns {Array<{ label: string; home: string; away: string; highlight: 'home' | 'away' | null }>}
 */
export function buildMatchStatComparisonRows(match) {
  const hS = match?.homeStats && typeof match.homeStats === 'object' ? match.homeStats : {};
  const aS = match?.awayStats && typeof match.awayStats === 'object' ? match.awayStats : {};

  const gH = num(match?.homeScore);
  const gA = num(match?.awayScore);

  const defs = [
    {
      label: 'Goals',
      h: gH,
      a: gA,
      lowerIsBetter: false,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
    {
      label: 'Shots',
      h: num(hS.shots),
      a: num(aS.shots),
      lowerIsBetter: false,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
    {
      label: 'Shots on target',
      h: num(hS.shotsOnTarget),
      a: num(aS.shotsOnTarget),
      lowerIsBetter: false,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
    {
      label: 'Possession',
      h: num(hS.possession),
      a: num(aS.possession),
      lowerIsBetter: false,
      fmt: (v) => (v == null ? '—' : `${Math.round(v)}%`),
    },
    {
      label: 'Passes',
      h: num(hS.passes),
      a: num(aS.passes),
      lowerIsBetter: false,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
    {
      label: 'Fouls',
      h: num(hS.fouls),
      a: num(aS.fouls),
      lowerIsBetter: true,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
    {
      label: 'Yellow cards',
      h: num(hS.yellowCards),
      a: num(aS.yellowCards),
      lowerIsBetter: true,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
    {
      label: 'Red cards',
      h: num(hS.redCards),
      a: num(aS.redCards),
      lowerIsBetter: true,
      fmt: (v) => (v == null ? '—' : String(Math.round(v))),
    },
  ];

  return defs.map((row) => ({
    label: row.label,
    home: row.fmt(row.h),
    away: row.fmt(row.a),
    highlight: statHighlightSide(row.h, row.a, { lowerIsBetter: row.lowerIsBetter }),
  }));
}
