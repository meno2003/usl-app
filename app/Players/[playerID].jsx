import { StyleSheet, Text, View, ScrollView, Pressable, Modal, Alert } from 'react-native'
import { PlayerAvatar } from '../../lib/PlayerAvatar'
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, auth } from '../../FirebaseConfig'
import { doc, getDoc, updateDoc } from "firebase/firestore";

const PlayerDetails = () => {
  const { playerID } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [player, setPlayer] = useState(null);
  const [activeSection, setActiveSection] = useState('stats');
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [selectedRating, setSelectedRating] = useState(0);
  const [userPreviousRating, setUserPreviousRating] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const currentUser = auth.currentUser;

  useEffect(() => {
    const getPlayer = async () => {
      try {
        const playerRef = doc(db, 'Players', playerID);
        const snapshot = await getDoc(playerRef);
        
        if (snapshot.exists()) {
          const data = snapshot.data();
          setPlayer({
            id: snapshot.id,
            name: data.Name,
            surname: data.Surname,
            rating: data.Rating || 0,
            country: data.Country,
            degree: data.Degree,
            position: data.Position || 'Forward',
            goals: data.Goals || 0,
            assists: data.Assists || 0,
            matches: data.Matches || 0,
            yellowCards: data.YellowCards || 0,
            redCards: data.RedCards || 0,
            totalRatingPoints: data.totalRatingPoints || 0,
            ratingCount: data.ratingCount || 0,
            userRatings: data.userRatings || {},
            photoURL: data.photoURL || null,
          });
          
          // Check if current user has already rated
          if (currentUser && data.userRatings && data.userRatings[currentUser.uid]) {
            setUserPreviousRating(data.userRatings[currentUser.uid]);
          }
        }
      } catch (error) {
        console.error('Error fetching player:', error);
      }
    };
    
    getPlayer();
  }, [playerID, currentUser]);

  const submitRating = async () => {
    if (!currentUser) {
      Alert.alert('Login Required', 'Please login to rate players');
      return;
    }

    if (selectedRating === 0) {
      Alert.alert('Select Rating', 'Please select a rating from 1 to 10');
      return;
    }

    setIsSubmitting(true);

    try {
      const playerRef = doc(db, 'Players', playerID);
      const playerDoc = await getDoc(playerRef);
      const playerData = playerDoc.data();
      
      let newTotalPoints = playerData.totalRatingPoints || 0;
      let newRatingCount = playerData.ratingCount || 0;
      const userRatings = playerData.userRatings || {};
      
      // Check if user has already rated
      if (userRatings[currentUser.uid]) {
        // Update existing rating
        const oldRating = userRatings[currentUser.uid];
        newTotalPoints = newTotalPoints - oldRating + selectedRating;
      } else {
        // New rating
        newTotalPoints = newTotalPoints + selectedRating;
        newRatingCount = newRatingCount + 1;
      }
      
      // Update user's rating
      userRatings[currentUser.uid] = selectedRating;
      
      // Calculate new average
      const newAverage = newRatingCount > 0 ? Math.round((newTotalPoints / newRatingCount) * 10) / 10 : 0;
      
      // Update Firebase
      await updateDoc(playerRef, {
        totalRatingPoints: newTotalPoints,
        ratingCount: newRatingCount,
        Rating: newAverage,
        userRatings: userRatings
      });

      // Update local state
      setPlayer(prev => ({
        ...prev,
        rating: newAverage,
        totalRatingPoints: newTotalPoints,
        ratingCount: newRatingCount,
        userRatings: userRatings
      }));
      
      setUserPreviousRating(selectedRating);
      setShowRatingModal(false);
      Alert.alert('Success', userRatings[currentUser.uid] ? 'Your rating has been updated!' : 'Your rating has been submitted!');
      
    } catch (error) {
      console.error('Error submitting rating:', error);
      Alert.alert('Error', 'Failed to submit rating. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!player) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading player data...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top }}>
      {/* Player Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerBackground}>
          <Pressable
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backButtonText}>‹ Back</Text>
          </Pressable>
          <PlayerAvatar
            photoURL={player.photoURL}
            initials={`${player.name?.charAt(0) || '?'}${player.surname?.charAt(0) || ''}`}
            size={100}
            fallbackBg="#FFFFFF"
            style={styles.playerAvatar}
            initialsStyle={styles.avatarText}
          />
        </View>
        
        <View style={styles.playerInfoSection}>
          <Text style={styles.playerName}>{player.name} {player.surname}</Text>
          <Text style={styles.playerPosition}>{player.position}</Text>
          
          {/* Rating Badge with Rate Button */}
          <View style={styles.ratingContainer}>
            <View style={styles.ratingBadge}>
              <Text style={styles.ratingNumber}>{player.rating}</Text>
              <Text style={styles.ratingLabel}>Rating</Text>
            </View>
            <Text style={styles.ratingCount}>
              {player.ratingCount > 0 ? `Based on ${player.ratingCount} ratings` : 'No ratings yet'}
            </Text>
            <Pressable 
              style={styles.rateButton}
              onPress={() => {
                setSelectedRating(userPreviousRating || 0);
                setShowRatingModal(true);
              }}
            >
              <Text style={styles.rateButtonText}>
                {userPreviousRating ? `Update Rating (${userPreviousRating}/10)` : 'Rate Player'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Quick Stats Bar */}
      <View style={styles.quickStatsBar}>
        <View style={styles.quickStat}>
          <Text style={styles.quickStatNumber}>{player.goals}</Text>
          <Text style={styles.quickStatLabel}>Goals</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.quickStat}>
          <Text style={styles.quickStatNumber}>{player.assists}</Text>
          <Text style={styles.quickStatLabel}>Assists</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.quickStat}>
          <Text style={styles.quickStatNumber}>{player.matches}</Text>
          <Text style={styles.quickStatLabel}>Matches</Text>
        </View>
      </View>

      {/* Section Tabs */}
      <View style={styles.sectionTabs}>
        <Pressable 
          style={[styles.tab, activeSection === 'stats' && styles.activeTab]}
          onPress={() => setActiveSection('stats')}
        >
          <Text style={[styles.tabText, activeSection === 'stats' && styles.activeTabText]}>
            Statistics
          </Text>
        </Pressable>
        <Pressable 
          style={[styles.tab, activeSection === 'info' && styles.activeTab]}
          onPress={() => setActiveSection('info')}
        >
          <Text style={[styles.tabText, activeSection === 'info' && styles.activeTabText]}>
            Information
          </Text>
        </Pressable>
        <Pressable 
          style={[styles.tab, activeSection === 'performance' && styles.activeTab]}
          onPress={() => setActiveSection('performance')}
        >
          <Text style={[styles.tabText, activeSection === 'performance' && styles.activeTabText]}>
            Performance
          </Text>
        </Pressable>
      </View>

      {/* Content based on active section */}
      {activeSection === 'stats' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Season Statistics</Text>
          
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Text style={styles.statIcon}>⚽</Text>
              </View>
              <Text style={styles.statCardNumber}>{player.goals}</Text>
              <Text style={styles.statCardLabel}>Goals Scored</Text>
            </View>
            
            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Text style={styles.statIcon}>🎯</Text>
              </View>
              <Text style={styles.statCardNumber}>{player.assists}</Text>
              <Text style={styles.statCardLabel}>Assists</Text>
            </View>
            
            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Text style={styles.statIcon}>📊</Text>
              </View>
              <Text style={styles.statCardNumber}>{player.matches}</Text>
              <Text style={styles.statCardLabel}>Matches Played</Text>
            </View>
            
            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Text style={styles.statIcon}>⭐</Text>
              </View>
              <Text style={styles.statCardNumber}>{player.rating}</Text>
              <Text style={styles.statCardLabel}>Community Rating</Text>
            </View>
          </View>

          {/* Discipline Stats */}
          <View style={styles.disciplineCard}>
            <Text style={styles.disciplineTitle}>Discipline</Text>
            <View style={styles.disciplineStats}>
              <View style={styles.disciplineStat}>
                <View style={[styles.cardBadge, styles.yellowCard]}>
                  <Text style={styles.cardNumber}>{player.yellowCards}</Text>
                </View>
                <Text style={styles.disciplineLabel}>Yellow Cards</Text>
              </View>
              <View style={styles.disciplineStat}>
                <View style={[styles.cardBadge, styles.redCard]}>
                  <Text style={styles.cardNumber}>{player.redCards}</Text>
                </View>
                <Text style={styles.disciplineLabel}>Red Cards</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {activeSection === 'info' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Player Information</Text>
          
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Full Name</Text>
              <Text style={styles.infoValue}>{player.name} {player.surname}</Text>
            </View>
            
            <View style={styles.infoDivider} />
            
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Country</Text>
              <Text style={styles.infoValue}>{player.country}</Text>
            </View>
            
            <View style={styles.infoDivider} />
            
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Position</Text>
              <Text style={styles.infoValue}>{player.position}</Text>
            </View>
            
            <View style={styles.infoDivider} />
            
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Education</Text>
              <Text style={styles.infoValue}>{player.degree}</Text>
            </View>
            
            <View style={styles.infoDivider} />
            
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Community Rating</Text>
              <View style={styles.ratingValueBadge}>
                <Text style={styles.ratingValueText}>{player.rating}/10</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {activeSection === 'performance' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Performance Analysis</Text>
          
          <View style={styles.performanceCard}>
            <Text style={styles.performanceTitle}>Goal Contribution</Text>
            <View style={styles.performanceStats}>
              <View style={styles.performanceStat}>
                <Text style={styles.performanceNumber}>
                  {player.goals + player.assists}
                </Text>
                <Text style={styles.performanceLabel}>Total Contributions</Text>
              </View>
              <View style={styles.performanceStat}>
                <Text style={styles.performanceNumber}>
                  {player.matches > 0 ? ((player.goals / player.matches) * 90).toFixed(1) : '0'}
                </Text>
                <Text style={styles.performanceLabel}>Goals per 90 min</Text>
              </View>
            </View>
          </View>

          <View style={styles.performanceCard}>
            <Text style={styles.performanceTitle}>Match Impact</Text>
            <View style={styles.impactBar}>
              <View style={[styles.impactFill, { width: `${Math.min(player.rating * 10, 100)}%` }]} />
            </View>
            <Text style={styles.impactText}>{player.rating}/10 Impact Rating</Text>
          </View>

          <View style={styles.recentFormCard}>
            <Text style={styles.performanceTitle}>Recent Form</Text>
            <View style={styles.formIndicators}>
              <View style={[styles.formDot, styles.formWin]} />
              <View style={[styles.formDot, styles.formWin]} />
              <View style={[styles.formDot, styles.formDraw]} />
              <View style={[styles.formDot, styles.formWin]} />
              <View style={[styles.formDot, styles.formLoss]} />
            </View>
            <Text style={styles.formText}>3W 1D 1L in last 5 matches</Text>
          </View>
        </View>
      )}

      {/* Rating Modal */}
      <Modal
        visible={showRatingModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowRatingModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Rate {player.name} {player.surname}</Text>
            <Text style={styles.modalSubtitle}>Select a rating from 1 to 10</Text>
            
            <View style={styles.ratingGrid}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                <Pressable
                  key={num}
                  style={[
                    styles.ratingOption,
                    selectedRating === num && styles.selectedRating,
                  ]}
                  onPress={() => setSelectedRating(num)}
                >
                  <Text style={[
                    styles.ratingOptionText,
                    selectedRating === num && styles.selectedRatingText
                  ]}>
                    {num}
                  </Text>
                </Pressable>
              ))}
            </View>

            {selectedRating > 0 && (
              <Text style={styles.selectedRatingDisplay}>
                Your Rating: {selectedRating}/10
              </Text>
            )}

            <View style={styles.modalButtons}>
              <Pressable 
                style={styles.cancelButton}
                onPress={() => setShowRatingModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
              
              <Pressable 
                style={[styles.submitButton, isSubmitting && styles.disabledButton]}
                onPress={submitRating}
                disabled={isSubmitting}
              >
                <Text style={styles.submitButtonText}>
                  {isSubmitting ? 'Submitting...' : 'Submit Rating'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  )
}

export default PlayerDetails

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  headerCard: {
    backgroundColor: 'white',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    paddingBottom: 25,
  },
  headerBackground: {
    height: 150,
    backgroundColor: '#E23F44',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  backButton: {
    position: 'absolute',
    left: 20,
    top: 20,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  backButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  playerAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  avatarText: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#E23F44',
  },
  playerInfoSection: {
    alignItems: 'center',
    marginTop: 20,
  },
  playerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 5,
  },
  playerPosition: {
    fontSize: 16,
    color: '#7F8C8D',
    marginBottom: 15,
  },
  ratingContainer: {
    alignItems: 'center',
  },
  ratingBadge: {
    backgroundColor: '#E23F44',
    borderRadius: 20,
    paddingHorizontal: 25,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ratingNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  ratingLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 2,
  },
  ratingCount: {
    fontSize: 12,
    color: '#7F8C8D',
    marginTop: 5,
    marginBottom: 10,
  },
  rateButton: {
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 5,
  },
  rateButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  quickStatsBar: {
    flexDirection: 'row',
    backgroundColor: 'white',
    marginHorizontal: 20,
    marginTop: 20,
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
  quickStat: {
    alignItems: 'center',
    flex: 1,
  },
  quickStatNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  quickStatLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: '#E0E0E0',
  },
  sectionTabs: {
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
    backgroundColor: '#E23F44',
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
    padding: 20,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 20,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    width: '48%',
    marginBottom: 15,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statIconContainer: {
    marginBottom: 10,
  },
  statIcon: {
    fontSize: 30,
  },
  statCardNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#E23F44',
    marginBottom: 5,
  },
  statCardLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  disciplineCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    marginTop: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  disciplineTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 15,
  },
  disciplineStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  disciplineStat: {
    alignItems: 'center',
  },
  cardBadge: {
    width: 50,
    height: 70,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  yellowCard: {
    backgroundColor: '#FFD93D',
  },
  redCard: {
    backgroundColor: '#E74C3C',
  },
  cardNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  disciplineLabel: {
    fontSize: 12,
    color: '#7F8C8D',
  },
  infoCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
  },
  infoLabel: {
    fontSize: 14,
    color: '#7F8C8D',
    flex: 1,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    flex: 1,
    textAlign: 'right',
  },
  infoDivider: {
    height: 1,
    backgroundColor: '#F0F0F0',
  },
  ratingValueBadge: {
    backgroundColor: '#E23F44',
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 15,
  },
  ratingValueText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
  performanceCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  performanceTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 15,
  },
  performanceStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  performanceStat: {
    alignItems: 'center',
  },
  performanceNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#E23F44',
  },
  performanceLabel: {
    fontSize: 12,
    color: '#7F8C8D',
    marginTop: 5,
    textAlign: 'center',
  },
  impactBar: {
    height: 8,
    backgroundColor: '#F0F0F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  impactFill: {
    height: '100%',
    backgroundColor: '#E23F44',
    borderRadius: 4,
  },
  impactText: {
    fontSize: 14,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  recentFormCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  formIndicators: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 10,
  },
  formDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  formWin: {
    backgroundColor: '#27AE60',
  },
  formDraw: {
    backgroundColor: '#F39C12',
  },
  formLoss: {
    backgroundColor: '#E74C3C',
  },
  formText: {
    fontSize: 14,
    color: '#7F8C8D',
    textAlign: 'center',
  },
  // Modal styles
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
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2C3E50',
    textAlign: 'center',
    marginBottom: 5,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#7F8C8D',
    textAlign: 'center',
    marginBottom: 20,
  },
  ratingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  ratingOption: {
    width: '18%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: '#E0E0E0',
    backgroundColor: 'white',
  },
  selectedRating: {
    borderColor: '#E23F44',
    backgroundColor: '#E23F44',
  },
  ratingOptionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
  },
  selectedRatingText: {
    color: 'white',
  },
  selectedRatingDisplay: {
    fontSize: 16,
    fontWeight: '600',
    color: '#E23F44',
    textAlign: 'center',
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
  }
})