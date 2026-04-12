import { doc, getDoc, updateDoc } from 'firebase/firestore';

/** @param {{ sum?: number, count?: number, byUser?: Record<string, number> } | undefined} bucket */
export function matchAverageFromBucket(bucket) {
  if (!bucket || !bucket.count) return null;
  return Math.round((bucket.sum / bucket.count) * 10) / 10;
}

/**
 * @param {Record<string, { sum?: number, count?: number, byUser?: Record<string, number> }>} matchRatings
 * @param {string} matchId
 */
export function getMatchRatingForPlayer(matchRatings, matchId) {
  return matchAverageFromBucket(matchRatings?.[matchId]);
}

/**
 * @param {Record<string, { sum?: number, count?: number, byUser?: Record<string, number> }>} matchRatings
 */
export function applyMatchRating(matchRatings, matchId, userId, newRating) {
  const mr = { ...(matchRatings || {}) };
  const prev = mr[matchId] || { sum: 0, count: 0, byUser: {} };
  // One rating per user per match: changing your vote updates `sum` without bumping `count`.
  const byUser = { ...prev.byUser };
  const old = byUser[userId];
  let sum = Number(prev.sum) || 0;
  let count = Number(prev.count) || 0;
  if (old != null) {
    sum = sum - old + newRating;
  } else {
    sum += newRating;
    count += 1;
  }
  byUser[userId] = newRating;
  mr[matchId] = { sum, count, byUser };
  return mr;
}

/**
 * Mean of per-match averages (each match weighted equally).
 * @param {Record<string, { sum?: number, count?: number }>} matchRatings
 */
export function careerAverageFromMatchRatings(matchRatings) {
  const buckets = Object.values(matchRatings || {});
  const avgs = buckets
    .filter((b) => b && b.count > 0)
    .map((b) => (Number(b.sum) || 0) / (Number(b.count) || 1));
  if (!avgs.length) return 0;
  return Math.round((avgs.reduce((a, x) => a + x, 0) / avgs.length) * 10) / 10;
}

export function matchesWithRatingsCount(matchRatings) {
  return Object.values(matchRatings || {}).filter((b) => b && b.count > 0).length;
}

/**
 * Prefer match-based career average; fall back to legacy Rating when no match buckets yet.
 */
export function displayCareerRating(data) {
  const mr = data?.matchRatings;
  const n = matchesWithRatingsCount(mr);
  if (n > 0) return careerAverageFromMatchRatings(mr);
  return Number(data?.Rating) || 0;
}

/**
 * @param {import('firebase/firestore').Firestore} db
 */
export async function submitMatchPlayerRating(db, playerId, matchId, userId, newRating) {
  const ref = doc(db, 'Players', playerId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Player not found');
  const data = snap.data();
  const matchRatings = applyMatchRating(data.matchRatings || {}, matchId, userId, newRating);
  const career = careerAverageFromMatchRatings(matchRatings);
  const mCount = matchesWithRatingsCount(matchRatings);
  await updateDoc(ref, {
    matchRatings,
    Rating: career,
    matchesRatedCount: mCount,
  });
  return { career, matchRatings, matchesRatedCount: mCount };
}
