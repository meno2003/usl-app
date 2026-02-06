import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Slot, useSegments } from 'expo-router';

export default function TeamsLayout() {
  const segments = useSegments();
  
  // Check if we're on the teamID detail page
  // segments will be something like ['(Dashboard)', 'Teams', 'teamIdValue']
  const isTeamDetailPage = segments.length > 2 && segments[1] === 'Teams' && segments[2] !== 'index';
  
  return (
    <View style={styles.container}>
      {/* Only show header if NOT on team detail page */}
      {!isTeamDetailPage && (
        <View style={styles.header}>
          <Text style={styles.title}>Teams</Text>
        </View>
      )}

      {/* This will render whatever page is active */}
      <Slot />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDF2F8',
  },
  header: {
    backgroundColor: 'white',
    paddingTop: 15,
    paddingBottom: 10,
    alignItems: 'left',
    borderBottomWidth: 1,
    borderBottomColor: '#FCE7F3',
  },
  title: {
    fontSize: 35,
    color: 'black',
    margin: 20,
  },
});