import { StyleSheet, Text, View, ScrollView, SafeAreaView, Pressable, Image } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useState, useEffect } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../../FirebaseConfig'
import Logo from '../../assets/Temp-logo.png'

const Home = () => {
  const [activeTab, setActiveTab] = useState('live');
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);

  // Sample match data - replace with real Firebase data
  const sampleMatches = [
    {
      id: '1',
      team1: 'Team 1',
      team2: 'Team 7',
      score1: 2,
      score2: 1,
      status: 'live',
      minute: '67\'',
      league: 'ENGINEERING QUALIFIERS',
      date: '2024-12-15',
      time: '15:30'
    },
    {
      id: '2',
      team1: 'Team 3',
      team2: 'Team 4',
      score1: 1,
      score2: 1,
      status: 'live',
      minute: '45+2\'',
      league: 'ACCOUNTING QUALIFIERS',
      date: '2024-12-15',
      time: '21:00'
    },
    {
      id: '3',
      team1: 'ENGINEERING',
      team2: 'COMPUTER SCIENCE',
      score1: null,
      score2: null,
      status: 'upcoming',
      minute: '',
      league: 'CHAMPIONSHIP FINAL',
      date: '2026-3-15',
      time: '1:30'
    },
    {
      id: '4',
      team1: 'Bayern Munich',
      team2: 'Borussia Dortmund',
      score1: 3,
      score2: 0,
      status: 'finished',
      minute: 'FT',
      league: 'Bundesliga',
      date: '2024-12-14',
      time: '18:30'
    }
  ];

  useEffect(() => {
    // Fetch teams from Firebase
    const teamsUnsubscribe = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      const teamData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setTeams(teamData);
    });

    return () => teamsUnsubscribe();
  }, []);

  const filteredMatches = sampleMatches.filter(match => {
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

  const renderMatchCard = (match, isMain = false) => (
    <Pressable 
      key={match.id} 
      style={isMain ? styles.mainMatchCard : styles.matchCard}
    >
      {/* League and Time Info */}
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

      {/* Teams and Score */}
      <View style={styles.matchContent}>
        <View style={styles.teamContainer}>
          <View style={styles.teamInfo}>
            <View style={styles.teamLogo}>
              <Text style={styles.teamLogoText}>
                {match.team1.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.teamName, isMain && styles.mainTeamName]}>
              {match.team1}
            </Text>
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
              <Text style={styles.teamLogoText}>
                {match.team2.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.teamName, isMain && styles.mainTeamName]}>
              {match.team2}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Image source={Logo} style={styles.logo} />
        </View>

        {/* Tab Navigation */}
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
                ellipsizeMode="tail"
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
              {tab === 'live' && sampleMatches.filter(m => m.status === 'live').length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>
                    {sampleMatches.filter(m => m.status === 'live').length}
                  </Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>

        {/* Matches List */}
        <ScrollView 
          style={styles.matchesList} 
          showsVerticalScrollIndicator={false}
        >
          {filteredMatches.length > 0 ? (
            filteredMatches.map((match, index) => 
              renderMatchCard(match, index === 0 && activeTab === 'live')
            )
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                No {activeTab} matches at the moment
              </Text>
            </View>
          )}

          {/* Quick Stats Section */}
          {activeTab === 'live' && filteredMatches.length > 0 && (
            <View style={styles.statsSection}>
              <Text style={styles.statsTitle}>Today's Stats</Text>
              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{sampleMatches.filter(m => m.status === 'live').length}</Text>
                  <Text style={styles.statLabel}>Live Matches</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{sampleMatches.filter(m => m.status === 'finished').length}</Text>
                  <Text style={styles.statLabel}>Completed</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{teams.length}</Text>
                  <Text style={styles.statLabel}>Total Teams</Text>
                </View>
              </View>
            </View>
          )}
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
  activeTab: {
    backgroundColor: '#E23F44',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  activeTabText: {
    color: 'white',
  },
  tabBadge: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 5,
  },
  tabBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  matchesList: {
    flex: 1,
    paddingHorizontal: 20,
  },
  mainMatchCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    marginVertical: 15,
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
    marginVertical: 8,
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
  liveText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#EF4444',
  },
  timeText: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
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
  teamLogoText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  teamName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
    flex: 1,
  },
  mainTeamName: {
    fontSize: 16,
  },
  score: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    minWidth: 25,
    textAlign: 'center',
  },
  mainScore: {
    fontSize: 24,
  },
  vsContainer: {
    paddingHorizontal: 15,
  },
  vsText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 50,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
  },
  statsSection: {
    marginTop: 30,
    marginBottom: 20,
  },
  statsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 15,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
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
  statNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#E23F44',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
  },
});