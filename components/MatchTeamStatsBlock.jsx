import { StyleSheet, Text, View } from 'react-native';
import { buildMatchStatComparisonRows, matchHasTeamStatsContent } from '../lib/matchTeamStats';
import { isFeaturedStatus, isMatchFeatured } from '../lib/matchStatus';

/**
 * Match-level team stats table (home vs away). Renders nothing if the match has no stats to show.
 * @param {{ match: Record<string, unknown> | null | undefined; homeName: string; awayName: string; style?: import('react-native').ViewStyle }} props
 */
export default function MatchTeamStatsBlock({ match, homeName, awayName, style }) {
  if (!match) return null;
  const rawSt = match.status || 'upcoming';
  const finishedLike =
    rawSt === 'finished' || rawSt === 'featured' || isFeaturedStatus(rawSt);
  const onHome = isMatchFeatured(match);
  if (!finishedLike && !onHome && !matchHasTeamStatsContent(match)) return null;

  const teamStatRows = buildMatchStatComparisonRows(match);

  return (
    <View style={style}>
      <Text style={styles.sectionTitle}>Team stats</Text>
      <View style={styles.teamStatsCard}>
        <View style={styles.teamStatsBanner}>
          <Text style={styles.teamStatsBannerSide} numberOfLines={1}>
            {homeName}
          </Text>
          <Text style={styles.teamStatsBannerCenter}>Team stats</Text>
          <Text style={[styles.teamStatsBannerSide, styles.teamStatsBannerSideAway]} numberOfLines={1}>
            {awayName}
          </Text>
        </View>
        {teamStatRows.map((row) => (
          <View key={row.label} style={styles.teamStatsRow}>
            <View style={styles.teamStatsValCol}>
              {row.highlight === 'home' ? (
                <View style={styles.teamStatsPill}>
                  <Text style={styles.teamStatsPillText}>{row.home}</Text>
                </View>
              ) : (
                <Text style={styles.teamStatsPlain}>{row.home}</Text>
              )}
            </View>
            <Text style={styles.teamStatsLabel} numberOfLines={2}>
              {row.label}
            </Text>
            <View style={[styles.teamStatsValCol, styles.teamStatsValColAway]}>
              {row.highlight === 'away' ? (
                <View style={styles.teamStatsPill}>
                  <Text style={styles.teamStatsPillText}>{row.away}</Text>
                </View>
              ) : (
                <Text style={[styles.teamStatsPlain, styles.teamStatsPlainAway]}>{row.away}</Text>
              )}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#374151',
    paddingHorizontal: 16,
    marginBottom: 8,
    marginTop: 4,
  },
  teamStatsCard: {
    marginHorizontal: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    marginBottom: 16,
    paddingBottom: 4,
  },
  teamStatsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
    gap: 6,
  },
  teamStatsBannerSide: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    minWidth: 0,
  },
  teamStatsBannerSideAway: {
    textAlign: 'right',
  },
  teamStatsBannerCenter: {
    fontSize: 10,
    fontWeight: '800',
    color: '#9CA3AF',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  teamStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  teamStatsValCol: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 0,
  },
  teamStatsValColAway: {
    alignItems: 'flex-start',
  },
  teamStatsLabel: {
    flex: 1.15,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    paddingHorizontal: 4,
  },
  teamStatsPlain: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  teamStatsPlainAway: {
    textAlign: 'left',
  },
  teamStatsPill: {
    backgroundColor: '#15243d',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: '100%',
  },
  teamStatsPillText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fff',
  },
});
