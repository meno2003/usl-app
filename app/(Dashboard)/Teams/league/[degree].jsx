import { StyleSheet, Text, View, ScrollView, Pressable } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';

// Named degree labels
const DEGREE_LABELS = {
  1: 'Engineering',
  2: 'Mathematics',
  3: 'Computer Science',
  4: 'Business',
  5: 'Accounting',
  6: 'Human Sciences',
  7: 'Creatives',
  8: 'Law',
};

const getDegreeLabel = (n) => DEGREE_LABELS[n] || `Degree ${n}`;

// Mock league table data per degree (replace with Firebase later)
function getTableForDegree(degree) {
  return Array.from({ length: 8 }, (_, i) => ({
    position: i + 1,
    name: `Team ${i + 1}`,
    played: 14,
    won: Math.max(0, 7 - i + (degree % 3)),
    drawn: 2,
    lost: Math.max(0, 5 + i - (degree % 3)),
    points: Math.max(0, (7 - i + (degree % 3)) * 3 + 2),
    goalDiff: (4 - i) * 2 + (degree % 2),
  }))
    .sort((a, b) => b.points - a.points)
    .map((row, idx) => ({ ...row, position: idx + 1 }));
}

export default function LeagueTableScreen() {
  const { degree } = useLocalSearchParams();
  const degreeNum = parseInt(degree, 10) || 1;
  const table = getTableForDegree(degreeNum);
  const degreeLabel = getDegreeLabel(degreeNum);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>{degreeLabel}</Text>
        <Text style={styles.subtitle}>League table</Text>
      </View>

      <View style={styles.tableCard}>
        <View style={styles.accentBar} />
        {/* Table header */}
        <View style={styles.tableHeader}>
          <Text style={[styles.th, styles.colPos]}>#</Text>
          <Text style={[styles.th, styles.colTeam]}>Team</Text>
          <Text style={[styles.th, styles.colPts]}>Pts</Text>
          <Text style={[styles.th, styles.colSmall]}>Pld</Text>
          <Text style={[styles.th, styles.colSmall]}>W</Text>
          <Text style={[styles.th, styles.colSmall]}>D</Text>
          <Text style={[styles.th, styles.colSmall]}>L</Text>
          <Text style={[styles.th, styles.colSmall]}>GD</Text>
        </View>

        {table.map((row) => (
          <Pressable
            key={row.position}
            onPress={() =>
              router.push(
                `/Teams/degree-${degreeNum}-team-${row.name.replace('Team ', '')}`,
              )
            }
            style={({ pressed }) => [
              styles.tableRow,
              pressed && styles.tableRowPressed,
            ]}
          >
            <Text style={[styles.cell, styles.colPos]}>{row.position}</Text>
            <Text style={[styles.cell, styles.colTeam]} numberOfLines={1}>
              {row.name}
            </Text>
            <Text style={[styles.cell, styles.colPts, styles.cellBold]}>
              {row.points}
            </Text>
            <Text style={[styles.cell, styles.colSmall]}>{row.played}</Text>
            <Text style={[styles.cell, styles.colSmall]}>{row.won}</Text>
            <Text style={[styles.cell, styles.colSmall]}>{row.drawn}</Text>
            <Text style={[styles.cell, styles.colSmall]}>{row.lost}</Text>
            <Text
              style={[
                styles.cell,
                styles.colSmall,
                row.goalDiff >= 0 ? styles.positive : styles.negative,
              ]}
            >
              {row.goalDiff >= 0 ? '+' : ''}
              {row.goalDiff}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.hint}>Tap a team for formation, matches & stats</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
    paddingTop: 40
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  backButtonText: {
    fontSize: 16,
    color: '#E23F44',
    fontWeight: '600',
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
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  accentBar: {
    height: 6,
    backgroundColor: '#E23F44',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  th: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  tableRowPressed: {
    backgroundColor: '#F9FAFB',
  },
  cell: {
    fontSize: 14,
    color: '#374151',
  },
  cellBold: {
    fontWeight: '700',
    color: '#1F2937',
  },
  colPos: { width: 28 },
  colTeam: { flex: 1, fontWeight: '600' },
  colPts: { width: 36, textAlign: 'center' },
  colSmall: { width: 32, textAlign: 'center' },
  positive: { color: '#059669' },
  negative: { color: '#DC2626' },
  hint: {
    fontSize: 13,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
});

