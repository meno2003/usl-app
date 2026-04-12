import { StyleSheet, Text, View, ScrollView, Pressable } from 'react-native'
import { PlayerAvatar } from '../../../lib/PlayerAvatar'
import { formatPlayerListName, playerInitialsFromRow } from '../../../lib/playerDisplayName'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState, useEffect, useMemo } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../../../FirebaseConfig'
import { degreeName } from '../../../lib/degrees'
import { matchDateToMs } from '../../../lib/matches'
import { isFinishedMatchStatus, isMatchFeatured } from '../../../lib/matchStatus'
import { FORMATION_VISUAL_SIX, pickSixForFormation, POS_ORDER } from '../../../lib/formationPlayers'

/**
 * Team detail: roster, formation (saved coords or default six-a-side layout), results list,
 * and tabbed stats. Merges home/away match queries then de-duplicates by id.
 */
const TeamDetails = () => {
  const { teamID } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [teamData, setTeamData] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [teamPlayers, setTeamPlayers] = useState([]);
  const [homeMatches, setHomeMatches] = useState([]);
  const [awayMatches, setAwayMatches] = useState([]);

  useEffect(() => {
    const fetchTeamData = async () => {
      try {
        const teamDoc = await getDoc(doc(db, 'Teams', teamID));
        if (teamDoc.exists()) {
          const data = teamDoc.data();
          setTeamData({
            id: teamDoc.id,
            ...data,
            wins: data.wins ?? data.won ?? 0,
            losses: data.losses ?? data.lost ?? 0,
            draws: data.draws ?? data.drawn ?? 0,
            played: data.played ?? undefined,
            points: data.points ?? undefined,
            goalDiff: data.goalDiff ?? undefined,
            winRate: data.winRate ?? undefined,
            recentMatches: data.recentMatches ?? [],
            formation: data.formation ?? [{ x: '45%', y: '20%' }, { x: '45%', y: '70%' }],
          });
        } else {
          setTeamData(null);
        }
      } catch (error) {
        console.error('Error fetching team:', error);
      }
    };
    fetchTeamData();
  }, [teamID]);

  useEffect(() => {
    const q = query(collection(db, 'Players'), where('teamId', '==', String(teamID)));
    const unsub = onSnapshot(q, (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTeamPlayers(rows);
    });
    return () => unsub();
  }, [teamID]);

  useEffect(() => {
    if (!teamID) return undefined;
    const tid = String(teamID);
    const qHome = query(collection(db, 'Matches'), where('homeTeamId', '==', tid));
    const qAway = query(collection(db, 'Matches'), where('awayTeamId', '==', tid));
    const u1 = onSnapshot(qHome, (snapshot) => {
      setHomeMatches(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    const u2 = onSnapshot(qAway, (snapshot) => {
      setAwayMatches(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => {
      u1();
      u2();
    };
  }, [teamID]);

  // Same match can appear in both listeners if data is mid-flight; Map collapses duplicates.
  const mergedMatches = useMemo(() => {
    const byId = new Map();
    [...homeMatches, ...awayMatches].forEach((m) => byId.set(m.id, m));
    return [...byId.values()].sort((a, b) => matchDateToMs(b.matchDate) - matchDateToMs(a.matchDate));
  }, [homeMatches, awayMatches]);

  /** Matches signup chips "Team 1" … "Team 8" even if `Name` was renamed. */
  const signupTeamNumber = useMemo(() => {
    const tid = String(teamID || '');
    const fromId = tid.match(/^l\d+-t(\d+)$/i);
    if (fromId) {
      const n = Number(fromId[1]);
      return Number.isNaN(n) ? null : n;
    }
    const raw = teamData?.teamNumber ?? teamData?.TeamNumber;
    if (raw != null && raw !== '') {
      const n = Number(raw);
      return Number.isNaN(n) ? null : n;
    }
    return null;
  }, [teamID, teamData?.teamNumber, teamData?.TeamNumber]);

  const recentRowsForUi = useMemo(() => {
    return mergedMatches.map((m) => {
      const isHome = m.homeTeamId === String(teamID);
      const us = isHome ? m.homeScore : m.awayScore;
      const them = isHome ? m.awayScore : m.homeScore;
      const opp = isHome ? m.awayTeamName : m.homeTeamName;
      const status = m.status || 'finished';
      let result = 'D';
      if (isFinishedMatchStatus(status) && us != null && them != null) {
        if (us > them) result = 'W';
        else if (us < them) result = 'L';
      } else {
        result = '–';
      }
      const ms = matchDateToMs(m.matchDate);
      const dateLabel = ms
        ? new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '';
      return {
        id: m.id,
        opponent: opp || 'Opponent',
        scoreUs: us,
        scoreThem: them,
        result,
        date: dateLabel,
        status,
        isFeaturedHome: isMatchFeatured(m),
        goalScorers: m.goalScorers,
        homeStats: m.homeStats,
        awayStats: m.awayStats,
        isHome,
      };
    });
  }, [mergedMatches, teamID]);

  const formationPositions = useMemo(() => {
    const f = teamData?.formation;
    if (Array.isArray(f) && f.length === 6 && f.every((p) => p && (p.x != null || p.left != null) && (p.y != null || p.top != null))) {
      return f.map((p) => ({
        x: p.x != null ? String(p.x) : String(p.left),
        y: p.y != null ? String(p.y) : String(p.top),
      }));
    }
    return FORMATION_VISUAL_SIX;
  }, [teamData?.formation]);

  const formationSix = useMemo(
    () => pickSixForFormation(teamPlayers, teamData),
    [teamPlayers, teamData],
  );

  const statsFromMatches = useMemo(() => {
    let goalsFor = 0;
    let goalsAgainst = 0;
    let totalFouls = 0;
    // Aggregates real goals/fouls from match docs; possession/passAcc below are display-only estimates.
    mergedMatches.forEach((m) => {
      if (!isFinishedMatchStatus(m.status)) return;
      const isHome = m.homeTeamId === String(teamID);
      const hs = Number(m.homeScore);
      const as = Number(m.awayScore);
      if (Number.isNaN(hs) || Number.isNaN(as)) return;
      if (isHome) {
        goalsFor += hs;
        goalsAgainst += as;
        totalFouls += Number(m.homeStats?.fouls) || 0;
      } else {
        goalsFor += as;
        goalsAgainst += hs;
        totalFouls += Number(m.awayStats?.fouls) || 0;
      }
    });
    const n = mergedMatches.filter((m) => isFinishedMatchStatus(m.status)).length;
    // Not stored in Firestore — rough visuals derived from goal share so the tab isn’t empty.
    const possession = n > 0 ? Math.min(95, 45 + Math.round((goalsFor / (goalsFor + goalsAgainst + 1)) * 40)) : 0;
    const passAcc = n > 0 ? Math.min(95, 70 + Math.round((goalsFor / (n * 2 + 1)) * 15)) : 0;
    return { goalsFor, goalsAgainst, totalFouls, finishedCount: n, possession, passAcc };
  }, [mergedMatches, teamID]);

  useEffect(() => {
    if (!teamData) return;
    const played =
      teamData.played ??
      Number(teamData.wins ?? 0) + Number(teamData.draws ?? 0) + Number(teamData.losses ?? 0);
    const winRate = played > 0 ? Math.round((Number(teamData.wins ?? 0) / played) * 100) : 0;
    setTeamData((prev) => (prev ? { ...prev, played, winRate } : prev));
  }, [teamData?.wins, teamData?.draws, teamData?.losses]);

  if (!teamData) {
    return (
      <View style={[styles.container, { paddingTop: insets.top, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: '#7F8C8D', fontSize: 16 }}>Team not found</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
          <Text style={{ color: '#E23F44', fontWeight: '600' }}>‹ Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top }}>
      {/* Header Section */}
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>‹ Back</Text>
        </Pressable>
        <View style={styles.headerContent}>
          <View style={styles.teamLogo}>
            <Text style={styles.logoText}>
              {teamData?.Name ? teamData.Name.substring(0, 2).toUpperCase() : 'TM'}
            </Text>
          </View>
          <View style={styles.teamInfo}>
            <Text style={styles.teamName}>{teamData?.Name || 'Team Name'}</Text>
            {signupTeamNumber != null && (
              <Text style={styles.teamNumberSignupHint}>Team {signupTeamNumber}</Text>
            )}
            <Text style={styles.teamSubtitle}>
              {teamData?.leagueId != null
                ? `${degreeName(teamData.leagueId)} · League`
                : teamData?.degree
                  ? `${teamData.degree}${teamData.degree === 1 ? 'st' : teamData.degree === 2 ? 'nd' : teamData.degree === 3 ? 'rd' : 'th'} Degree`
                  : 'League Team'}
            </Text>
          </View>
        </View>
        
        {/* Stats Bar */}
        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{teamData?.wins ?? '–'}</Text>
            <Text style={styles.statLabel}>Wins</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{teamData?.losses ?? '–'}</Text>
            <Text style={styles.statLabel}>Losses</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{teamData?.winRate != null ? `${teamData.winRate}%` : '–'}</Text>
            <Text style={styles.statLabel}>Win Rate</Text>
          </View>
        </View>
      </View>

      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <Pressable 
          style={[styles.tab, activeTab === 'overview' && styles.activeTab]}
          onPress={() => setActiveTab('overview')}
        >
          <Text style={[styles.tabText, activeTab === 'overview' && styles.activeTabText]}>
            Overview
          </Text>
        </Pressable>
        <Pressable 
          style={[styles.tab, activeTab === 'players' && styles.activeTab]}
          onPress={() => setActiveTab('players')}
        >
          <Text style={[styles.tabText, activeTab === 'players' && styles.activeTabText]}>
            Players
          </Text>
        </Pressable>
        <Pressable 
          style={[styles.tab, activeTab === 'stats' && styles.activeTab]}
          onPress={() => setActiveTab('stats')}
        >
          <Text style={[styles.tabText, activeTab === 'stats' && styles.activeTabText]}>
            Stats
          </Text>
        </Pressable>
      </View>

      {/* Content based on active tab */}
      {activeTab === 'overview' && (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Squad</Text>
            <Text style={styles.sectionHint}>Players linked to this team and their positions</Text>
            {teamPlayers.length === 0 ? (
              <View style={styles.emptyPlayersContainer}>
                <Text style={styles.emptyPlayersText}>No players assigned yet</Text>
              </View>
            ) : (
              teamPlayers.map((p) => (
                <View key={p.id} style={styles.squadRow}>
                  <PlayerAvatar
                    photoURL={p.photoURL}
                    initials={playerInitialsFromRow(p)}
                    size={44}
                    fallbackBg="#3498DB"
                    style={styles.squadAvatar}
                    initialsStyle={styles.squadAvatarText}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.squadName}>
                      {formatPlayerListName(p)}
                    </Text>
                    <Text style={styles.squadPosition}>{p.Position || 'Position not set'}</Text>
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Field Visualization */}
          <View style={styles.fieldCard}>
            <Text style={styles.sectionTitle}>Formation</Text>
            <Text style={styles.formationHint}>
              6-a-side: GK · two defenders · two midfielders · striker (dots show squad order when set).
            </Text>
            <View style={styles.field}>
              <View style={styles.goalTop} />
              <View style={styles.centerCircle} />
              <View style={styles.centerLine} />
              <View style={styles.goalBottom} />
              {formationPositions.map((pos, i) => {
                const player = formationSix[i];
                const initials = player ? playerInitialsFromRow(player) : '?';
                const slot = POS_ORDER[i] || '';
                return (
                  <View
                    key={`slot-${i}`}
                    style={[
                      styles.formationSlotWrap,
                      {
                        top: pos.y,
                        left: pos.x,
                        transform: [{ translateX: -18 }, { translateY: -18 }],
                      },
                    ]}
                  >
                    <View style={styles.formationDotOuter}>
                      <Text style={styles.formationDotInitials} numberOfLines={1}>
                        {initials}
                      </Text>
                    </View>
                    <Text style={styles.formationSlotTag} numberOfLines={1}>
                      {slot}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Recent Matches */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Matches</Text>
            {recentRowsForUi.length === 0 ? (
              <View style={styles.emptyPlayersContainer}>
                <Text style={styles.emptyPlayersText}>No matches recorded yet</Text>
              </View>
            ) : (
              recentRowsForUi.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => router.push(`/Matches/${m.id}`)}
                  style={({ pressed }) => [styles.matchCard, pressed && styles.matchCardPressed]}
                >
                  <View style={styles.matchTeams}>
                    <Text style={styles.matchTeamName}>{teamData?.Name || 'Our Team'}</Text>
                    <View style={styles.scoreContainer}>
                      <Text style={styles.score}>
                        {m.scoreUs != null && m.scoreThem != null ? `${m.scoreUs} – ${m.scoreThem}` : '—'}
                      </Text>
                      {m.result !== '–' ? (
                        <View style={[styles.winBadge, m.result === 'D' && styles.drawBadge, m.result === 'L' && styles.lossBadge]}>
                          <Text style={[styles.winText, m.result === 'D' && styles.drawText, m.result === 'L' && styles.lossText]}>{m.result}</Text>
                        </View>
                      ) : (
                        <View style={styles.scheduledBadge}>
                          <Text style={styles.scheduledText}>{m.isFeaturedHome ? 'FEATURED' : 'TBD'}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.matchTeamName}>{m.opponent}</Text>
                  </View>
                  <Text style={styles.matchDate}>
                    {m.date}
                    {!m.isFeaturedHome && !isFinishedMatchStatus(m.status) && m.status
                      ? m.status === 'upcoming'
                        ? ' · Upcoming'
                        : ` · ${m.status}`
                      : ''}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        </>
      )}

{activeTab === 'players' && (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>Team Players</Text>
    
    {teamPlayers.map((p) => (
      <Pressable
        key={p.id}
        style={styles.playerCard}
        onPress={() => router.push(`/Players/${p.id}`)}
      >
        <PlayerAvatar
          photoURL={p.photoURL}
          initials={playerInitialsFromRow(p)}
          size={50}
          fallbackBg="#3498DB"
          style={styles.playerAvatar}
          initialsStyle={styles.avatarText}
        />
        <View style={styles.playerInfo}>
          <Text style={styles.playerName}>
            {formatPlayerListName(p)}
          </Text>
          <Text style={styles.playerPosition}>
            {p.Position || p.position || 'Unknown'}
          </Text>
        </View>
        <View style={styles.playerStats}>
          <Text style={styles.playerStatNumber}>{p.Goals ?? p.goals ?? 0}</Text>
          <Text style={styles.playerStatLabel}>Goals</Text>
        </View>
      </Pressable>
    ))}

    {teamPlayers.length === 0 && (
      <View style={styles.emptyPlayersContainer}>
        <Text style={styles.emptyPlayersText}>No players assigned to this team</Text>
      </View>
    )}
  </View>
)}

      {activeTab === 'stats' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Team Statistics</Text>
          <Text style={styles.sectionHint}>Totals from finished matches in the database</Text>

          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>{statsFromMatches.finishedCount ? statsFromMatches.goalsFor : '—'}</Text>
              <Text style={styles.statCardLabel}>Goals Scored</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>{statsFromMatches.finishedCount ? statsFromMatches.goalsAgainst : '—'}</Text>
              <Text style={styles.statCardLabel}>Goals Against</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>{statsFromMatches.finishedCount ? `${statsFromMatches.possession}%` : '—'}</Text>
              <Text style={styles.statCardLabel}>Est. Possession</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>{statsFromMatches.finishedCount ? `${statsFromMatches.passAcc}%` : '—'}</Text>
              <Text style={styles.statCardLabel}>Est. Pass Accuracy</Text>
            </View>
          </View>
        </View>
      )}
    </ScrollView>
  )
}

export default TeamDetails

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    backgroundColor: 'white',
    paddingTop: 60,  // Increased from 20 to account for status bar and spacing
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  backButton: {
    position: 'absolute',
    left: 20,
    top: 24,
    paddingVertical: 4,
    paddingHorizontal: 8,
    zIndex: 10,
  },
  backButtonText: {
    color: '#E23F44',
    fontSize: 16,
    fontWeight: '600',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  teamLogo: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#FF6B6B',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  logoText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  teamInfo: {
    flex: 1,
  },
  teamName: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 2,
  },
  teamNumberSignupHint: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E23F44',
    marginBottom: 4,
  },
  teamSubtitle: {
    fontSize: 14,
    color: '#7F8C8D',
  },
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    borderRadius: 15,
    padding: 15,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  statLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#E0E0E0',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'white',
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 15,
    padding: 5,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  activeTab: {
    backgroundColor: '#FF6B6B',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7F8C8D',
  },
  activeTabText: {
    color: 'white',
  },
  section: {
    marginTop: 20,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 15,
  },
  sectionHint: {
    fontSize: 13,
    color: '#95A5A6',
    marginTop: -10,
    marginBottom: 12,
  },
  squadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  squadAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3498DB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  squadAvatarText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  squadName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
  },
  squadPosition: {
    fontSize: 13,
    color: '#E23F44',
    fontWeight: '600',
    marginTop: 2,
  },
  scheduledBadge: {
    backgroundColor: '#95A5A6',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  scheduledText: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
  },
  fieldCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    marginHorizontal: 20,
    marginTop: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  field: {
    height: 200,
    backgroundColor: '#4CAF50',
    borderRadius: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  goalTop: {
    position: 'absolute',
    top: 0,
    left: '30%',
    width: '40%',
    height: 40,
    borderColor: 'white',
    borderWidth: 2,
    borderTopWidth: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  goalBottom: {
    position: 'absolute',
    bottom: 0,
    left: '30%',
    width: '40%',
    height: 40,
    borderColor: 'white',
    borderWidth: 2,
    borderBottomWidth: 0,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  centerCircle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderColor: 'white',
    borderWidth: 2,
    transform: [{ translateX: -30 }, { translateY: -30 }],
  },
  centerLine: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'white',
  },
  formationHint: {
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 10,
    lineHeight: 16,
  },
  formationSlotWrap: {
    position: 'absolute',
    alignItems: 'center',
    width: 40,
  },
  formationDotOuter: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFD93D',
    borderWidth: 2,
    borderColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  formationDotInitials: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1F2937',
  },
  formationSlotTag: {
    marginTop: 2,
    fontSize: 8,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.95)',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  matchCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 15,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  matchCardPressed: {
    opacity: 0.88,
  },
  matchTeams: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  matchTeamName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2C3E50',
    flex: 1,
  },
  scoreContainer: {
    alignItems: 'center',
  },
  score: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  matchDate: {
    fontSize: 12,
    color: '#95A5A6',
  },
  winBadge: {
    backgroundColor: '#27AE60',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  winText: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
  },
  drawBadge: {
    backgroundColor: '#F39C12',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  drawText: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
  },
  lossBadge: {
    backgroundColor: '#E74C3C',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  lossText: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
  },
  playerCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 15,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  playerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#3498DB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 2,
  },
  playerPosition: {
    fontSize: 13,
    color: '#7F8C8D',
  },
  playerStats: {
    alignItems: 'center',
  },
  playerStatNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FF6B6B',
  },
  playerStatLabel: {
    fontSize: 11,
    color: '#7F8C8D',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    width: '48%',
    marginBottom: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  statCardNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FF6B6B',
    marginBottom: 5,
  },
  statCardLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  emptyPlayersContainer: {
  backgroundColor: 'white',
  borderRadius: 15,
  padding: 40,
  alignItems: 'center',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.05,
  shadowRadius: 8,
  elevation: 2,
},
emptyPlayersText: {
  fontSize: 16,
  color: '#7F8C8D',
  textAlign: 'center',
},
});