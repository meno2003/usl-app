/** Legacy: `status` used to be `featured` or `live` for the home hero. Prefer `featured: true` on the document. */
export function isFeaturedStatus(status) {
  return status === 'featured' || status === 'live';
}

/**
 * Whether this match is promoted on the home Featured tab (Firestore `featured` or legacy status).
 * @param {Record<string, unknown> | null | undefined} m
 */
export function isMatchFeatured(m) {
  if (!m || typeof m !== 'object') return false;
  if (m.featured === true) return true;
  return isFeaturedStatus(m.status);
}

/** Match counts as played / final for standings (includes legacy `featured` / `live` status). */
export function isFinishedMatchStatus(status) {
  const s = status || '';
  return s === 'finished' || s === 'featured' || s === 'live';
}
