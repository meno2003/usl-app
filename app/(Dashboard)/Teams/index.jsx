import { StyleSheet, Text, View, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Svg, Path, Circle } from 'react-native-svg';
import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../../FirebaseConfig';
import { DEGREES } from '../../../lib/degrees';

/** League hub: one row per faculty degree; counts teams in real time from `Teams.leagueId`. */
const TrophyIcon = ({ color = '#E23F44', size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 21h8M12 17v4M8 3h8v8a4 4 0 01-8 0V3z" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <Path d="M8 5H5a2 2 0 000 4h3M16 5h3a2 2 0 010 4h-3" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <Path d="M9 21h6" stroke={color} strokeWidth="2" strokeLinecap="round"/>
  </Svg>
);

const ChevronIcon = ({ color = '#9CA3AF' }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path d="M9 18l6-6-6-6" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </Svg>
);

export default function TeamsIndex() {
  const [countsByLeague, setCountsByLeague] = useState(() =>
    Object.fromEntries(DEGREES.map((d) => [d.id, 0])),
  );

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'Teams'), (snapshot) => {
      const next = Object.fromEntries(DEGREES.map((d) => [d.id, 0]));
      snapshot.docs.forEach((docSnap) => {
        const lid = docSnap.data().leagueId;
        if (lid != null && next[lid] !== undefined) {
          next[lid] += 1;
        }
      });
      setCountsByLeague(next);
    });
    return () => unsub();
  }, []);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroInner}>
          <TrophyIcon color="white" size={32} />
          <Text style={styles.heroTitle}>Leagues</Text>
          <Text style={styles.heroSubtitle}>Select your faculty to view the league table</Text>
        </View>
        <View style={[styles.heroBubble, { width: 120, height: 120, top: -30, right: -20 }]} />
        <View style={[styles.heroBubble, { width: 80, height: 80, bottom: -20, left: 30 }]} />
      </View>

      {/* Season Badge */}
      <View style={styles.seasonRow}>
        <View style={styles.seasonBadge}>
          <Text style={styles.seasonText}>🏆 Season 2024 / 25</Text>
        </View>
        <Text style={styles.leagueCount}>{DEGREES.length} leagues</Text>
      </View>

      {/* League Cards */}
      <View style={styles.list}>
        {DEGREES.map((degree, index) => (
          <Pressable
            key={degree.id}
            onPress={() => router.push(`/Teams/league/${degree.id}`)}
            style={({ pressed }) => [
              styles.degreeCard,
              pressed && styles.degreeCardPressed,
            ]}
          >
            <View style={[styles.accentBar, { backgroundColor: degree.color }]} />

            <View style={[styles.emojiContainer, { backgroundColor: degree.light }]}>
              <Text style={styles.emoji}>{degree.emoji}</Text>
            </View>

            <View style={styles.cardBody}>
              <Text style={styles.degreeLabel}>{degree.name}</Text>
              <Text style={styles.degreeSubtext}>
                {countsByLeague[degree.id] ?? 0} teams · View table
              </Text>
            </View>

            <View style={styles.cardRight}>
              <View style={[styles.positionBadge, { backgroundColor: degree.light }]}>
                <Text style={[styles.positionText, { color: degree.color }]}>#{index + 1}</Text>
              </View>
              <ChevronIcon color={degree.color} />
            </View>
          </Pressable>
        ))}
      </View>

      <Text style={styles.footNote}>Tap a league to view standings & team details</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  content: {
    paddingBottom: 40,
  },
  heroBanner: {
    backgroundColor: '#E23F44',
    paddingTop: 60,
    paddingBottom: 36,
    paddingHorizontal: 24,
    overflow: 'hidden',
    position: 'relative',
  },
  heroInner: {
    alignItems: 'center',
    gap: 6,
    zIndex: 1,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: 'white',
    marginTop: 8,
    letterSpacing: 0.5,
  },
  heroSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  heroBubble: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  seasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  seasonBadge: {
    backgroundColor: '#FFF5F5',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  seasonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#E23F44',
  },
  leagueCount: {
    fontSize: 13,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  list: {
    paddingHorizontal: 16,
    gap: 10,
  },
  degreeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  degreeCardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  accentBar: {
    width: 4,
    alignSelf: 'stretch',
  },
  emojiContainer: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    margin: 14,
  },
  emoji: {
    fontSize: 24,
  },
  cardBody: {
    flex: 1,
    paddingVertical: 16,
  },
  degreeLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 3,
  },
  degreeSubtext: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  cardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 14,
  },
  positionBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  positionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footNote: {
    fontSize: 12,
    color: '#C4C4C4',
    textAlign: 'center',
    marginTop: 24,
    paddingHorizontal: 20,
  },
});