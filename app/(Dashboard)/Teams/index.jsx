import { StyleSheet, Text, View, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';

// Named degree leagues
const DEGREES = [
  { id: 1, name: 'Engineering' },
  { id: 2, name: 'Mathematics' },
  { id: 3, name: 'Computer Science' },
  { id: 4, name: 'Business' },
  { id: 5, name: 'Accounting' },
  { id: 6, name: 'Human Sciences' },
  { id: 7, name: 'Creatives' },
  { id: 8, name: 'Law' },
];

export default function TeamsIndex() {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Leagues</Text>
      <Text style={styles.subtitle}>Select a degree to view the league table</Text>
      <View style={styles.list}>
        {DEGREES.map((degree) => (
          <Pressable
            key={degree.id}
            onPress={() => router.push(`/Teams/league/${degree.id}`)}
            style={({ pressed }) => [
              styles.degreeCard,
              pressed && styles.degreeCardPressed,
            ]}
          >
            <Text style={styles.degreeLabel}>{degree.name}</Text>
            <Text style={styles.degreeSubtext}>View table • Team 1 – Team 8</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 20,
  },
  list: {
    marginTop: 4,
  },
  degreeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 12,
  },
  degreeCardPressed: {
    backgroundColor: '#F9FAFB',
  },
  degreeLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  degreeSubtext: {
    fontSize: 13,
    color: '#6B7280',
  },
});
