import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Slot } from 'expo-router';

/** Wraps league index, per-degree tables, and `[teamID]` detail with shared background. */
export default function TeamsLayout() {
  return (
    <View style={styles.container}>
      <Slot />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDF2F8',
  },
});
