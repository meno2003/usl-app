import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../FirebaseConfig';
import { upsertDegreePlayer } from './degreePlayers';

/**
 * Creates or merges `Teams` and `Players` docs so league tables and team detail
 * screens (which read those collections) stay in sync with participant `Users` data.
 *
 * **Important:** On every login, `ParticipantLeagueSync` calls this. If an admin has
 * deleted a `Teams` doc, we must **not** recreate it from the user profile alone —
 * only bootstrap the team when we are also creating the `Players` doc for the first time.
 * If the player already exists but the team was removed, we skip team writes entirely.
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

  const playerRef = doc(db, 'Players', uid);
  const teamRef = doc(db, 'Teams', teamId);
  const playerSnap = await getDoc(playerRef);

  const initialTeamPayload = {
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
  };

  /** First-time participant: ensure team exists, then create `Players` if missing. */
  if (!playerSnap.exists()) {
    await setDoc(teamRef, initialTeamPayload, { merge: true });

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
    return;
  }

  /** Returning user: never recreate a team the admin deleted. */
  const teamSnap = await getDoc(teamRef);
  if (!teamSnap.exists()) {
    return;
  }

  /** Light metadata sync only — do not overwrite wins/points/etc. */
  await setDoc(
    teamRef,
    {
      Name: teamDisplayName,
      teamId,
      leagueId: degreeId,
      teamNumber: teamNumber ?? null,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
