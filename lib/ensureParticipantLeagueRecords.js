import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../FirebaseConfig';
import { upsertDegreePlayer } from './degreePlayers';

/**
 * Creates or merges `Teams` and `Players` docs so league tables and team detail
 * screens (which read those collections) stay in sync with participant `Users` data.
 */
export async function ensureParticipantLeagueRecords({
  uid,
  username,
  displayName,
  degreeId,
  degreeName,
  teamNumber,
  teamId,
  teamName,
}) {
  if (!uid || !teamId || degreeId == null) return;

  const teamDisplayName =
    teamName || `${degreeName || ''} Team ${teamNumber ?? ''}`.trim();

  await setDoc(
    doc(db, 'Teams', teamId),
    {
      Name: teamDisplayName,
      teamId,
      leagueId: degreeId,
      teamNumber: teamNumber ?? null,
      wins: 0,
      losses: 0,
      draws: 0,
      played: 0,
      points: 0,
      goalDiff: 0,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  const playerRef = doc(db, 'Players', uid);
  const playerSnap = await getDoc(playerRef);
  if (!playerSnap.exists()) {
    const nameParts = (username || '').trim().split(/\s+/);
    const firstName = nameParts[0] || 'User';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '—';

    const dn = String(displayName || '').trim();
    const playerPayload = {
      Name: firstName,
      Surname: lastName,
      displayName: dn || null,
      Country: '',
      Position: 'Participant',
      Degree: degreeName || '',
      degreeId: degreeId ?? null,
      teamId,
      Rating: 0,
      Goals: 0,
      Assists: 0,
      Matches: 0,
      createdAt: serverTimestamp(),
      totalRatingPoints: 0,
      ratingCount: 0,
      userRatings: {},
    };

    await setDoc(playerRef, playerPayload);
    await upsertDegreePlayer(uid, {
      ...playerPayload,
      createdAt: new Date().toISOString(),
    });
  }
}
