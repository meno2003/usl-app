/**
 * Prefer participant `displayName` (nickname) when set; otherwise full Name + Surname.
 * @param {Record<string, unknown> | null | undefined} p Player row from Firestore
 */
export function formatPlayerListName(p) {
  if (!p) return '';
  const nick = String(p.displayName ?? p.DisplayName ?? '').trim();
  if (nick) return nick;
  const n = String(p.Name ?? p.name ?? '').trim();
  const s = String(p.Surname ?? p.surname ?? '').trim();
  return `${n} ${s}`.trim();
}

/** Two-letter initials from display name or legal name. */
export function playerInitialsFromRow(p) {
  const label = formatPlayerListName(p);
  if (!label) return '?';
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase() || '?';
  }
  return label.slice(0, 2).toUpperCase() || '?';
}
