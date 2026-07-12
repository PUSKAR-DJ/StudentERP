// screens/HomePlaceholder.js
//
// Temporary — replace with real role-based navigation once you build
// the six role-specific screen sets (Student/Faculty/Head/Admin/
// Exam Cell/Accounts).

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabaseClient';

export default function HomePlaceholder({ role, fullName }) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Logged in as: {fullName}</Text>
      <Text style={styles.role}>Role: {role}</Text>

      <TouchableOpacity
        style={styles.button}
        onPress={() => supabase.auth.signOut()}
      >
        <Text style={styles.buttonText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f1115',
    padding: 24,
  },
  text: { color: '#fff', fontSize: 18, marginBottom: 8 },
  role: { color: '#aaa', fontSize: 14, marginBottom: 32 },
  button: {
    backgroundColor: '#3b3f4a',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  buttonText: { color: '#fff', fontWeight: '600' },
});
