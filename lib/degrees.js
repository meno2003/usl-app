/** Shared faculty / league degree list (IDs align with `Teams.leagueId` and participant `degreeId`). */
export const DEGREES = [
  { id: 1, name: 'Engineering', emoji: '⚙️', color: '#3B82F6', light: '#EFF6FF' },
  { id: 2, name: 'Mathematics', emoji: '📐', color: '#8B5CF6', light: '#F5F3FF' },
  { id: 3, name: 'Computer Science', emoji: '💻', color: '#10B981', light: '#ECFDF5' },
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
