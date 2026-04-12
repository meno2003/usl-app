import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Image,
  Alert,
  Linking,
  Platform,
} from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { useState, useEffect, useMemo, useCallback } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { router } from 'expo-router'
import { db } from '../../FirebaseConfig'
import { normalizeMatchForHome, matchDateToMs } from '../../lib/matches'
import { isMatchFeatured } from '../../lib/matchStatus'
import { parseYouTubeVideoId } from '../../lib/youtubeUrl'
import { formatPlayerListName, playerInitialsFromRow } from '../../lib/playerDisplayName'
import { pickSixForFormation } from '../../lib/formationPlayers'
import { degreeAccent } from '../../lib/degrees'
import { getMatchRatingForPlayer } from '../../lib/matchPlayerRatings'
import MatchPlayerRatingModal from '../../components/MatchPlayerRatingModal'
import MatchTeamStatsBlock from '../../components/MatchTeamStatsBlock'
import Logo from '../../assets/Temp-logo.png'

/**
 * Home tab: pulls all matches/teams/players for the featured hero (YouTube, formation, ratings)
 * and three tabs — Featured (promoted match), Upcoming, Finished — each sorted by kickoff.
 */
const TAB_LABEL = { live: 'Featured', upcoming: 'Coming', finished: 'Finished' };

/** Used only when no featured match sets `youtubeUrl` in Firestore. */
const DEFAULT_YOUTUBE_VIDEO_ID = 'p3okh2rkmQE';

async function openYouTubeInApp(videoId, watchUrl) {
  const primary =
    Platform.OS === 'android' ? `vnd.youtube:${videoId}` : `youtube://watch?v=${videoId}`;
  try {
    await Linking.openURL(primary);
    return;
  } catch {
    /* no app / scheme blocked */
  }
  await Linking.openURL(watchUrl);
}

const emptyTabMessage = (tab) => {
  if (tab === 'live') return 'No featured matches at the moment';
  if (tab === 'upcoming') return 'Nothing coming up yet';
  return 'No finished matches at the moment';
};

const Home = () => {
  const [activeTab, setActiveTab] = useState('live');
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [rawMatches, setRawMatches] = useState([]);
  const [ratingModal, setRatingModal] = useState(null);

  const displayMatches = useMemo(() => {
    const sorted = [...rawMatches].sort(
      (a, b) => matchDateToMs(b.matchDate) - matchDateToMs(a.matchDate),
    );
    return sorted.map((m) => normalizeMatchForHome(m));
  }, [rawMatches]);

  const featuredMatchRaw = useMemo(
    () => rawMatches.find((m) => isMatchFeatured(m)),
    [rawMatches],
  );

  const youtubeVideoId = useMemo(() => {
    const id = parseYouTubeVideoId(featuredMatchRaw?.youtubeUrl);
    return id || DEFAULT_YOUTUBE_VIDEO_ID;
  }, [featuredMatchRaw]);

  const youtubeWatchUrl = useMemo(
    () => `https://www.youtube.com/watch?v=${youtubeVideoId}`,
    [youtubeVideoId],
  );

  const youtubeThumbnailUri = useMemo(
    () => `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`,
    [youtubeVideoId],
  );

  const promptOpenYouTube = useCallback(() => {
    Alert.alert('Watch on YouTube', 'Open this video in the YouTube app or in your browser?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'YouTube app', onPress: () => void openYouTubeInApp(youtubeVideoId, youtubeWatchUrl) },
      { text: 'Browser', onPress: () => void Linking.openURL(youtubeWatchUrl) },
    ]);
  }, [youtubeVideoId, youtubeWatchUrl]);

  useEffect(() => {
    const unsubMatches = onSnapshot(collection(db, 'Matches'), (snapshot) => {
      setRawMatches(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsubMatches();
  }, []);

  useEffect(() => {
    const teamsUnsubscribe = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      const teamData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTeams(teamData);
    });

    const playersUnsubscribe = onSnapshot(collection(db, 'Players'), snapshot => {
      const playerData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        rating: doc.data().Rating || 0,
        matchRatings: doc.data().matchRatings || {},
        position: doc.data().Position || 'Unknown',
      }));
      setPlayers(playerData.sort((a, b) => b.rating - a.rating));
    });

    return () => { teamsUnsubscribe(); playersUnsubscribe(); };
  }, []);

  // Tab chips: featured flag vs normalized status from `normalizeMatchForHome`.
  const filteredMatches = useMemo(() => {
    const filtered = displayMatches.filter((match) => {
      if (activeTab === 'live') return match.featured;
      if (activeTab === 'upcoming') return match.status === 'upcoming';
      if (activeTab === 'finished') return match.status === 'finished';
      return true;
    });
    if (activeTab === 'upcoming') {
      return [...filtered].sort(
        (a, b) => matchDateToMs(a.raw?.matchDate) - matchDateToMs(b.raw?.matchDate),
      );
    }
    return filtered;
  }, [displayMatches, activeTab]);

  /** Live tab: pitch shows the first live match — list the rest so the hero isn’t duplicated. */
  const matchesForList = useMemo(() => {
    if (activeTab !== 'live') return filteredMatches;
    if (filteredMatches.length <= 1) return [];
    return filteredMatches.slice(1);
  }, [activeTab, filteredMatches]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getRatingColor = (rating) => {
    if (rating >= 8) return '#22c55e';
    if (rating >= 6) return '#f59e0b';
    if (rating > 0) return '#ef4444';
    return '#6B7280';
  };

  const goalLineLabel = (g) => {
    if (!g?.playerName) return '';
    return g.minute ? `${g.playerName} ${g.minute}'` : g.playerName;
  };

  // ─── Featured Pitch (Live tab only — first live match) ─────────────
  const renderFeaturedPitch = () => {
    if (activeTab !== 'live') return null;
    const heroMatch = filteredMatches[0];
    if (!heroMatch) return null;

    const homeTeamId = String(heroMatch.raw?.homeTeamId ?? '');
    const awayTeamId = String(heroMatch.raw?.awayTeamId ?? '');
    const homeRoster = players.filter((p) => String(p.teamId) === homeTeamId);
    const awayRoster = players.filter((p) => String(p.teamId) === awayTeamId);
    const homeTeamDoc = teams.find((t) => String(t.id) === homeTeamId);
    const awayTeamDoc = teams.find((t) => String(t.id) === awayTeamId);
    /** Side A (red) = home, side B (blue) = away — same as match detail screen. */
    const teamA = pickSixForFormation(homeRoster, homeTeamDoc);
    const teamB = pickSixForFormation(awayRoster, awayTeamDoc);

    const formationRows = [
      { players: [teamB[0]], label: 'GK', side: 'B' },
      { players: [teamB[1], teamB[2]], label: 'DEF', side: 'B' },
      { players: [teamB[3], teamB[4]], label: 'MID', side: 'B' },
      { players: [teamB[5]], label: 'CF', side: 'B' },
      { players: [teamA[5]], label: 'CF', side: 'A' },
      { players: [teamA[3], teamA[4]], label: 'MID', side: 'A' },
      { players: [teamA[1], teamA[2]], label: 'DEF', side: 'A' },
      { players: [teamA[0]], label: 'GK', side: 'A' },
    ];

    const renderPlayerDot = (player, side, rowIdx, slotIdx) => {
      if (!player) {
        return (
          <View style={styles.playerSlot} key={`empty-${rowIdx}-${slotIdx}`}>
            <View style={[styles.playerBubble, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
              <Text style={styles.playerInitials}>?</Text>
            </View>
            <View style={styles.ratingBadge}>
              <Text style={styles.ratingBadgeText}>-</Text>
            </View>
            <Text style={styles.playerDotName}>TBD</Text>
          </View>
        );
      }

      const listLabel = formatPlayerListName(player);
      const initials = playerInitialsFromRow(player);
      const matchR = getMatchRatingForPlayer(player.matchRatings, heroMatch.id);
      const ratingColor = getRatingColor(matchR ?? 0);
      const teamColor = side === 'A' ? '#E23F44' : '#3B82F6';

      return (
        <Pressable
          key={player.id}
          style={styles.playerSlot}
          onPress={() => setRatingModal({ matchId: heroMatch.id, player })}
        >
          <View style={[styles.playerBubble, { borderColor: teamColor }]}>
            {player.photoURL ? (
              <Image
                source={{ uri: player.photoURL }}
                style={styles.playerBubbleImage}
                resizeMode="cover"
              />
            ) : (
              <Text style={styles.playerInitials}>{initials}</Text>
            )}
          </View>
          <View style={[styles.ratingBadge, { backgroundColor: ratingColor }]}>
            <Text style={styles.ratingBadgeText}>
              {matchR != null ? matchR.toFixed(1) : '-'}
            </Text>
          </View>
          <Text style={styles.playerDotName} numberOfLines={1}>
            {listLabel || '?'}
          </Text>
        </Pressable>
      );
    };

    return (
      <View style={styles.featuredSection}>
        {/* Match header */}
        <Pressable
          style={styles.featuredHeader}
          onPress={() => heroMatch.id && router.push(`/Matches/${heroMatch.id}`)}
        >
          <View style={styles.featuredTeamSide}>
            <View style={[styles.featuredTeamBadge, { backgroundColor: '#FEF2F2' }]}>
              <Text style={[styles.featuredTeamInitial, { color: '#E23F44' }]}>
                {heroMatch.team1.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.featuredTeamLabel} numberOfLines={1}>
              {heroMatch.team1}
            </Text>
          </View>

          <View style={styles.featuredScoreBlock}>
            <View style={styles.featuredScoreRow}>
              <Text style={styles.featuredScoreNum}>
                {heroMatch.score1 != null ? heroMatch.score1 : '—'}
              </Text>
              <Text style={styles.featuredScoreDash}> – </Text>
              <Text style={styles.featuredScoreNum}>
                {heroMatch.score2 != null ? heroMatch.score2 : '—'}
              </Text>
            </View>
            <View style={styles.featuredFTBadge}>
              <Text style={styles.featuredFTText}>FEATURED</Text>
            </View>
            <Text style={styles.featuredLeagueName}>
              {heroMatch.league}
            </Text>
          </View>

          <View style={[styles.featuredTeamSide, styles.featuredTeamSideAway]}>
            <View style={[styles.featuredTeamBadge, { backgroundColor: '#EFF6FF' }]}>
              <Text style={[styles.featuredTeamInitial, { color: '#3B82F6' }]}>
                {heroMatch.team2.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.featuredTeamLabel, { textAlign: 'right' }]} numberOfLines={1}>
              {heroMatch.team2}
            </Text>
          </View>
        </Pressable>

        {((heroMatch.homeGoalTextLines || []).length > 0 ||
          (heroMatch.awayGoalTextLines || []).length > 0) && (
          <View style={styles.featuredGoalBoard}>
            <Text style={styles.featuredGoalBoardTitle}>Goalscorers</Text>
            <View style={styles.featuredGoalBoardRow}>
              <View style={styles.featuredGoalCol}>
                {(heroMatch.homeGoalTextLines || []).map((line, i) => (
                  <Text key={`fg-h-${i}`} style={styles.featuredGoalLine} numberOfLines={5}>
                    {line}
                  </Text>
                ))}
              </View>
              <View style={[styles.featuredGoalCol, styles.featuredGoalColAway]}>
                {(heroMatch.awayGoalTextLines || []).map((line, i) => (
                  <Text key={`fg-a-${i}`} style={styles.featuredGoalLineAway} numberOfLines={5}>
                    {line}
                  </Text>
                ))}
              </View>
            </View>
          </View>
        )}

        <MatchTeamStatsBlock
          match={{ id: heroMatch.id, ...(heroMatch.raw || {}) }}
          homeName={heroMatch.team1}
          awayName={heroMatch.team2}
        />

        {/* Pitch */}
        <View style={styles.pitch}>
          {/* Pitch markings */}
          <View style={styles.pitchTopBox} />
          <View style={styles.pitchBottomBox} />
          <View style={styles.pitchCenterLine} />
          <View style={styles.pitchCenterCircle} />
          <View style={styles.pitchCenterDot} />

          {/* Formation rows */}
          <View style={styles.formationContainer}>
            {formationRows.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.formationRow}>
                {row.players.map((p, i) => renderPlayerDot(p, row.side, rowIdx, i))}
              </View>
            ))}
          </View>
        </View>

        {/* Team colour legend */}
        <View style={styles.pitchLegend}>
          <View style={styles.legendItemStart}>
            <View style={[styles.legendDot, { backgroundColor: '#E23F44' }]} />
            <Text style={styles.legendText} numberOfLines={1}>
              {heroMatch.team1}
            </Text>
          </View>
          <Text style={styles.legendHint}>Tap to rate</Text>
          <View style={styles.legendItemEnd}>
            <View style={[styles.legendDot, { backgroundColor: '#3B82F6' }]} />
            <Text style={[styles.legendText, styles.legendTextEnd]} numberOfLines={1}>
              {heroMatch.team2}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  // ─── Regular match card ────────────────────────────────────────────
  const renderMatchCard = (match, isMain = false) => {
    const accent = degreeAccent(match.leagueId ?? match.raw?.leagueId);
    const isUpcoming = match.status === 'upcoming';
    const cardStyle = [
      isMain ? styles.mainMatchCard : styles.matchCard,
      { borderLeftWidth: 4, borderLeftColor: accent.color },
      !isMain && { backgroundColor: accent.light },
    ];

    return (
    <Pressable
      key={match.id}
      style={cardStyle}
      onPress={() => router.push(`/Matches/${match.id}`)}
    >
      <View style={styles.matchHeader}>
        <Text style={[styles.leagueText, { color: accent.color }]}>{match.league}</Text>
        <View style={styles.timeContainer}>
          {match.featured && (
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>FEATURED</Text>
            </View>
          )}
          <Text style={styles.timeText}>
            {isUpcoming
              ? `${formatDate(match.date)} · ${match.time}`
              : match.minute}
          </Text>
        </View>
      </View>

      {isUpcoming ? (
        <View style={styles.matchContentUpcoming}>
          <View style={styles.upcomingTeamCol}>
            <View style={styles.teamLogo}>
              <Text style={styles.teamLogoText}>{match.team1.substring(0, 2).toUpperCase()}</Text>
            </View>
            <Text style={[styles.teamName, styles.upcomingTeamName]} numberOfLines={2}>
              {match.team1}
            </Text>
          </View>
          <View style={styles.upcomingVsWrap}>
            <Text style={styles.upcomingVsText}>v</Text>
          </View>
          <View style={styles.upcomingTeamCol}>
            <View style={styles.teamLogo}>
              <Text style={styles.teamLogoText}>{match.team2.substring(0, 2).toUpperCase()}</Text>
            </View>
            <Text style={[styles.teamName, styles.upcomingTeamName]} numberOfLines={2}>
              {match.team2}
            </Text>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.matchContent}>
            <View style={styles.teamContainer}>
              <View style={styles.teamInfo}>
                <View style={styles.teamLogo}>
                  <Text style={styles.teamLogoText}>{match.team1.substring(0, 2).toUpperCase()}</Text>
                </View>
                <Text style={[styles.teamName, isMain && styles.mainTeamName]}>{match.team1}</Text>
              </View>
              <Text style={[styles.score, isMain && styles.mainScore]}>
                {match.score1 !== null ? match.score1 : '-'}
              </Text>
            </View>

            <View style={styles.vsContainer}>
              <Text style={styles.vsText}>VS</Text>
            </View>

            <View style={styles.teamContainer}>
              <Text style={[styles.score, isMain && styles.mainScore]}>
                {match.score2 !== null ? match.score2 : '-'}
              </Text>
              <View style={styles.teamInfo}>
                <View style={styles.teamLogo}>
                  <Text style={styles.teamLogoText}>{match.team2.substring(0, 2).toUpperCase()}</Text>
                </View>
                <Text style={[styles.teamName, isMain && styles.mainTeamName]}>{match.team2}</Text>
              </View>
            </View>
          </View>

          {!isUpcoming &&
            ((match.homeGoalTextLines || []).length > 0 || (match.awayGoalTextLines || []).length > 0) && (
              <View style={styles.goalScorersBoard}>
                <View style={styles.goalScorersCol}>
                  {(match.homeGoalTextLines || []).map((line, i) => (
                    <Text key={`h-${i}`} style={styles.goalScorerLine} numberOfLines={5}>
                      {line}
                    </Text>
                  ))}
                </View>
                <View style={[styles.goalScorersCol, styles.goalScorersColAway]}>
                  {(match.awayGoalTextLines || []).map((line, i) => (
                    <Text key={`a-${i}`} style={styles.goalScorerLineAway} numberOfLines={5}>
                      {line}
                    </Text>
                  ))}
                </View>
              </View>
            )}
        </>
      )}
    </Pressable>
    );
  };

  // ─── Render ────────────────────────────────────────────────────────
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Image source={Logo} style={styles.logo} />
        </View>

        <View style={styles.tabContainer}>
          {['live', 'upcoming', 'finished'].map((tab) => (
            <Pressable
              key={tab}
              style={[styles.tab, activeTab === tab && styles.activeTab]}
              onPress={() => setActiveTab(tab)}
            >
              <Text
                style={[styles.tabText, activeTab === tab && styles.activeTabText]}
                numberOfLines={1}
              >
                {TAB_LABEL[tab]}
              </Text>
              {tab === 'live' && displayMatches.filter((m) => m.featured).length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>
                    {displayMatches.filter((m) => m.featured).length}
                  </Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>

        <ScrollView style={styles.matchesList} showsVerticalScrollIndicator={false}>
          {activeTab === 'live' && renderFeaturedPitch()}

          {filteredMatches.length > 0 ? (
            matchesForList.map((match, index) =>
              renderMatchCard(match, index === 0 && activeTab === 'live')
            )
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>{emptyTabMessage(activeTab)}</Text>
            </View>
          )}

          {activeTab === 'live' &&
            filteredMatches[0] &&
            (String(filteredMatches[0].notesTitle || '').trim() !== '' ||
              String(filteredMatches[0].description || '').trim() !== '') && (
              <View style={styles.featuredMatchNotes}>
                {String(filteredMatches[0].notesTitle || '').trim() ? (
                  <Text style={styles.featuredMatchNotesHeadline}>
                    {String(filteredMatches[0].notesTitle).trim()}
                  </Text>
                ) : (
                  <Text style={styles.featuredMatchNotesTitle}>Match notes</Text>
                )}
                {String(filteredMatches[0].description || '').trim() ? (
                  <Text style={styles.featuredMatchNotesBody}>
                    {String(filteredMatches[0].description).trim()}
                  </Text>
                ) : null}
              </View>
            )}

          {activeTab === 'live' && filteredMatches.length > 0 && (
            <View style={styles.statsSection}>
              <Text style={styles.statsTitle}>Today's Stats</Text>
              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{displayMatches.filter((m) => m.status === 'featured').length}</Text>
                  <Text style={styles.statLabel}>Featured</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{displayMatches.filter((m) => m.status === 'finished').length}</Text>
                  <Text style={styles.statLabel}>Completed</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{teams.length}</Text>
                  <Text style={styles.statLabel}>Total Teams</Text>
                </View>
              </View>
            </View>
          )}

          {activeTab === 'live' && (
            <View style={styles.youtubeTuneInSection}>
              <Text style={styles.youtubeTuneInTitle}>Tune in on YouTube!</Text>
              <Pressable
                style={styles.youtubeThumbPressable}
                onPress={promptOpenYouTube}
                accessibilityRole="button"
                accessibilityLabel="Open YouTube video"
              >
                <Image
                  source={{ uri: youtubeThumbnailUri }}
                  style={styles.youtubeThumbnail}
                  resizeMode="cover"
                />
                <View style={styles.youtubePlayOverlay}>
                  <View style={styles.youtubePlayCircle}>
                    <Text style={styles.youtubePlayIcon}>▶</Text>
                  </View>
                </View>
              </Pressable>
              <Text style={styles.youtubeTuneInSubtitle}>
                Watch highlights and full match coverage on our channel (more USL uploads coming soon).
              </Text>
            </View>
          )}

          <View style={{ height: 30 }} />
        </ScrollView>

        <MatchPlayerRatingModal
          visible={!!ratingModal}
          onClose={() => setRatingModal(null)}
          matchId={ratingModal?.matchId}
          player={ratingModal?.player}
          canRate
        />
      </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

export default Home;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
    paddingTop: 12,
  },
  header: {
    backgroundColor: 'white',
    paddingHorizontal: 20,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  logo: {
    width: 140,
    height: 40,
    resizeMode: 'contain',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'white',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginRight: 10,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  activeTab: { backgroundColor: '#E23F44' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  activeTabText: { color: 'white' },
  tabBadge: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 5,
  },
  tabBadgeText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
  matchesList: { flex: 1, paddingHorizontal: 16 },

  // ── Featured section ──
  featuredSection: {
    backgroundColor: 'white',
    borderRadius: 20,
    marginTop: 16,
    marginBottom: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  featuredHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  featuredTeamSide: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    gap: 6,
  },
  featuredTeamBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featuredTeamInitial: {
    fontSize: 14,
    fontWeight: '800',
  },
  featuredTeamLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    alignSelf: 'stretch',
  },
  featuredTeamSideAway: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
  },
  featuredScoreBlock: {
    alignItems: 'center',
    gap: 2,
  },
  featuredScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featuredScoreNum: {
    fontSize: 32,
    fontWeight: '900',
    color: '#111827',
  },
  featuredScoreDash: {
    fontSize: 24,
    fontWeight: '300',
    color: '#9CA3AF',
  },
  featuredFTBadge: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 2,
    marginTop: 2,
  },
  featuredFTText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 1,
  },
  featuredLeagueName: {
    fontSize: 10,
    color: '#9CA3AF',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  featuredGoalBoard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FAFAFA',
  },
  featuredGoalBoardTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  featuredGoalBoardRow: {
    flexDirection: 'row',
    gap: 10,
  },
  featuredGoalCol: {
    flex: 1,
    minWidth: 0,
  },
  featuredGoalColAway: {
    alignItems: 'flex-end',
  },
  featuredGoalLine: {
    fontSize: 12,
    color: '#111827',
    fontWeight: '600',
    marginBottom: 6,
    lineHeight: 17,
  },
  featuredGoalLineAway: {
    fontSize: 12,
    color: '#111827',
    fontWeight: '600',
    marginBottom: 6,
    lineHeight: 17,
    textAlign: 'right',
  },

  // ── Pitch ──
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

  // ── Player dot ──
  playerSlot: {
    alignItems: 'center',
    width: 52,
  },
  playerBubble: {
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
  playerBubbleImage: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
  },
  playerInitials: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1F2937',
  },
  ratingBadge: {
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
  ratingBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: 'white',
  },
  playerDotName: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: '600',
    color: 'white',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    maxWidth: 52,
  },

  // ── Legend ──
  pitchLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 8,
  },
  legendItemStart: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
  },
  legendItemEnd: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  legendTextEnd: {
    textAlign: 'right',
    flexShrink: 1,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#374151',
  },
  legendHint: {
    fontSize: 10,
    color: '#9CA3AF',
  },

  // ── Regular match cards ──
  mainMatchCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  matchCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 16,
    marginVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  matchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  leagueText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginRight: 4,
  },
  liveText: { fontSize: 11, fontWeight: 'bold', color: '#EF4444' },
  timeText: { fontSize: 12, color: '#6B7280', fontWeight: '500' },
  matchContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  teamContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  teamInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  teamLogo: {
    width: 35,
    height: 35,
    borderRadius: 17.5,
    backgroundColor: '#E23F44',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  teamLogoText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
  teamName: { fontSize: 14, fontWeight: '600', color: '#1F2937', flex: 1 },
  mainTeamName: { fontSize: 16 },
  score: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    minWidth: 25,
    textAlign: 'center',
  },
  mainScore: { fontSize: 24 },
  vsContainer: { paddingHorizontal: 15 },
  vsText: { fontSize: 10, fontWeight: '600', color: '#9CA3AF' },
  matchContentUpcoming: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  upcomingTeamCol: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  upcomingVsWrap: {
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  upcomingVsText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#D1D5DB',
  },
  upcomingTeamName: {
    fontSize: 13,
    textAlign: 'center',
    width: '100%',
  },
  goalScorersBoard: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    gap: 10,
  },
  goalScorersCol: {
    flex: 1,
  },
  goalScorersColAway: {
    alignItems: 'flex-end',
  },
  goalScorerLine: {
    fontSize: 11,
    color: '#4B5563',
    marginBottom: 4,
    fontWeight: '500',
  },
  goalScorerLineAway: {
    fontSize: 11,
    color: '#4B5563',
    marginBottom: 4,
    fontWeight: '500',
    textAlign: 'right',
  },
  emptyContainer: { alignItems: 'center', paddingVertical: 50 },
  emptyText: { fontSize: 16, color: '#6B7280', textAlign: 'center' },
  featuredMatchNotes: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 16,
    backgroundColor: 'white',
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
  featuredMatchNotesTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  featuredMatchNotesHeadline: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
    lineHeight: 21,
  },
  featuredMatchNotesBody: {
    fontSize: 14,
    lineHeight: 21,
    color: '#374151',
    fontWeight: '500',
  },
  statsSection: { marginTop: 20, marginBottom: 10 },
  statsTitle: { fontSize: 18, fontWeight: 'bold', color: '#1F2937', marginBottom: 15 },
  statsGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    flex: 1,
    marginHorizontal: 4,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statNumber: { fontSize: 20, fontWeight: 'bold', color: '#E23F44', marginBottom: 4 },
  statLabel: { fontSize: 12, color: '#6B7280', textAlign: 'center' },
  youtubeTuneInSection: {
    marginTop: 8,
    marginBottom: 16,
  },
  youtubeTuneInTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1F2937',
    marginBottom: 10,
    
  },
  youtubeThumbPressable: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  youtubeThumbnail: {
    ...StyleSheet.absoluteFillObject,
  },
  youtubePlayOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  youtubePlayCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  youtubePlayIcon: {
    fontSize: 22,
    color: '#fff',
    fontWeight: '800',
  },
  youtubeTuneInSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: '#6B7280',
    marginTop: 12,
    fontWeight: '500',
  },
});