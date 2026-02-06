import { StyleSheet, Text, View, ScrollView, FlatList, Pressable } from 'react-native'
import { db } from '../../FirebaseConfig'
import { collection, onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { Link } from "expo-router"

const PlayerLeaderboard = () => {
  const [players, setPlayers] = useState([]);
  const [filterType, setFilterType] = useState('all'); // 'all', 'top10', 'rising'
  
  useEffect(() => {
    const playerRef = onSnapshot(collection(db, 'Players'), snapshot => {
      const playerData = snapshot.docs.map(doc => ({
        id: doc.id,
        name: doc.data().Name,
        surname: doc.data().Surname,
        rating: doc.data().Rating || 0,
        position: doc.data().Position || 'Unknown',
        team: doc.data().Team || 'Free Agent',
        goals: doc.data().Goals || 0,
        assists: doc.data().Assists || 0,
      }));
      
      // Sort by rating (highest to lowest)
      const sortedPlayers = playerData.sort((a, b) => b.rating - a.rating);
      setPlayers(sortedPlayers);
    });
    
    return () => playerRef();
  }, []);

  // Filter players based on selected filter
  const getFilteredPlayers = () => {
    switch(filterType) {
      case 'top10':
        return players.slice(0, 10);
      case 'rising':
        // You could implement logic for rising stars (e.g., players with recent improvements)
        return players.filter(p => p.rating >= 75 && p.rating <= 85);
      default:
        return players;
    }
  };

  const getRankBadgeColor = (index) => {
    if (index === 0) return '#FFD700'; // Gold
    if (index === 1) return '#C0C0C0'; // Silver
    if (index === 2) return '#CD7F32'; // Bronze
    return '#E0E0E0'; // Default
  };

  const getRankIcon = (index) => {
    if (index === 0) return '👑';
    if (index === 1) return '🥈';
    if (index === 2) return '🥉';
    return null;
  };

  const renderPlayer = ({ item, index }) => {
    const isTopThree = index < 3;
    
    return (
      <Link href={`/Players/${item.id}`} asChild>
        <Pressable>
          {({ pressed }) => (
            <View style={[
              styles.playerCard,
              isTopThree && styles.topPlayerCard,
              pressed && styles.pressedCard
            ]}>
              {/* Rank Badge */}
              <View style={[
                styles.rankBadge,
                { backgroundColor: getRankBadgeColor(index) }
              ]}>
                {getRankIcon(index) ? (
                  <Text style={styles.rankIcon}>{getRankIcon(index)}</Text>
                ) : (
                  <Text style={styles.rankNumber}>{index + 1}</Text>
                )}
              </View>

              {/* Player Avatar */}
              <View style={[
                styles.playerAvatar,
                isTopThree && styles.topPlayerAvatar
              ]}>
                <Text style={styles.avatarText}>
                  {item.name?.charAt(0)}{item.surname?.charAt(0)}
                </Text>
              </View>

              {/* Player Info */}
              <View style={styles.playerInfo}>
                <Text style={[
                  styles.playerName,
                  isTopThree && styles.topPlayerName
                ]}>
                  {item.name} {item.surname}
                </Text>
                <Text style={styles.playerDetails}>
                  {item.position} • {item.team}
                </Text>
                <View style={styles.statsRow}>
                  <Text style={styles.miniStat}>⚽ {item.goals}</Text>
                  <Text style={styles.miniStat}>🎯 {item.assists}</Text>
                </View>
              </View>

              {/* Rating */}
              <View style={styles.ratingSection}>
                <Text style={[
                  styles.ratingNumber,
                  isTopThree && styles.topRatingNumber
                ]}>
                  {item.rating}
                </Text>
                <Text style={styles.ratingLabel}>Rating</Text>
              </View>
            </View>
          )}
        </Pressable>
      </Link>
    );
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Player Rankings</Text>
        <Text style={styles.subtitle}>Season 2024/25</Text>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterContainer}>
        <Pressable 
          style={[styles.filterTab, filterType === 'all' && styles.activeFilter]}
          onPress={() => setFilterType('all')}
        >
          <Text style={[styles.filterText, filterType === 'all' && styles.activeFilterText]}>
            All Players
          </Text>
        </Pressable>
        <Pressable 
          style={[styles.filterTab, filterType === 'top10' && styles.activeFilter]}
          onPress={() => setFilterType('top10')}
        >
          <Text style={[styles.filterText, filterType === 'top10' && styles.activeFilterText]}>
            Top 10
          </Text>
        </Pressable>
        <Pressable 
          style={[styles.filterTab, filterType === 'rising' && styles.activeFilter]}
          onPress={() => setFilterType('rising')}
        >
          <Text style={[styles.filterText, filterType === 'rising' && styles.activeFilterText]}>
            Rising Stars
          </Text>
        </Pressable>
      </View>

      {/* Stats Summary */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>{players.length}</Text>
          <Text style={styles.summaryLabel}>Total Players</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {players.length > 0 ? Math.round(players.reduce((acc, p) => acc + p.rating, 0) / players.length) : 0}
          </Text>
          <Text style={styles.summaryLabel}>Avg Rating</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {players[0]?.rating || 0}
          </Text>
          <Text style={styles.summaryLabel}>Top Rating</Text>
        </View>
      </View>

      {/* Player List */}
      <FlatList
        data={getFilteredPlayers()}
        keyExtractor={item => item.id}
        renderItem={renderPlayer}
        scrollEnabled={false}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No players found</Text>
          </View>
        }
      />
    </ScrollView>
  );
};

export default PlayerLeaderboard;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  topSpacer: {
    height: 40,  // Reduced to just account for status bar
    backgroundColor: 'white',
  },
  header: {
    backgroundColor: 'white',
    paddingTop: 30,  // Additional padding within the header
    paddingBottom: 25,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  filterContainer: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 20,
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 5,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  activeFilter: {
    backgroundColor: '#E23F44',
  },
  filterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7F8C8D',
  },
  activeFilterText: {
    color: 'white',
  },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: 'white',
    marginHorizontal: 20,
    marginTop: 15,
    borderRadius: 15,
    padding: 20,
    justifyContent: 'space-around',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  summaryItem: {
    alignItems: 'center',
    flex: 1,
  },
  summaryNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#E23F44',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    marginTop: 4,
  },
  summaryDivider: {
    width: 1,
    height: 40,
    backgroundColor: '#E0E0E0',
  },
  listContent: {
    padding: 20,
    paddingTop: 15,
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
    elevation: 3,
  },
  topPlayerCard: {
    backgroundColor: '#FFF5F5',
    borderWidth: 2,
    borderColor: '#FFE0E0',
  },
  pressedCard: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rankIcon: {
    fontSize: 18,
  },
  rankNumber: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#666',
  },
  playerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E23F44',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  topPlayerAvatar: {
    backgroundColor: '#FF6B6B',
    borderWidth: 2,
    borderColor: '#FFD700',
  },
  avatarText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 3,
  },
  topPlayerName: {
    fontSize: 17,
    fontWeight: 'bold',
  },
  playerDetails: {
    fontSize: 13,
    color: '#7F8C8D',
    marginBottom: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  miniStat: {
    fontSize: 12,
    color: '#95A5A6',
  },
  ratingSection: {
    alignItems: 'center',
    paddingLeft: 15,
    borderLeftWidth: 1,
    borderLeftColor: '#F0F0F0',
    minWidth: 70,
  },
  ratingNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#E23F44',
  },
  topRatingNumber: {
    fontSize: 28,
    color: '#FF6B6B',
  },
  ratingLabel: {
    fontSize: 11,
    color: '#7F8C8D',
    marginTop: 2,
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#7F8C8D',
  },
});