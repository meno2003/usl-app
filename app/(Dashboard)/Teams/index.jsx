import { StyleSheet, Text, View, Pressable } from 'react-native';
import { router } from 'expo-router';

const DEGREES = [1, 2, 3, 4, 5, 6, 7, 8];

const getDegreeLabel = (n) => {
  const s = ['', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || 'th') + ' Degree';
};

export default function TeamsIndex() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Leagues</Text>
      <Text style={styles.subtitle}>Select a degree to view the league table</Text>
      <View style={styles.list}>
        {DEGREES.map((degree) => (
          <Pressable
            key={degree}
            onPress={() => router.push(`/Teams/league/${degree}`)}
            style={({ pressed }) => [
              styles.degreeCard,
              pressed && styles.degreeCardPressed,
            ]}
          >
            <Text style={styles.degreeLabel}>{getDegreeLabel(degree)}</Text>
            <Text style={styles.degreeSubtext}>View table • Team 1 – Team 8</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
    paddingHorizontal: 20,
    paddingTop: 16,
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
    gap: 12,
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
