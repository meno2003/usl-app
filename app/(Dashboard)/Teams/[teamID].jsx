import { StyleSheet, Text, View, ScrollView, Pressable } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState, useEffect } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../../FirebaseConfig'

// Parse degree-team ID (e.g. "degree-2-team-5") and return mock data for league teams
function parseLeagueTeamId(teamID) {
  const match = String(teamID).match(/^degree-(\d+)-team-(\d+)$/);
  if (!match) return null;
  const [, degree, teamNum] = match;
  const d = parseInt(degree, 10);
  const t = parseInt(teamNum, 10);
  const seed = d * 10 + t;
  const wins = (seed % 7) + 4;
  const losses = (seed % 4) + 1;
  const draws = 2;
  const played = wins + losses + draws;
  const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;
  return {
    id: teamID,
    Name: `Team ${t}`,
    degree: d,
    teamNumber: t,
    wins,
    losses,
    draws,
    played,
    winRate,
    isLeagueTeam: true,
    recentMatches: [
      { opponent: `Team ${(t % 8) + 1}`, scoreUs: 2, scoreThem: 1, result: 'W', date: 'Dec 10, 2024' },
      { opponent: `Team ${((t + 2) % 8) + 1}`, scoreUs: 1, scoreThem: 1, result: 'D', date: 'Dec 5, 2024' },
      { opponent: `Team ${((t + 4) % 8) + 1}`, scoreUs: 0, scoreThem: 2, result: 'L', date: 'Nov 28, 2024' },
      { opponent: `Team ${((t + 1) % 8) + 1}`, scoreUs: 3, scoreThem: 0, result: 'W', date: 'Nov 20, 2024' },
      { opponent: `Team ${((t + 5) % 8) + 1}`, scoreUs: 1, scoreThem: 2, result: 'L', date: 'Nov 15, 2024' },
    ],
    formation: [
      { x: '50%', y: '18%' },
      { x: '30%', y: '38%' },
      { x: '50%', y: '38%' },
      { x: '70%', y: '38%' },
      { x: '25%', y: '65%' },
      { x: '50%', y: '65%' },
      { x: '75%', y: '65%' },
    ],
  };
}

const TeamDetails = () => {
  const { teamID } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const leagueTeam = parseLeagueTeamId(teamID);
  const [teamData, setTeamData] = useState(leagueTeam || null);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    const league = parseLeagueTeamId(teamID);
    if (league) {
      setTeamData(league);
      return;
    }
    const fetchTeamData = async () => {
      try {
        const teamDoc = await getDoc(doc(db, 'Teams', teamID));
        if (teamDoc.exists()) {
          const data = teamDoc.data();
          setTeamData({
            id: teamDoc.id,
            ...data,
            isLeagueTeam: false,
            wins: data.wins ?? 12,
            losses: data.losses ?? 3,
            winRate: data.winRate ?? 80,
            recentMatches: data.recentMatches ?? [
              { opponent: 'Opponents', scoreUs: 3, scoreThem: 1, result: 'W', date: 'Dec 10, 2024' },
              { opponent: 'Rivals FC', scoreUs: 2, scoreThem: 2, result: 'D', date: 'Dec 5, 2024' },
              { opponent: 'Champions', scoreUs: 1, scoreThem: 2, result: 'L', date: 'Nov 28, 2024' },
            ],
            formation: data.formation ?? [{ x: '45%', y: '20%' }, { x: '45%', y: '70%' }],
          });
        }
      } catch (error) {
        console.error('Error fetching team:', error);
      }
    };
    fetchTeamData();
  }, [teamID]);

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
            <Text style={styles.teamSubtitle}>
              {teamData?.degree ? `${teamData.degree}${teamData.degree === 1 ? 'st' : teamData.degree === 2 ? 'nd' : teamData.degree === 3 ? 'rd' : 'th'} Degree` : 'League Team'}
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
          {/* Field Visualization */}
          <View style={styles.fieldCard}>
            <Text style={styles.sectionTitle}>Formation</Text>
            <View style={styles.field}>
              <View style={styles.goalTop} />
              <View style={styles.centerCircle} />
              <View style={styles.centerLine} />
              <View style={styles.goalBottom} />
              {(teamData?.formation && teamData.formation.length > 0
                ? teamData.formation
                : [{ x: '45%', y: '20%' }, { x: '45%', y: '70%' }]
              ).map((pos, i) => (
                <View key={i} style={[styles.playerDot, { top: pos.y, left: pos.x }]} />
              ))}
            </View>
          </View>

          {/* Recent Matches */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Matches</Text>
            {(teamData?.recentMatches && teamData.recentMatches.length > 0
              ? teamData.recentMatches
              : [
                  { opponent: 'Opponents', scoreUs: 3, scoreThem: 1, result: 'W', date: 'Dec 10, 2024' },
                  { opponent: 'Rivals FC', scoreUs: 2, scoreThem: 2, result: 'D', date: 'Dec 5, 2024' },
                  { opponent: 'Champions', scoreUs: 1, scoreThem: 2, result: 'L', date: 'Nov 28, 2024' },
                ]
            ).map((m, i) => (
              <View key={i} style={styles.matchCard}>
                <View style={styles.matchTeams}>
                  <Text style={styles.matchTeamName}>{teamData?.Name || 'Our Team'}</Text>
                  <View style={styles.scoreContainer}>
                    <Text style={styles.score}>{m.scoreUs} – {m.scoreThem}</Text>
                    <View style={[styles.winBadge, m.result === 'D' && styles.drawBadge, m.result === 'L' && styles.lossBadge]}>
                      <Text style={[styles.winText, m.result === 'D' && styles.drawText, m.result === 'L' && styles.lossText]}>{m.result}</Text>
                    </View>
                  </View>
                  <Text style={styles.matchTeamName}>{m.opponent}</Text>
                </View>
                <Text style={styles.matchDate}>{m.date}</Text>
              </View>
            ))}
          </View>
        </>
      )}

{activeTab === 'players' && (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>Team Players</Text>
    
    {/* Render all players dynamically */}
    {Array.from({ length: 6 }, (_, index) => {
      const playerKey = `Player${index + 1}`;
      const playerName = teamData?.[playerKey];
      
      // Only render if player exists
      if (!playerName || playerName.trim() === '') {
        return null;
      }
      
      return (
        <View key={playerKey} style={styles.playerCard}>
          <View style={styles.playerAvatar}>
            <Text style={styles.avatarText}>P{index + 1}</Text>
          </View>
          <View style={styles.playerInfo}>
            <Text style={styles.playerName}>{playerName}</Text>
            <Text style={styles.playerPosition}>Position {index + 1}</Text>
          </View>
          <View style={styles.playerStats}>
            <Text style={styles.playerStatNumber}>{Math.floor(Math.random() * 20)}</Text>
            <Text style={styles.playerStatLabel}>Goals</Text>
          </View>
        </View>
      );
    })}
    
    {/* Show message if no players */}
    {!Array.from({ length: 6 }, (_, index) => teamData?.[`Player${index + 1}`]).some(player => player && player.trim() !== '') && (
      <View style={styles.emptyPlayersContainer}>
        <Text style={styles.emptyPlayersText}>No players assigned to this team</Text>
      </View>
    )}
  </View>
)}

      {activeTab === 'stats' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Team Statistics</Text>
          
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>45</Text>
              <Text style={styles.statCardLabel}>Goals Scored</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>12</Text>
              <Text style={styles.statCardLabel}>Goals Against</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>65%</Text>
              <Text style={styles.statCardLabel}>Possession</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statCardNumber}>89%</Text>
              <Text style={styles.statCardLabel}>Pass Accuracy</Text>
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
  playerDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFD93D',
    borderWidth: 2,
    borderColor: 'white',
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