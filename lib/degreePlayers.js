import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../FirebaseConfig';
import { DEGREES } from './degrees';

/**
 * Degree-scoped player index: `DegreePlayers/{degreeId}/Players/{playerId}` mirrors `Players` rows
 * so league and browse views can query one faculty without filtering the global roster.
 */

export function resolveDegreeId(value) {
  if (value == null) return null;
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 8) return numeric;
  const text = String(value).trim().toLowerCase();
  if (!text) return null;
  const match = DEGREES.find((d) => d.name.toLowerCase() === text);
  return match ? match.id : null;
}

export async function upsertDegreePlayer(playerId, playerData) {
  const degreeId = resolveDegreeId(playerData?.degreeId ?? playerData?.Degree);
  if (!playerId || !degreeId) return null;

  const ref = doc(db, 'DegreePlayers', String(degreeId), 'Players', String(playerId));
  await setDoc(
    ref,
    {
      ...playerData,
      degreeId,
      Degree: playerData?.Degree ?? DEGREES.find((d) => d.id === degreeId)?.name ?? '',
      syncedAt: new Date().toISOString(),
    },
    { merge: true },
  );
  return degreeId;
}

export async function deleteDegreePlayerMirror(playerId, degreeId) {
  if (!playerId || !degreeId) return;
  await deleteDoc(doc(db, 'DegreePlayers', String(degreeId), 'Players', String(playerId)));
}

