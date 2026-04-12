import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useMemo, useState } from 'react';
import MatchPlayerRatingModal from '../../../components/MatchPlayerRatingModal';
import { getMatchRatingForPlayer } from '../../../lib/matchPlayerRatings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../../FirebaseConfig';
import { degreeName } from '../../../lib/degrees';
import MatchTeamStatsBlock from '../../../components/MatchTeamStatsBlock';
import { matchDateToMs, rawGoalLinesFromField } from '../../../lib/matches';
import { formatPlayerListName, playerInitialsFromRow } from '../../../lib/playerDisplayName';
import { pickSixForFormation } from '../../../lib/formationPlayers';
import { isFeaturedStatus, isMatchFeatured } from '../../../lib/matchStatus';

/**
 * Single-match view: loads the `Matches` doc plus both clubs and their `Players` for squads,
 * formation dots (tap to rate), goalscorers, and optional notes.
 */
function teamRecord(t) {
  if (!t) return { w: 0, d: 0, l: 0, played: 0, pts: 0 };
  const w = Number(t.wins ?? t.won ?? 0);
  const d = Number(t.draws ?? t.drawn ?? 0);
  const l = Number(t.losses ?? t.lost ?? 0);
  const played = Number(t.played ?? w + d + l);
  const pts = Number(t.points ?? w * 3 + d);
  return { w, d, l, played, pts };
}

function ratingColor(rating) {
  const r = Number(rating);
  if (r >= 8) return '#22c55e';
  if (r >= 6) return '#f59e0b';
  if (r > 0) return '#ef4444';
  return '#6B7280';
}

export default function MatchDetailScreen() {
  const { matchId } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [match, setMatch] = useState(null);
  const [homeTeam, setHomeTeam] = useState(null);
  const [awayTeam, setAwayTeam] = useState(null);
  const [homePlayers, setHomePlayers] = useState([]);
  const [awayPlayers, setAwayPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ratingModal, setRatingModal] = useState(null);

  useEffect(() => {
    if (!matchId) return undefined;
    const ref = doc(db, 'Matches', String(matchId));
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setMatch(null);
          setLoading(false);
          return;
        }
        setMatch({ id: snap.id, ...snap.data() });
        setLoading(false);
      },
      () => setLoading(false),
    );
    return () => unsub();
  }, [matchId]);

  useEffect(() => {
    if (!match?.homeTeamId) return undefined;
    const u = onSnapshot(doc(db, 'Teams', String(match.homeTeamId)), (snap) => {
      setHomeTeam(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    });
    return () => u();
  }, [match?.homeTeamId]);

  useEffect(() => {
    if (!match?.awayTeamId) return undefined;
    const u = onSnapshot(doc(db, 'Teams', String(match.awayTeamId)), (snap) => {
      setAwayTeam(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    });
    return () => u();
  }, [match?.awayTeamId]);

  useEffect(() => {
    if (!match?.homeTeamId || !match?.awayTeamId) return undefined;
    // One query: Firestore `in` supports up to 10 ids — fine for two teams’ rosters.
    const q = query(
      collection(db, 'Players'),
      where('teamId', 'in', [String(match.homeTeamId), String(match.awayTeamId)]),
    );
    const unsub = onSnapshot(q, (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
        rating: Number(d.data().Rating ?? d.data().rating ?? 0),
        matchRatings: d.data().matchRatings || {},
      }));
      const hid = String(match.homeTeamId);
      const aid = String(match.awayTeamId);
      setHomePlayers(rows.filter((p) => String(p.teamId) === hid));
      setAwayPlayers(rows.filter((p) => String(p.teamId) === aid));
    });
    return () => unsub();
  }, [match?.homeTeamId, match?.awayTeamId]);

  const homeSix = useMemo(
    () => pickSixForFormation(homePlayers, homeTeam),
    [homePlayers, homeTeam],
  );
  const awaySix = useMemo(
    () => pickSixForFormation(awayPlayers, awayTeam),
    [awayPlayers, awayTeam],
  );

  const formationRows = useMemo(
    () => [
      { players: [awaySix[0]], side: 'B' },
      { players: [awaySix[1], awaySix[2]], side: 'B' },
      { players: [awaySix[3], awaySix[4]], side: 'B' },
      { players: [awaySix[5]], side: 'B' },
      { players: [homeSix[5]], side: 'A' },
      { players: [homeSix[3], homeSix[4]], side: 'A' },
      { players: [homeSix[1], homeSix[2]], side: 'A' },
      { players: [homeSix[0]], side: 'A' },
    ],
    [homeSix, awaySix],
  );

  const homeGoalRawLines = useMemo(
    () => rawGoalLinesFromField(match?.goalScorersHome),
    [match?.goalScorersHome],
  );
  const awayGoalRawLines = useMemo(
    () => rawGoalLinesFromField(match?.goalScorersAway),
    [match?.goalScorersAway],
  );

  const homeName = match?.homeTeamName || homeTeam?.Name || 'Home';
  const awayName = match?.awayTeamName || awayTeam?.Name || 'Away';
  const hs = match?.homeScore;
  const as = match?.awayScore;
  const status = match?.status || 'upcoming';

  const recH = teamRecord(homeTeam);
  const recA = teamRecord(awayTeam);

  const leagueLabel = match?.leagueName || degreeName(match?.leagueId);
  const kickoffMs = match?.matchDate ? matchDateToMs(match.matchDate) : 0;
  const kickoffLabel = kickoffMs
    ? new Date(kickoffMs).toLocaleString('en-GB', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const canRateMatch =
    isMatchFeatured(match) || status === 'finished' || isFeaturedStatus(status);
  const mid = String(matchId);

  const hasMatchNotesContent = useMemo(
    () =>
      !!(
        String(match?.notesTitle || '').trim() ||
        String(match?.description || '').trim()
      ),
    [match?.notesTitle, match?.description],
  );

  const renderPitchDot = (player, side) => {
    const color = side === 'A' ? '#E23F44' : '#3B82F6';
    if (!player) {
      return (
        <View style={styles.pSlot}>
          <View style={[styles.pBubble, { borderColor: 'rgba(255,255,255,0.35)' }]}>
            <Text style={styles.pInitial}>?</Text>
          </View>
          <Text style={styles.pName}>—</Text>
        </View>
      );
    }
    const initials = playerInitialsFromRow(player);
    const matchR = getMatchRatingForPlayer(player.matchRatings, mid);
    const rc = ratingColor(matchR ?? 0);
    return (
      <Pressable
        key={player.id}
        style={styles.pSlot}
        onPress={() => setRatingModal({ player })}
      >
        <View style={[styles.pBubble, { borderColor: color }]}>
          {player.photoURL ? (
            <Image source={{ uri: player.photoURL }} style={styles.pImg} resizeMode="cover" />
          ) : (
            <Text style={styles.pInitial}>{initials}</Text>
          )}
        </View>
        <View style={[styles.pBadge, { backgroundColor: rc }]}>
          <Text style={styles.pBadgeTxt}>
            {matchR != null ? matchR.toFixed(1) : '—'}
          </Text>
        </View>
        <Text style={styles.pName} numberOfLines={1}>
          {formatPlayerListName(player)}
        </Text>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#E23F44" />
      </View>
    );
  }

  if (!match) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.miss}>Match not found</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backLink}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingTop: insets.top + 8 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.titleBar}>
        <View style={styles.titleBarSide}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={8}>
            <Text style={styles.backTxt}>‹ Back</Text>
          </Pressable>
        </View>
        <Text style={styles.leagueTitle} numberOfLines={2}>
          {leagueLabel}
        </Text>
        <View style={styles.titleBarSide} />
      </View>
      <Text style={styles.kickoff}>{kickoffLabel}</Text>
      <Text style={styles.statusTag}>
        {status === 'upcoming'
          ? 'Upcoming'
          : isMatchFeatured(match)
            ? 'Featured on home'
            : 'Full time'}
      </Text>

      {/* Teams + score + records */}
      <View style={styles.headerRow}>
        <View style={[styles.teamBlock, styles.teamBlockHome]}>
          <Text style={styles.teamTitle} numberOfLines={2}>
            {homeName}
          </Text>
          <Text style={styles.recLine}>
            {recH.w}W · {recH.d}D · {recH.l}L
          </Text>
          <Text style={styles.ptsLine}>{recH.pts} pts</Text>
        </View>

        <View style={styles.scoreMid}>
          <View style={styles.scoreRow}>
            <Text style={styles.scoreBig}>
              {hs != null && hs !== '' ? hs : '—'}
            </Text>
            <Text style={styles.scoreDash}> – </Text>
            <Text style={styles.scoreBig}>
              {as != null && as !== '' ? as : '—'}
            </Text>
          </View>
        </View>

        <View style={[styles.teamBlock, styles.teamBlockAway]}>
          <Text style={[styles.teamTitle, styles.teamTitleAway]} numberOfLines={2}>
            {awayName}
          </Text>
          <Text style={[styles.recLine, styles.recLineAway]}>
            {recA.w}W · {recA.d}D · {recA.l}L
          </Text>
          <Text style={[styles.ptsLine, styles.ptsLineAway]}>{recA.pts} pts</Text>
        </View>
      </View>

      {(homeGoalRawLines.length > 0 || awayGoalRawLines.length > 0) && (
        <View style={styles.goalBoardWrap}>
          <Text style={styles.goalBoardTitle}>Goalscorers</Text>
          <View style={styles.goalBoard}>
            <View style={styles.goalCol}>
              {homeGoalRawLines.map((line, i) => (
                <Text key={`gh-${i}`} style={styles.goalLine} numberOfLines={4}>
                  {line}
                </Text>
              ))}
            </View>
            <View style={[styles.goalCol, styles.goalColAway]}>
              {awayGoalRawLines.map((line, i) => (
                <Text key={`ga-${i}`} style={styles.goalLineAway} numberOfLines={4}>
                  {line}
                </Text>
              ))}
            </View>
          </View>
        </View>
      )}

      <MatchTeamStatsBlock match={match} homeName={homeName} awayName={awayName} />

      {/* Formation (pitch) — middle */}
      <Text style={styles.sectionTitle}>Formation preview</Text>
      <View style={styles.pitchCard}>
        <View style={styles.pitch}>
          <View style={styles.pitchTopBox} />
          <View style={styles.pitchBottomBox} />
          <View style={styles.pitchCenterLine} />
          <View style={styles.pitchCenterCircle} />
          <View style={styles.pitchCenterDot} />
          <View style={styles.formationContainer}>
            {formationRows.map((row, idx) => (
              <View key={idx} style={styles.formationRow}>
                {row.players.map((p, i) => (
                  <Fragment key={`${idx}-${i}-${p?.id ?? 'empty'}`}>
                    {renderPitchDot(p, row.side)}
                  </Fragment>
                ))}
              </View>
            ))}
          </View>
        </View>
        <View style={styles.legend}>
          <View style={styles.legendItemStart}>
            <View style={[styles.legendDot, { backgroundColor: '#E23F44' }]} />
            <Text style={styles.legendTxt} numberOfLines={1}>
              {homeName}
            </Text>
          </View>
          <View style={styles.legendItemEnd}>
            <View style={[styles.legendDot, { backgroundColor: '#3B82F6' }]} />
            <Text style={[styles.legendTxt, styles.legendTxtAway]} numberOfLines={1}>
              {awayName}
            </Text>
          </View>
        </View>
      </View>

      {/* Squads — directly under the pitch */}
      <Text style={styles.sectionTitle}>Squads</Text>
      <View style={styles.squadRow}>
        <View style={styles.squadCol}>
          <Text style={styles.squadHead}>{homeName}</Text>
          {homeSix.map((p, i) =>
            p ? (
              <Pressable
                key={p.id}
                style={styles.squadCell}
                onPress={() => router.push(`/Players/${p.id}`)}
              >
                <Text style={styles.squadFirst} numberOfLines={1}>
                  {p.Name || '?'}
                </Text>
                <Text style={styles.squadLast} numberOfLines={1}>
                  {p.Surname || '—'}
                </Text>
                <Text style={styles.squadPos}>{p.Position || '—'}</Text>
              </Pressable>
            ) : (
              <View key={`e-h-${i}`} style={styles.squadCell}>
                <Text style={styles.squadEmpty}>—</Text>
              </View>
            ),
          )}
        </View>
        <View style={styles.squadDivider} />
        <View style={styles.squadCol}>
          <Text style={[styles.squadHead, { textAlign: 'right' }]}>{awayName}</Text>
          {awaySix.map((p, i) =>
            p ? (
              <Pressable
                key={p.id}
                style={[styles.squadCell, { alignItems: 'flex-end' }]}
                onPress={() => router.push(`/Players/${p.id}`)}
              >
                <Text style={[styles.squadFirst, { textAlign: 'right' }]} numberOfLines={1}>
                  {p.Name || '?'}
                </Text>
                <Text style={[styles.squadLast, { textAlign: 'right' }]} numberOfLines={1}>
                  {p.Surname || '—'}
                </Text>
                <Text style={[styles.squadPos, { textAlign: 'right' }]}>{p.Position || '—'}</Text>
              </Pressable>
            ) : (
              <View key={`e-a-${i}`} style={styles.squadCell}>
                <Text style={styles.squadEmpty}>—</Text>
              </View>
            ),
          )}
        </View>
      </View>

      {hasMatchNotesContent ? (
        <View style={styles.matchNotesCard}>
          {String(match?.notesTitle || '').trim() ? (
            <Text style={styles.matchNotesHeadline}>{String(match.notesTitle).trim()}</Text>
          ) : (
            <Text style={styles.matchNotesDefaultLabel}>Match notes</Text>
          )}
          {String(match?.description || '').trim() ? (
            <Text style={styles.matchNotesBody}>{String(match.description).trim()}</Text>
          ) : null}
        </View>
      ) : null}

      <Text style={styles.hint}>
        Ratings on the pitch are for this match only. Career averages are on each player profile.
      </Text>

      <MatchPlayerRatingModal
        visible={!!ratingModal}
        onClose={() => setRatingModal(null)}
        matchId={mid}
        player={ratingModal?.player}
        canRate={canRateMatch}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FA' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  miss: { fontSize: 16, color: '#6B7280', marginBottom: 8 },
  backLink: { color: '#E23F44', fontWeight: '600' },
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    paddingHorizontal: 8,
  },
  titleBarSide: {
    width: 76,
    flexShrink: 0,
  },
  backBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    alignSelf: 'flex-start',
  },
  backTxt: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '600',
  },
  leagueTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 27,
    fontWeight: '800',
    color: '#E23F44',
    letterSpacing: 0.2,
  },
  kickoff: {
    fontSize: 13,
    color: '#6B7280',
    paddingHorizontal: 16,
    marginTop: 2,
    textAlign: 'center',
  },
  statusTag: {
    fontSize: 12,
    color: '#9CA3AF',
    paddingHorizontal: 16,
    marginBottom: 12,
    marginTop: 2,
    textAlign: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    marginBottom: 16,
    gap: 6,
  },
  teamBlock: { flex: 1, minWidth: 0 },
  teamTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  recLine: { fontSize: 11, color: '#6B7280', marginTop: 4, fontWeight: '600' },
  recLineAway: { textAlign: 'right', alignSelf: 'stretch' },
  ptsLine: { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  ptsLineAway: { textAlign: 'right', alignSelf: 'stretch' },
  scoreMid: { alignItems: 'center', paddingHorizontal: 4, paddingTop: 4, flexShrink: 0 },
  scoreRow: { flexDirection: 'row', alignItems: 'center' },
  scoreBig: { fontSize: 26, fontWeight: '900', color: '#111827' },
  scoreDash: { fontSize: 18, color: '#9CA3AF' },
  goalBoardWrap: {
    marginHorizontal: 12,
    marginBottom: 14,
  },
  goalBoardTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  goalBoard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 10,
  },
  goalCol: { flex: 1 },
  goalColAway: { alignItems: 'flex-end' },
  goalLine: {
    fontSize: 12,
    color: '#111827',
    fontWeight: '600',
    marginBottom: 6,
    lineHeight: 17,
  },
  goalLineAway: {
    fontSize: 12,
    color: '#111827',
    fontWeight: '600',
    marginBottom: 6,
    lineHeight: 17,
    textAlign: 'right',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#374151',
    paddingHorizontal: 16,
    marginBottom: 8,
    marginTop: 4,
  },
  squadRow: {
    flexDirection: 'row',
    marginHorizontal: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    marginBottom: 16,
  },
  squadCol: { flex: 1, paddingVertical: 8, paddingHorizontal: 8 },
  squadDivider: { width: 1, backgroundColor: '#E5E7EB' },
  squadHead: {
    fontSize: 10,
    fontWeight: '800',
    color: '#9CA3AF',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  squadCell: {
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  squadFirst: { fontSize: 11, fontWeight: '700', color: '#111827' },
  squadLast: { fontSize: 10, fontWeight: '600', color: '#4B5563', marginTop: 1 },
  squadPos: { fontSize: 9, color: '#9CA3AF', marginTop: 2, fontWeight: '600' },
  squadEmpty: { fontSize: 12, color: '#D1D5DB', textAlign: 'center' },
  matchNotesCard: {
    marginHorizontal: 12,
    marginBottom: 16,
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#E23F44',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  matchNotesDefaultLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  matchNotesHeadline: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
    lineHeight: 21,
  },
  matchNotesBody: {
    fontSize: 14,
    lineHeight: 21,
    color: '#374151',
    fontWeight: '500',
  },
  pitchCard: {
    marginHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  pitch: {
    backgroundColor: '#16a34a',
    marginHorizontal: 0,
    position: 'relative',
    paddingVertical: 12,
  },
  pitchTopBox: {
    position: 'absolute',
    top: 8,
    left: '25%',
    right: '25%',
    height: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    borderTopWidth: 0,
  },
  pitchBottomBox: {
    position: 'absolute',
    bottom: 8,
    left: '25%',
    right: '25%',
    height: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    borderBottomWidth: 0,
  },
  pitchCenterLine: {
    position: 'absolute',
    top: '50%',
    left: 12,
    right: 12,
    height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  pitchCenterCircle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 60,
    height: 60,
    marginLeft: -30,
    marginTop: -30,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  pitchCenterDot: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 6,
    height: 6,
    marginLeft: -3,
    marginTop: -3,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  formationContainer: {
    flexDirection: 'column',
    paddingVertical: 8,
    gap: 4,
  },
  formationRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    paddingVertical: 4,
  },
  pSlot: { alignItems: 'center', width: 52 },
  pBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
  pImg: { width: '100%', height: '100%', borderRadius: 17 },
  pInitial: { fontSize: 12, fontWeight: '800', color: '#1F2937' },
  pBadge: {
    marginTop: -6,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    minWidth: 28,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  pBadgeTxt: { fontSize: 9, fontWeight: '800', color: '#fff' },
  pName: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
    maxWidth: 52,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    gap: 8,
  },
  legendItemStart: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 4,
  },
  legendItemEnd: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendTxt: { fontSize: 10, fontWeight: '600', color: '#374151', flexShrink: 1 },
  legendTxtAway: { textAlign: 'right' },
  hint: {
    fontSize: 11,
    color: '#9CA3AF',
    paddingHorizontal: 16,
    lineHeight: 16,
    marginTop: 4,
  },
});
