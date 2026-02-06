import { StyleSheet, Text, View, Pressable, FlatList, TouchableOpacity } from 'react-native'
import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../../../FirebaseConfig'
import { router } from 'expo-router';

export default function TeamsIndex() {
  const [activeTab, setActiveTab] = useState(0);
  const [team, setTeam] = useState([]);

useEffect(() => {
  const teamRef = onSnapshot(collection(db, 'Teams'), snapshot => {
    const teamData = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        name: String(data.Name || ''),
        p1: String(data.Player1 || ''),
        p2: String(data.Player2 || ''),
        p3: String(data.Player3 || ''),
        p4: String(data.Player4 || ''),
        p5: String(data.Player5 || ''),
        p6: String(data.Player6 || ''),
        type: String(data.Type || 'League')
      };
    });
    setTeam(teamData)
  });
  return () => teamRef(); 
}, []);
  const tabs = ['League', 'Qualifier'];

const renderContent = () => {
  const currentTabType = tabs[activeTab]; // 'League' or 'Qualifier'
  const filteredTeams = team.filter(item => item.type === currentTabType);

  return (
    <View style={styles.TeamList}>
      <FlatList
        data={filteredTeams}
        keyExtractor={(item) => item.id}
renderItem={({ item }) => (
  <Pressable
    onPress={() => {
      console.log('button pressed, item.id:', item.id);
      router.push(`/Teams/${item.id}`);
    }}
    style={({ pressed }) => [
      styles.teamItem,
      { backgroundColor: pressed ? '#f0f0f0' : '#FFFFFF' },
    ]}
  >
    <View style={styles.teamContent}>
      <Text style={styles.teamName}>{String(item.name || 'Unnamed Team')}</Text>
<Text style={styles.teamPlayers}>
  {(() => {
    const players = [item.p1, item.p2, item.p3, item.p4, item.p5, item.p6]
      .filter(player => player && player.trim() !== '');
    return players.length > 0 ? players.join(', ') : 'No players assigned';
  })()}
</Text>
      <View style={styles.teamTypeTag}>
        <Text style={styles.teamTypeText}>Type: {String(item.type || 'League')}</Text>
      </View>
    </View>
  </Pressable>
)}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No {currentTabType.toLowerCase()} teams found</Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};

  return (
    <View style={styles.container}>
      {/* Tab Bar */}
      <View style={styles.tabBar}>
        {tabs.map((tab, index) => (
          <TouchableOpacity
            key={tab}
            style={[
              styles.tabButton,
              activeTab === index && styles.activeTabButton
            ]}
            onPress={() => setActiveTab(index)}
          >
            <Text style={[
              styles.tabText,
              activeTab === index && styles.activeTabText
            ]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'white',
    height: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  tabButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  activeTabButton: {
    borderBottomColor: '#E23F44',
  },
  tabText: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '500',
  },
  activeTabText: {
    color: '#E23F44',
    fontWeight: '600',
  },
  TeamList: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 20,
    margin: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  teamItem: {
    marginVertical: 8,
    marginHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  teamContent: {
    padding: 16,
  },
  teamName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 6,
  },
  teamPlayers: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 8,
  },
  teamTypeTag: {
    backgroundColor: '#FEF3F2',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  teamTypeText: {
    fontSize: 12,
    color: '#E23F44',
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
  },
});