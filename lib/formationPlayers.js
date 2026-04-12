/** Order for 6-a-side style display (aligned with admin team slots). */
export const POS_ORDER = ['GK', 'LCB', 'RCB', 'LM', 'RM', 'CF'];

/**
 * Default pitch dot positions for team overview (attacking toward top).
 * Same slot order as {@link POS_ORDER}: GK bottom (own goal), then DEF / MID rows, CF top.
 * Values are `left` / `top` percentage strings for absolute positioning.
 */
export const FORMATION_VISUAL_SIX = [
  { x: '44%', y: '80%' }, // GK
  { x: '22%', y: '64%' }, // LCB
  { x: '66%', y: '64%' }, // RCB
  { x: '22%', y: '42%' }, // LM
  { x: '66%', y: '42%' }, // RM
  { x: '44%', y: '18%' }, // CF
];

/**
 * Map common Position labels to a canonical slot (GK…CF). Unknown → null.
 */
export function canonicalSlotFromPosition(pos) {
  const raw = String(pos || '').trim();
  if (!raw) return null;
  const p = raw.toUpperCase().replace(/\s+/g, ' ');

  if (POS_ORDER.includes(p)) return p;

  // Order matters: e.g. RCB before LCB so "RCB" is not matched as generic "CB".
  if (
    p === 'G' ||
    p === 'GOALKEEPER' ||
    p === 'KEEPER' ||
    p.includes('GOAL KEEP') ||
    (p.includes('GOAL') && !p.includes('FORWARD'))
  ) {
    return 'GK';
  }
  if (
    p === 'RCB' ||
    p === 'RCD' ||
    p.includes('RIGHT CB') ||
    p.includes('RIGHT CENTRE BACK') ||
    p.includes('RIGHT CENTER BACK')
  ) {
    return 'RCB';
  }
  if (
    p === 'LCB' ||
    p === 'LCD' ||
    p.includes('LEFT CB') ||
    p.includes('LEFT CENTRE BACK') ||
    p.includes('LEFT CENTER BACK') ||
    p === 'CB' ||
    p === 'DEF' ||
    p === 'DEFENSE' ||
    p === 'DEFENDER' ||
    p === 'LEFT BACK'
  ) {
    return 'LCB';
  }
  if (
    p === 'LM' ||
    p === 'ML' ||
    p.includes('LEFT MID') ||
    p.includes('LEFT MIDFIELD') ||
    p === 'LWB' ||
    p === 'MID' ||
    p === 'MIDFIELD' ||
    p === 'MIDFIELDER'
  ) {
    return 'LM';
  }
  if (
    p === 'RM' ||
    p === 'MR' ||
    p.includes('RIGHT MID') ||
    p.includes('RIGHT MIDFIELD') ||
    p === 'RWB'
  ) {
    return 'RM';
  }
  if (
    p === 'CF' ||
    p === 'ST' ||
    p === 'STR' ||
    p === 'STRIKER' ||
    p === 'FORWARD' ||
    p === 'FW' ||
    p === 'F' ||
    p === 'ATT' ||
    p === 'ATTACK' ||
    p === 'ATTACKER' ||
    p.includes('CENTRE FORWARD') ||
    p.includes('CENTER FORWARD') ||
    p.includes('CENTRE-FORWARD') ||
    p.includes('CENTER-FORWARD') ||
    p.includes('STRIK') ||
    (p.includes('FORWARD') && !p.includes('GOAL'))
  ) {
    return 'CF';
  }

  return null;
}

function slotSortIndex(player) {
  const slot = canonicalSlotFromPosition(player?.Position ?? player?.position);
  if (!slot) return 99;
  const i = POS_ORDER.indexOf(slot);
  return i === -1 ? 99 : i;
}

function fullName(p) {
  return `${String(p?.Name || '').trim()} ${String(p?.Surname || '').trim()}`.trim();
}

function findPlayerBySlotRef(raw, players) {
  const id = String(raw ?? '').trim();
  if (!id) return null;
  const byId = players.find((p) => p.id === id);
  if (byId) return byId;
  const lower = id.toLowerCase();
  return (
    players.find((p) => fullName(p).toLowerCase() === lower) ||
    players.find((p) => String(p.displayName || '').trim().toLowerCase() === lower) ||
    null
  );
}

/**
 * Admin team doc: Player1…Player6 or lineup.{GK,LCB,…,CF} hold player ids (or legacy names).
 */
function sixFromTeamLineup(players, team) {
  if (!team || !Array.isArray(players) || players.length === 0) return null;

  const lineup = team.lineup || {};
  const ref = (slot, pk) => {
    const l = lineup[slot];
    if (l != null && String(l).trim() !== '') return l;
    return team[pk];
  };
  const refs = [
    ref('GK', 'Player1'),
    ref('LCB', 'Player2'),
    ref('RCB', 'Player3'),
    ref('LM', 'Player4'),
    ref('RM', 'Player5'),
    ref('CF', 'Player6'),
  ];

  const six = refs.map((ref) => findPlayerBySlotRef(ref, players));
  const any = six.some(Boolean);
  if (!any) return null;

  const used = new Set(six.filter(Boolean).map((p) => p.id));
  const bench = players.filter((p) => !used.has(p.id));
  bench.sort(
    (a, b) =>
      slotSortIndex(a) - slotSortIndex(b) || fullName(a).localeCompare(fullName(b)),
  );

  // Any lineup hole is filled from the bench, preferring a player whose position matches that slot.
  for (let i = 0; i < 6; i++) {
    if (six[i] || bench.length === 0) continue;
    const want = POS_ORDER[i];
    let take = bench.findIndex((p) => canonicalSlotFromPosition(p?.Position ?? p?.position) === want);
    if (take === -1) take = 0;
    six[i] = bench[take];
    bench.splice(take, 1);
  }

  while (six.length < 6) six.push(null);
  return six.slice(0, 6);
}

/**
 * Pick up to six players for formation display.
 * If `team` is provided, uses **Manage Teams** slot order (Player1=GK … Player6=CF) first.
 * Otherwise sorts roster by canonical position (with aliases like Striker → CF).
 * @param {Array<Record<string, unknown>>} players
 * @param {Record<string, unknown> | null | undefined} [team]
 */
export function pickSixForFormation(players, team) {
  if (!Array.isArray(players) || players.length === 0) {
    return Array(6).fill(null);
  }

  const fromLineup = sixFromTeamLineup(players, team);
  if (fromLineup) return fromLineup;

  const sorted = [...players].sort((a, b) => {
    const A = slotSortIndex(a);
    const B = slotSortIndex(b);
    if (A !== B) return A - B;
    return fullName(a).localeCompare(fullName(b));
  });
  const six = sorted.slice(0, 6);
  while (six.length < 6) six.push(null);
  return six;
}
