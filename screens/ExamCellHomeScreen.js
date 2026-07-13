// screens/ExamCellHomeScreen.js

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabaseClient';
import ExamCellResultsScreen from './ExamCellResultsScreen';

export default function ExamCellHomeScreen({ userId, fullName }) {
  const [showResults, setShowResults] = useState(false);

  if (showResults) {
    return <ExamCellResultsScreen userId={userId} onBack={() => setShowResults(false)} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      <TouchableOpacity style={styles.actionButton} onPress={() => setShowResults(true)}>
        <Text style={styles.actionButtonText}>Enter / Publish Results</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.signOutButton} onPress={() => supabase.auth.signOut()}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  greeting: { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 20 },
  actionButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  actionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  signOutButton: {
    marginTop: 'auto',
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  signOutText: { color: '#888', fontSize: 13 },
});
