/** Shared faculty / league degree list (IDs align with `Teams.leagueId` and participant `degreeId`). */
export const DEGREES = [
  { id: 1, name: 'Engineering', emoji: '⚙️', color: '#10B981', light: '#ECFDF5' },
  { id: 2, name: 'Mathematics', emoji: '📐', color: '#8B5CF6', light: '#F5F3FF' },
  { id: 3, name: 'Computer Science', emoji: '💻', color: '#3B82F6', light: '#EFF6FF' },
  { id: 4, name: 'Business', emoji: '📈', color: '#F59E0B', light: '#FFFBEB' },
  { id: 5, name: 'Accounting', emoji: '🧾', color: '#EF4444', light: '#FEF2F2' },
  { id: 6, name: 'Human Sciences', emoji: '🧠', color: '#EC4899', light: '#FDF2F8' },
  { id: 7, name: 'Creatives', emoji: '🎨', color: '#F97316', light: '#FFF7ED' },
  { id: 8, name: 'Law', emoji: '⚖️', color: '#6366F1', light: '#EEF2FF' },
];

export function degreeName(id) {
  const n = Number(id);
  return DEGREES.find((d) => d.id === n)?.name ?? (Number.isFinite(n) ? `Degree ${n}` : 'League');
}

/** Accent + light tint for UI (lists, cards) — matches Leagues page `DEGREES` colours. */
export function degreeAccent(leagueId) {
  const n = Number(leagueId);
  if (!Number.isFinite(n) || n < 1 || n > 8) {
    return { color: '#6B7280', light: '#F3F4F6' };
  }
  const d = DEGREES.find((x) => x.id === n);
  if (!d) return { color: '#6B7280', light: '#F3F4F6' };
  return { color: d.color, light: d.light };
}
