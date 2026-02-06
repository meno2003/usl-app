import { StyleSheet, Text, View, ScrollView, Pressable, Modal, TextInput, Alert, FlatList } from 'react-native'
import { useState, useEffect } from 'react'
import { auth, db } from '../../../FirebaseConfig'
import { collection, addDoc, onSnapshot, doc, updateDoc, deleteDoc, getDoc } from 'firebase/firestore'
import { useRouter } from 'expo-router'

const AdminDashboard = () => {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('overview');
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [showManagePlayersModal, setShowManagePlayersModal] = useState(false);
  const [showManageTeamsModal, setShowManageTeamsModal] = useState(false);
  const [showEditPlayerModal, setShowEditPlayerModal] = useState(false);
  const [showEditTeamModal, setShowEditTeamModal] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPlayerPicker, setShowPlayerPicker] = useState(false);
const [selectedPlayerSlot, setSelectedPlayerSlot] = useState('');
const [playerSearch, setPlayerSearch] = useState('');


  
  const [stats, setStats] = useState({
    totalPlayers: 0,
    totalTeams: 0,
    totalMatches: 0,
    pendingActions: 0
  });

  // Form states for adding player
  const [playerForm, setPlayerForm] = useState({
    Name: '',
    Surname: '',
    Country: '',
    Position: '',
    Degree: '',
    Rating: 0,
    Goals: 0,
    Assists: 0,
    Matches: 0
  });

// Form states for adding team
const [teamForm, setTeamForm] = useState({
  Name: '',
  Player1: '',
  Player2: '',
  Player3: '',
  Player4: '',
  Player5: '',
  Player6: '',
  Type: 'League'
});

  useEffect(() => {
    checkAdminStatus();
    fetchStats();
    fetchPlayers();
    fetchTeams();
  }, []);

  const checkAdminStatus = async () => {
    const currentUser = auth.currentUser;
    
    if (!currentUser) {
      Alert.alert('Access Denied', 'Please login to access admin panel');
      router.replace('/');
      return;
    }

    try {
      const userDoc = await getDoc(doc(db, 'Users', currentUser.uid));
      if (userDoc.exists() && userDoc.data().IsAdmin === true) {
        setIsAdmin(true);
      } else {
        Alert.alert('Access Denied', 'You do not have admin privileges');
        router.back();
      }
    } catch (error) {
      console.error('Error checking admin status:', error);
      // For development only - remove in production!
      setIsAdmin(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = () => {
    const playersUnsubscribe = onSnapshot(collection(db, 'Players'), (snapshot) => {
      setStats(prev => ({ ...prev, totalPlayers: snapshot.size }));
    });

    const teamsUnsubscribe = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      setStats(prev => ({ ...prev, totalTeams: snapshot.size }));
    });

    return () => {
      playersUnsubscribe();
      teamsUnsubscribe();
    };
  };

  const fetchPlayers = () => {
    const unsubscribe = onSnapshot(collection(db, 'Players'), (snapshot) => {
      const playerData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setPlayers(playerData);
    });
    return unsubscribe;
  };

  const fetchTeams = () => {
    const unsubscribe = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      const teamData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setTeams(teamData);
    });
    return unsubscribe;
  };

  const handleAddPlayer = async () => {
    if (!playerForm.Name || !playerForm.Surname) {
      Alert.alert('Error', 'Name and Surname are required');
      return;
    }

    try {
      await addDoc(collection(db, 'Players'), {
        ...playerForm,
        Rating: Number(playerForm.Rating) || 0,
        Goals: Number(playerForm.Goals) || 0,
        Assists: Number(playerForm.Assists) || 0,
        Matches: Number(playerForm.Matches) || 0,
        createdAt: new Date().toISOString(),
        totalRatingPoints: 0,
        ratingCount: 0,
        userRatings: {}
      });

      Alert.alert('Success', 'Player added successfully');
      setShowAddPlayerModal(false);
      resetPlayerForm();
    } catch (error) {
      console.error('Error adding player:', error);
      Alert.alert('Error', 'Failed to add player');
    }
  };

  const handleEditPlayer = async () => {
    if (!playerForm.Name || !playerForm.Surname) {
      Alert.alert('Error', 'Name and Surname are required');
      return;
    }

    try {
      await updateDoc(doc(db, 'Players', selectedPlayer.id), {
        Name: playerForm.Name,
        Surname: playerForm.Surname,
        Country: playerForm.Country,
        Position: playerForm.Position,
        Degree: playerForm.Degree,
        Rating: Number(playerForm.Rating) || 0,
        Goals: Number(playerForm.Goals) || 0,
        Assists: Number(playerForm.Assists) || 0,
        Matches: Number(playerForm.Matches) || 0,
        updatedAt: new Date().toISOString()
      });

      Alert.alert('Success', 'Player updated successfully');
      setShowEditPlayerModal(false);
      setSelectedPlayer(null);
      resetPlayerForm();
    } catch (error) {
      console.error('Error updating player:', error);
      Alert.alert('Error', 'Failed to update player');
    }
  };

  const handleDeletePlayer = (player) => {
    Alert.alert(
      'Delete Player',
      `Are you sure you want to delete ${player.Name} ${player.Surname}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'Players', player.id));
              Alert.alert('Success', 'Player deleted successfully');
            } catch (error) {
              console.error('Error deleting player:', error);
              Alert.alert('Error', 'Failed to delete player');
            }
          }
        }
      ]
    );
  };

const handleAddTeam = async () => {
  if (!teamForm.Name) {
    Alert.alert('Error', 'Team name is required');
    return;
  }

  // Check for duplicate players (only check filled slots)
  const filledPlayers = [teamForm.Player1, teamForm.Player2, teamForm.Player3, teamForm.Player4, teamForm.Player5, teamForm.Player6]
    .filter(player => player && player.trim() !== '');
  
  const uniquePlayers = [...new Set(filledPlayers)];
  
  if (filledPlayers.length !== uniquePlayers.length) {
    Alert.alert('Error', 'Cannot select the same player multiple times');
    return;
  }

  try {
    await addDoc(collection(db, 'Teams'), {
      Name: teamForm.Name,
      Player1: teamForm.Player1 || '',
      Player2: teamForm.Player2 || '',
      Player3: teamForm.Player3 || '',
      Player4: teamForm.Player4 || '',
      Player5: teamForm.Player5 || '',
      Player6: teamForm.Player6 || '',
      Type: teamForm.Type,
      createdAt: new Date().toISOString(),
      wins: 0,
      losses: 0,
      draws: 0
    });

    Alert.alert('Success', 'Team added successfully');
    setShowAddTeamModal(false);
    resetTeamForm();
  } catch (error) {
    console.error('Error adding team:', error);
    Alert.alert('Error', 'Failed to add team');
  }
};

const handleEditTeam = async () => {
  if (!teamForm.Name) {
    Alert.alert('Error', 'Team name is required');
    return;
  }

  // Check for duplicate players


  try {
    await updateDoc(doc(db, 'Teams', selectedTeam.id), {
      Name: teamForm.Name,
      Player1: teamForm.Player1 || '',
      Player2: teamForm.Player2 || '',
      Player3: teamForm.Player3 || '',
      Player4: teamForm.Player4 || '',
      Player5: teamForm.Player5 || '',
      Player6: teamForm.Player6 || '',
      Type: teamForm.Type,
      updatedAt: new Date().toISOString()
    });

    Alert.alert('Success', 'Team updated successfully');
    setShowEditTeamModal(false);
    setSelectedTeam(null);
    resetTeamForm();
  } catch (error) {
    console.error('Error updating team:', error);
    Alert.alert('Error', 'Failed to update team');
  }
};

  const handleDeleteTeam = (team) => {
    Alert.alert(
      'Delete Team',
      `Are you sure you want to delete ${team.Name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'Teams', team.id));
              Alert.alert('Success', 'Team deleted successfully');
            } catch (error) {
              console.error('Error deleting team:', error);
              Alert.alert('Error', 'Failed to delete team');
            }
          }
        }
      ]
    );
  };

  const openEditPlayerModal = (player) => {
    setSelectedPlayer(player);
    setPlayerForm({
      Name: player.Name || '',
      Surname: player.Surname || '',
      Country: player.Country || '',
      Position: player.Position || '',
      Degree: player.Degree || '',
      Rating: player.Rating || 0,
      Goals: player.Goals || 0,
      Assists: player.Assists || 0,
      Matches: player.Matches || 0
    });
    setShowEditPlayerModal(true);
  };

const openEditTeamModal = (team) => {
  setSelectedTeam(team);
  setTeamForm({
    Name: team.Name || '',
    Player1: team.Player1 || '',
    Player2: team.Player2 || '',
    Player3: team.Player3 || '',
    Player4: team.Player4 || '',
    Player5: team.Player5 || '',
    Player6: team.Player6 || '',
    Type: team.Type || 'League'
  });
  setShowEditTeamModal(true);
};

  const resetPlayerForm = () => {
    setPlayerForm({
      Name: '',
      Surname: '',
      Country: '',
      Position: '',
      Degree: '',
      Rating: 0,
      Goals: 0,
      Assists: 0,
      Matches: 0
    });
  };

const resetTeamForm = () => {
  setTeamForm({
    Name: '',
    Player1: '',
    Player2: '',
    Player3: '',
    Player4: '',
    Player5: '',
    Player6: '',
    Type: 'League'
  });
};

  const filteredPlayers = players.filter(player => 
    `${player.Name} ${player.Surname}`.toLowerCase().includes(searchQuery.toLowerCase())
  );

const filteredTeams = teams.filter(team => 
  team.Name?.toLowerCase().includes(searchQuery.toLowerCase())
);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Checking admin access...</Text>
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorText}>Access Denied</Text>
      </View>
    );
  }

  {/* Manage Teams Modal */}

console.log('showManageTeamsModal:', showManageTeamsModal);
console.log('teams data:', teams);
console.log('filteredTeams:', filteredTeams);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.title}>Admin Dashboard</Text>
          <Text style={styles.subtitle}>Manage your sports app</Text>
        </View>
        <View style={styles.userBadge}>
          <Text style={styles.userBadgeText}>ADMIN</Text>
        </View>
      </View>

      {/* Stats Overview */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.totalPlayers}</Text>
          <Text style={styles.statLabel}>Players</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.totalTeams}</Text>
          <Text style={styles.statLabel}>Teams</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.totalMatches}</Text>
          <Text style={styles.statLabel}>Matches</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.pendingActions}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
      </View>

      {/* Management Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Management Actions</Text>
        
        <View style={styles.actionsGrid}>
          <Pressable 
            style={[styles.actionCard, styles.addCard]}
            onPress={() => setShowAddPlayerModal(true)}
          >
            <View style={styles.actionIcon}>
              <Text style={styles.actionEmoji}>➕</Text>
            </View>
            <Text style={styles.actionTitle}>Add Player</Text>
            <Text style={styles.actionDescription}>Register new player</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.addCard]}
            onPress={() => setShowAddTeamModal(true)}
          >
            <View style={styles.actionIcon}>
              <Text style={styles.actionEmoji}>➕</Text>
            </View>
            <Text style={styles.actionTitle}>Add Team</Text>
            <Text style={styles.actionDescription}>Create new team</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => setShowManagePlayersModal(true)}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>✏️</Text>
            </View>
            <Text style={styles.actionTitle}>Manage Players</Text>
            <Text style={styles.actionDescription}>Edit or delete</Text>
          </Pressable>

          <Pressable 
            style={[styles.actionCard, styles.manageCard]}
            onPress={() => setShowManageTeamsModal(true)}
          >
            <View style={[styles.actionIcon, styles.manageIcon]}>
              <Text style={styles.actionEmoji}>✏️</Text>
            </View>
            <Text style={styles.actionTitle}>Manage Teams</Text>
            <Text style={styles.actionDescription}>Edit or delete</Text>
          </Pressable>
        </View>
      </View>

      {/* Player Form Modal (Add/Edit) */}
      <Modal
        visible={showAddPlayerModal || showEditPlayerModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          setShowAddPlayerModal(false);
          setShowEditPlayerModal(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>
                {showEditPlayerModal ? 'Edit Player' : 'Add New Player'}
              </Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>First Name *</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Name}
                  onChangeText={(text) => setPlayerForm({...playerForm, Name: text})}
                  placeholder="Enter first name"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Surname *</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Surname}
                  onChangeText={(text) => setPlayerForm({...playerForm, Surname: text})}
                  placeholder="Enter surname"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Country</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Country}
                  onChangeText={(text) => setPlayerForm({...playerForm, Country: text})}
                  placeholder="Enter country"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Position</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Position}
                  onChangeText={(text) => setPlayerForm({...playerForm, Position: text})}
                  placeholder="e.g., Forward, Midfielder"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Education/Degree</Text>
                <TextInput
                  style={styles.input}
                  value={playerForm.Degree}
                  onChangeText={(text) => setPlayerForm({...playerForm, Degree: text})}
                  placeholder="Enter education"
                />
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, {flex: 1}]}>
                  <Text style={styles.inputLabel}>Rating</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Rating.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Rating: text})}
                    placeholder="0-10"
                    keyboardType="numeric"
                  />
                </View>

                <View style={[styles.inputGroup, {flex: 1, marginLeft: 10}]}>
                  <Text style={styles.inputLabel}>Goals</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Goals.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Goals: text})}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, {flex: 1}]}>
                  <Text style={styles.inputLabel}>Assists</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Assists.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Assists: text})}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                </View>

                <View style={[styles.inputGroup, {flex: 1, marginLeft: 10}]}>
                  <Text style={styles.inputLabel}>Matches</Text>
                  <TextInput
                    style={styles.input}
                    value={playerForm.Matches.toString()}
                    onChangeText={(text) => setPlayerForm({...playerForm, Matches: text})}
                    placeholder="0"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.modalButtons}>
                <Pressable 
                  style={styles.cancelButton}
                  onPress={() => {
                    setShowAddPlayerModal(false);
                    setShowEditPlayerModal(false);
                    setSelectedPlayer(null);
                    resetPlayerForm();
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                
                <Pressable 
                  style={styles.submitButton}
                  onPress={showEditPlayerModal ? handleEditPlayer : handleAddPlayer}
                >
                  <Text style={styles.submitButtonText}>
                    {showEditPlayerModal ? 'Update' : 'Add'} Player
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Team Form Modal (Add/Edit) */}
<Modal
  visible={showAddTeamModal || showEditTeamModal}
  transparent={true}
  animationType="slide"
  onRequestClose={() => {
    setShowAddTeamModal(false);
    setShowEditTeamModal(false);
  }}
>
  <View style={styles.modalOverlay}>
    <View style={styles.modalContent}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.modalTitle}>
          {showEditTeamModal ? 'Edit Team' : 'Add New Team'}
        </Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Team Name *</Text>
          <TextInput
            style={styles.input}
            value={teamForm.Name}
            onChangeText={(text) => setTeamForm({...teamForm, Name: text})}
            placeholder="Enter team name"
          />
        </View>

        {/* Player Selection Slots */}
        {Array.from({ length: 6 }, (_, index) => {
          const playerKey = `Player${index + 1}`;
          
          return (
            <View key={playerKey} style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Player {index + 1} (Optional)
              </Text>
              <Pressable 
                style={styles.playerSelector}
                onPress={() => {
                  setSelectedPlayerSlot(playerKey);
                  setShowPlayerPicker(true);
                }}
              >
                <Text style={styles.playerSelectorText}>
                  {teamForm[playerKey] || `Select Player ${index + 1}`}
                </Text>
                <Text style={styles.dropdownArrow}>▼</Text>
              </Pressable>
              
              {teamForm[playerKey] && (
                <Pressable 
                  style={styles.clearPlayerButton}
                  onPress={() => setTeamForm({...teamForm, [playerKey]: ''})}
                >
                  <Text style={styles.clearPlayerText}>Clear</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Team Type</Text>
          <View style={styles.typeSelector}>
            <Pressable
              style={[styles.typeOption, teamForm.Type === 'League' && styles.typeOptionActive]}
              onPress={() => setTeamForm({...teamForm, Type: 'League'})}
            >
              <Text style={[styles.typeOptionText, teamForm.Type === 'League' && styles.typeOptionTextActive]}>
                League
              </Text>
            </Pressable>
            <Pressable
              style={[styles.typeOption, teamForm.Type === 'Qualifier' && styles.typeOptionActive]}
              onPress={() => setTeamForm({...teamForm, Type: 'Qualifier'})}
            >
              <Text style={[styles.typeOptionText, teamForm.Type === 'Qualifier' && styles.typeOptionTextActive]}>
                Qualifier
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.modalButtons}>
          <Pressable 
            style={styles.cancelButton}
            onPress={() => {
              setShowAddTeamModal(false);
              setShowEditTeamModal(false);
              setSelectedTeam(null);
              resetTeamForm();
            }}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </Pressable>
          
          <Pressable 
            style={styles.submitButton}
            onPress={showEditTeamModal ? handleEditTeam : handleAddTeam}
          >
            <Text style={styles.submitButtonText}>
              {showEditTeamModal ? 'Update' : 'Add'} Team
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  </View>
</Modal>

{/* Universal Player Picker Modal */}
<Modal
  visible={showPlayerPicker}
  transparent={true}
  animationType="fade"
  onRequestClose={() => setShowPlayerPicker(false)}
>
  <View style={styles.pickerOverlay}>
    <View style={styles.pickerContainer}>
      <Text style={styles.pickerTitle}>Select {selectedPlayerSlot.replace('Player', 'Player ')}</Text>
      
      <TextInput
        style={styles.searchInput}
        placeholder="Search players..."
        value={playerSearch}
        onChangeText={setPlayerSearch}
        autoFocus={true}
      />
      
      <FlatList
        data={players.filter(player => 
          `${player.Name} ${player.Surname}`.toLowerCase().includes(playerSearch.toLowerCase())
        )}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            style={styles.pickerItem}
            onPress={() => {
              setTeamForm({...teamForm, [selectedPlayerSlot]: `${item.Name} ${item.Surname}`});
              setShowPlayerPicker(false);
              setPlayerSearch('');
            }}
          >
            <Text style={styles.pickerItemText}>
              {item.Name} {item.Surname}
            </Text>
            <Text style={styles.pickerItemSubtext}>
              {item.Position || 'No position'} • Rating: {item.Rating || 0}
            </Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <Text style={styles.emptyPickerText}>No players found</Text>
        }
      />
      
      <Pressable 
        style={styles.pickerCancelButton}
        onPress={() => {
          setShowPlayerPicker(false);
          setPlayerSearch('');
        }}
      >
        <Text style={styles.pickerCancelText}>Cancel</Text>
      </Pressable>
    </View>
  </View>
</Modal>


      {/* Manage Players Modal */}
      <Modal
        visible={showManagePlayersModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowManagePlayersModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, styles.largeModal]}>
            <Text style={styles.modalTitle}>Manage Players</Text>
            
            <TextInput
              style={styles.searchInput}
              placeholder="Search players..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            <FlatList
              data={filteredPlayers}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <View style={styles.listItem}>
                  <View style={styles.listItemInfo}>
                    <Text style={styles.listItemTitle}>
                      {item.Name} {item.Surname}
                    </Text>
                    <Text style={styles.listItemSubtitle}>
                      {item.Position || 'No position'} • Rating: {item.Rating || 0}
                    </Text>
                  </View>
                  <View style={styles.listItemActions}>
                    <Pressable
                      style={styles.editButton}
                      onPress={() => {
                        setShowManagePlayersModal(false);
                        openEditPlayerModal(item);
                      }}
                    >
                      <Text style={styles.editButtonText}>✏️</Text>
                    </Pressable>
                    <Pressable
                      style={styles.deleteButton}
                      onPress={() => handleDeletePlayer(item)}
                    >
                      <Text style={styles.deleteButtonText}>🗑️</Text>
                    </Pressable>
                  </View>
                </View>
              )}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No players found</Text>
              }
              style={styles.listContainer}
            />

            <Pressable 
              style={styles.closeButton}
              onPress={() => {
                setShowManagePlayersModal(false);
                setSearchQuery('');
              }}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Manage Teams Modal */}

    {/* Manage Teams Modal - Debug Version */}
{/* Manage Teams Modal - Working Version */}
<Modal
  visible={showManageTeamsModal}
  transparent={true}
  animationType="slide"
  onRequestClose={() => setShowManageTeamsModal(false)}
>
  <View style={styles.modalOverlay}>
    <View style={[styles.modalContent, styles.largeModal]}>
      <Text style={styles.modalTitle}>Manage Teams</Text>
      
      <TextInput
        style={styles.searchInput}
        placeholder="Search teams..."
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      <FlatList
        data={filteredTeams}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.listItem}>
            <View style={styles.listItemInfo}>
              <Text style={styles.listItemTitle}>{String(item.Name || 'Unnamed Team')}</Text>
              <Text style={styles.listItemSubtitle}>
                {String(item.Player1 || 'Unknown')} & {String(item.Player2 || 'Unknown')}
              </Text>
            </View>
            <View style={styles.listItemActions}>
              <Pressable
                style={styles.editButton}
                onPress={() => {
                  setShowManageTeamsModal(false);
                  openEditTeamModal(item);
                }}
              >
                <Text style={styles.editButtonText}>✏️</Text>
              </Pressable>
              <Pressable
                style={styles.deleteButton}
                onPress={() => handleDeleteTeam(item)}
              >
                <Text style={styles.deleteButtonText}>🗑️</Text>
              </Pressable>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No teams found</Text>
        }
        style={styles.listContainer}
      />

      <Pressable 
        style={styles.closeButton}
        onPress={() => {
          setShowManageTeamsModal(false);
          setSearchQuery('');
        }}
      >
        <Text style={styles.closeButtonText}>Close</Text>
      </Pressable>
    </View>
  </View>
</Modal>
    </ScrollView>
  );
};

export default AdminDashboard;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  addCard: {
    borderWidth: 2,
    borderColor: '#E8F5E9',
  },
  manageCard: {
    borderWidth: 2,
    borderColor: '#FFF3E0',
  },
  actionIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  manageIcon: {
    backgroundColor: '#FFF3E0',
  },
  actionEmoji: {
    fontSize: 30,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 5,
  },
  actionDescription: {
    fontSize: 12,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 25,
    width: '90%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  largeModal: {
    maxHeight: '90%',
    maxWidth: 500,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 20,
    textAlign: 'center',
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#F8F9FA',
    marginBottom: 15,
  },
  listContainer: {
    maxHeight: 400,
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  listItemInfo: {
    flex: 1,
  },
  listItemTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 4,
  },
  listItemSubtitle: {
    fontSize: 14,
    color: '#7F8C8D',
  },
  listItemActions: {
    flexDirection: 'row',
    gap: 10,
  },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#3498DB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editButtonText: {
    fontSize: 18,
  },
  deleteButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#E74C3C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 18,
  },
  emptyText: {
    textAlign: 'center',
    color: '#7F8C8D',
    fontSize: 16,
    marginVertical: 20,
  },
  inputGroup: {
    marginBottom: 15,
  },
  inputRow: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  inputLabel: {
    fontSize: 14,
    color: '#7F8C8D',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#F8F9FA',
  },
  typeSelector: {
    flexDirection: 'row',
    gap: 10,
  },
  typeOption: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    alignItems: 'center',
  },
  typeOptionActive: {
    backgroundColor: '#E23F44',
    borderColor: '#E23F44',
  },
  typeOptionText: {
    fontSize: 14,
    color: '#7F8C8D',
    fontWeight: '600',
  },
  typeOptionTextActive: {
    color: 'white',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  cancelButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginRight: 10,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  submitButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    backgroundColor: '#E23F44',
    marginLeft: 10,
    alignItems: 'center',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
  closeButton: {
    padding: 15,
    borderRadius: 10,
    backgroundColor: '#2C3E50',
    alignItems: 'center',
    marginTop: 15,
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',

    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  errorText: {
    fontSize: 18,
    color: '#E74C3C',
    fontWeight: '600',
  },
  header: {
    backgroundColor: '#2C3E50',
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  headerContent: {
    flex: 1,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: '#BDC3C7',
  },
  userBadge: {
    backgroundColor: '#E74C3C',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
  },
  userBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 20,
    paddingTop: 30,
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 15,
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 5,
  },
  statLabel: {
    fontSize: 12,
    color: '#7F8C8D',
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 15,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    width: '48%',
    marginBottom: 15,
    alignItems: 'center',
  },
  dropdownContainer: {
  maxHeight: 150,
  borderWidth: 1,
  borderColor: '#E0E0E0',
  borderRadius: 10,
  backgroundColor: '#F8F9FA',
},
playerOption: {
  padding: 12,
  borderBottomWidth: 1,
  borderBottomColor: '#E0E0E0',
},
playerOptionSelected: {
  backgroundColor: '#E23F44',
},
playerOptionText: {
  fontSize: 16,
  color: '#2C3E50',
},
playerOptionTextSelected: {
  color: 'white',
  fontWeight: '600',
},
playerSelector: {
  borderWidth: 1,
  borderColor: '#E0E0E0',
  borderRadius: 10,
  paddingHorizontal: 15,
  paddingVertical: 12,
  backgroundColor: '#F8F9FA',
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
},
playerSelectorText: {
  fontSize: 16,
  color: '#2C3E50',
},
dropdownArrow: {
  fontSize: 12,
  color: '#7F8C8D',
},
pickerOverlay: {
  flex: 1,
  backgroundColor: 'rgba(0, 0, 0, 0.5)',
  justifyContent: 'center',
  alignItems: 'center',
},
pickerContainer: {
  backgroundColor: 'white',
  borderRadius: 15,
  width: '80%',
  maxHeight: '60%',
  padding: 20,
},
pickerTitle: {
  fontSize: 18,
  fontWeight: 'bold',
  color: '#2C3E50',
  marginBottom: 15,
  textAlign: 'center',
},
pickerItem: {
  paddingVertical: 15,
  paddingHorizontal: 10,
  borderBottomWidth: 1,
  borderBottomColor: '#F0F0F0',
},
pickerItemText: {
  fontSize: 16,
  color: '#2C3E50',
},
pickerCancelButton: {
  marginTop: 15,
  padding: 12,
  backgroundColor: '#E74C3C',
  borderRadius: 8,
  alignItems: 'center',
},
pickerCancelText: {
  color: 'white',
  fontSize: 16,
  fontWeight: '600',
},
pickerItemSubtext: {
  fontSize: 14,
  color: '#7F8C8D',
  marginTop: 2,
},
emptyPickerText: {
  textAlign: 'center',
  color: '#7F8C8D',
  fontSize: 16,
  padding: 20,
},
clearPlayerButton: {
  marginTop: 5,
  alignSelf: 'flex-end',
  paddingHorizontal: 8,
  paddingVertical: 4,
  backgroundColor: '#E74C3C',
  borderRadius: 4,
},
clearPlayerText: {
  color: 'white',
  fontSize: 12,
},
}
)