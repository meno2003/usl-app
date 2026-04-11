import { StyleSheet, Text, View, ScrollView, SafeAreaView, Pressable, Image } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useState, useEffect, useMemo } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { router } from 'expo-router'
import { db } from '../../FirebaseConfig'
import { normalizeMatchForHome } from '../../lib/matches'
import { formatPlayerListName, playerInitialsFromRow } from '../../lib/playerDisplayName'
import Logo from '../../assets/Temp-logo.png'

const Home = () => {
  const [activeTab, setActiveTab] = useState('live');
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [rawMatches, setRawMatches] = useState([]);

  const displayMatches = useMemo(
    () => rawMatches.map((m) => normalizeMatchForHome(m)),
    [rawMatches],
  );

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
        position: doc.data().Position || 'Unknown',
      }));
      setPlayers(playerData.sort((a, b) => b.rating - a.rating));
    });

    return () => { teamsUnsubscribe(); playersUnsubscribe(); };
  }, []);

  const filteredMatches = displayMatches.filter((match) => {
    if (activeTab === 'live') return match.status === 'live';
    if (activeTab === 'upcoming') return match.status === 'upcoming';
    if (activeTab === 'finished') return match.status === 'finished';
    return true;
  });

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

  // ─── Featured Pitch ────────────────────────────────────────────────
  const renderFeaturedPitch = () => {
    const featuredMatch =
      displayMatches.find((m) => m.status === 'finished') || displayMatches[0] || null;
    if (!featuredMatch) return null;

    // 6 players per side: GK, DEF, DEF, MID, ATT, ATT
    const teamA = players.slice(0, 6);
    const teamB = players.slice(6, 12);

    // Formation rows for Team A (attacking upward — bottom half)
    // Each row: array of player indices from teamA
    // Pitch is rendered top-to-bottom:
    //   row 0 (top)    = Team B attackers
    //   row 1          = Team B midfielder
    //   row 2          = Team B defenders
    //   row 3 (center) = Team B GK / Team A GK dividing line
    //   row 4          = Team A defenders
    //   row 5          = Team A midfielder
    //   row 6 (bottom) = Team A attackers

    const formationRows = [
      // Team B (top half, facing down)
      { players: [teamB[4], teamB[5]],         label: 'ATT', side: 'B' },
      { players: [teamB[3]],                   label: 'MID', side: 'B' },
      { players: [teamB[1], teamB[2]],         label: 'DEF', side: 'B' },
      { players: [teamB[0]],                   label: 'GK',  side: 'B' },
      // Team A (bottom half, facing up)
      { players: [teamA[0]],                   label: 'GK',  side: 'A' },
      { players: [teamA[1], teamA[2]],         label: 'DEF', side: 'A' },
      { players: [teamA[3]],                   label: 'MID', side: 'A' },
      { players: [teamA[4], teamA[5]],         label: 'ATT', side: 'A' },
    ];

    const renderPlayerDot = (player, side) => {
      if (!player) return (
        <View style={styles.playerSlot} key={Math.random()}>
          <View style={[styles.playerBubble, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
            <Text style={styles.playerInitials}>?</Text>
          </View>
          <View style={styles.ratingBadge}>
            <Text style={styles.ratingBadgeText}>-</Text>
          </View>
          <Text style={styles.playerDotName}>TBD</Text>
        </View>
      );

      const listLabel = formatPlayerListName(player);
      const initials = playerInitialsFromRow(player);
      const ratingColor = getRatingColor(player.rating);
      const teamColor = side === 'A' ? '#E23F44' : '#3B82F6';

      return (
        <Pressable
          key={player.id}
          style={styles.playerSlot}
          onPress={() => router.push(`/Players/${player.id}`)}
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
            {player.rating > 0 ? Number(player.rating).toFixed(1) : '-'}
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
        <View style={styles.featuredHeader}>
          <View style={styles.featuredTeamSide}>
            <View style={[styles.featuredTeamBadge, { backgroundColor: '#FEF2F2' }]}>
              <Text style={[styles.featuredTeamInitial, { color: '#E23F44' }]}>
                {featuredMatch.team1.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.featuredTeamLabel} numberOfLines={1}>
              {featuredMatch.team1}
            </Text>
          </View>

          <View style={styles.featuredScoreBlock}>
            <View style={styles.featuredScoreRow}>
              <Text style={styles.featuredScoreNum}>
                {featuredMatch.score1 != null ? featuredMatch.score1 : '—'}
              </Text>
              <Text style={styles.featuredScoreDash}> – </Text>
              <Text style={styles.featuredScoreNum}>
                {featuredMatch.score2 != null ? featuredMatch.score2 : '—'}
              </Text>
            </View>
            <View style={styles.featuredFTBadge}>
              <Text style={styles.featuredFTText}>FT</Text>
            </View>
            <Text style={styles.featuredLeagueName}>{featuredMatch.league}</Text>
          </View>

          <View style={[styles.featuredTeamSide, { alignItems: 'flex-end' }]}>
            <View style={[styles.featuredTeamBadge, { backgroundColor: '#EFF6FF' }]}>
              <Text style={[styles.featuredTeamInitial, { color: '#3B82F6' }]}>
                {featuredMatch.team2.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.featuredTeamLabel, { textAlign: 'right' }]} numberOfLines={1}>
              {featuredMatch.team2}
            </Text>
          </View>
        </View>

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
                {row.players.map((p, i) => renderPlayerDot(p, row.side))}
              </View>
            ))}
          </View>
        </View>

        {/* Team colour legend */}
        <View style={styles.pitchLegend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#E23F44' }]} />
            <Text style={styles.legendText}>{featuredMatch.team1}</Text>
          </View>
          <Text style={styles.legendHint}>Tap a player to rate</Text>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#3B82F6' }]} />
            <Text style={styles.legendText}>{featuredMatch.team2}</Text>
          </View>
        </View>
      </View>
    );
  };

  // ─── Regular match card ────────────────────────────────────────────
  const renderMatchCard = (match, isMain = false) => (
    <Pressable key={match.id} style={isMain ? styles.mainMatchCard : styles.matchCard}>
      <View style={styles.matchHeader}>
        <Text style={styles.leagueText}>{match.league}</Text>
        <View style={styles.timeContainer}>
          {match.status === 'live' && (
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          )}
          <Text style={styles.timeText}>
            {match.status === 'live' ? match.minute :
             match.status === 'finished' ? match.minute :
             `${formatDate(match.date)} ${match.time}`}
          </Text>
        </View>
      </View>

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
    </Pressable>
  );

  // ─── Render ────────────────────────────────────────────────────────
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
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
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
              {tab === 'live' && displayMatches.filter((m) => m.status === 'live').length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>
                    {displayMatches.filter((m) => m.status === 'live').length}
                  </Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>

        <ScrollView style={styles.matchesList} showsVerticalScrollIndicator={false}>
          {/* Featured pitch always shown at top */}
          {renderFeaturedPitch()}

          {filteredMatches.length > 0 ? (
            filteredMatches.map((match, index) =>
              renderMatchCard(match, index === 0 && activeTab === 'live')
            )
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No {activeTab} matches at the moment</Text>
            </View>
          )}

          {activeTab === 'live' && filteredMatches.length > 0 && (
            <View style={styles.statsSection}>
              <Text style={styles.statsTitle}>Today's Stats</Text>
              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{displayMatches.filter((m) => m.status === 'live').length}</Text>
                  <Text style={styles.statLabel}>Live Matches</Text>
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

          <View style={{ height: 30 }} />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

export default Home;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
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
    alignItems: 'flex-start',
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
    maxWidth: 80,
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
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    borderLeftWidth: 4,
    borderLeftColor: '#E23F44',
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
  emptyContainer: { alignItems: 'center', paddingVertical: 50 },
  emptyText: { fontSize: 16, color: '#6B7280', textAlign: 'center' },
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
});