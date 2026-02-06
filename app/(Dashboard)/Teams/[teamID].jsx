import { StyleSheet, Text, View, ScrollView, Pressable } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useState, useEffect } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../../FirebaseConfig'

const TeamDetails = () => {
  const { teamID } = useLocalSearchParams();
  const [teamData, setTeamData] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    const fetchTeamData = async () => {
      try {
        const teamDoc = await getDoc(doc(db, 'Teams', teamID));
        if (teamDoc.exists()) {
          setTeamData({
            id: teamDoc.id,
            ...teamDoc.data()
          });
        }
      } catch (error) {
        console.error('Error fetching team:', error);
      }
    };
    fetchTeamData();
  }, [teamID]);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header Section */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <View style={styles.teamLogo}>
            <Text style={styles.logoText}>
              {teamData?.Name ? teamData.Name.substring(0, 2).toUpperCase() : 'TM'}
            </Text>
          </View>
          <View style={styles.teamInfo}>
            <Text style={styles.teamName}>{teamData?.Name || 'Team Name'}</Text>
            <Text style={styles.teamSubtitle}>League Team</Text>
          </View>
        </View>
        
        {/* Stats Bar */}
        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>12</Text>
            <Text style={styles.statLabel}>Wins</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>3</Text>
            <Text style={styles.statLabel}>Losses</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>80%</Text>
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
              {/* Player positions */}
              <View style={[styles.playerDot, { top: '20%', left: '45%' }]} />
              <View style={[styles.playerDot, { top: '70%', left: '45%' }]} />
            </View>
          </View>

          {/* Recent Matches */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Matches</Text>
            
            <View style={styles.matchCard}>
              <View style={styles.matchTeams}>
                <Text style={styles.matchTeamName}>{teamData?.Name || 'Our Team'}</Text>
                <View style={styles.scoreContainer}>
                  <Text style={styles.score}>3 - 1</Text>
                  <View style={styles.winBadge}>
                    <Text style={styles.winText}>W</Text>
                  </View>
                </View>
                <Text style={styles.matchTeamName}>Opponents</Text>
              </View>
              <Text style={styles.matchDate}>Dec 10, 2024</Text>
            </View>

            <View style={styles.matchCard}>
              <View style={styles.matchTeams}>
                <Text style={styles.matchTeamName}>{teamData?.Name || 'Our Team'}</Text>
                <View style={styles.scoreContainer}>
                  <Text style={styles.score}>2 - 2</Text>
                  <View style={styles.drawBadge}>
                    <Text style={styles.drawText}>D</Text>
                  </View>
                </View>
                <Text style={styles.matchTeamName}>Rivals FC</Text>
              </View>
              <Text style={styles.matchDate}>Dec 5, 2024</Text>
            </View>

            <View style={styles.matchCard}>
              <View style={styles.matchTeams}>
                <Text style={styles.matchTeamName}>{teamData?.Name || 'Our Team'}</Text>
                <View style={styles.scoreContainer}>
                  <Text style={styles.score}>1 - 2</Text>
                  <View style={styles.lossBadge}>
                    <Text style={styles.lossText}>L</Text>
                  </View>
                </View>
                <Text style={styles.matchTeamName}>Champions</Text>
              </View>
              <Text style={styles.matchDate}>Nov 28, 2024</Text>
            </View>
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