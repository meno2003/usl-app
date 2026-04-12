/** Stored on `Players.Position` — admin create/edit pick one of these. */
export const PLAYER_POSITION_OPTIONS = [
  { value: 'Goalkeeper', label: 'Goalkeeper' },
  { value: 'Defense', label: 'Defense' },
  { value: 'Midfield', label: 'Midfield' },
  { value: 'Attack', label: 'Attack' },
];

const VALUES = new Set(PLAYER_POSITION_OPTIONS.map((o) => o.value));

export function isValidPlayerPosition(v) {
  return VALUES.has(String(v ?? '').trim());
}

/**
 * Map legacy free-text positions to the four buckets when opening edit.
 */
export function normalizePositionToBucket(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (VALUES.has(s)) return s;

  const u = s.toUpperCase();

  if (
    u.includes('GOAL') ||
    u === 'GK' ||
    u === 'G' ||
    u === 'KEEPER'
  ) {
    return 'Goalkeeper';
  }
  if (
    u.includes('DEFEN') ||
    u.includes('BACK') ||
    u === 'CB' ||
    u === 'LCB' ||
    u === 'RCB' ||
    u === 'DEF' ||
    u === 'DEFENDER' ||
    u.includes('CENTRE BACK') ||
    u.includes('CENTER BACK')
  ) {
    return 'Defense';
  }
  if (
    u.includes('MID') ||
    u === 'LM' ||
    u === 'RM' ||
    u === 'CM' ||
    u === 'CDM' ||
    u === 'CAM' ||
    u === 'LWB' ||
    u === 'RWB'
  ) {
    return 'Midfield';
  }
  if (
    u.includes('FORWARD') ||
    u.includes('STRIK') ||
    u.includes('ATTACK') ||
    u === 'CF' ||
    u === 'ST' ||
    u === 'FW' ||
    u === 'F' ||
    u === 'ATT' ||
    u === 'ATTACKER' ||
    u.includes('WING')
  ) {
    return 'Attack';
  }

  return '';
}
