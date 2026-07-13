// screens/AdminHomeScreen.js

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabaseClient';
import AdminAccountCreationScreen from './AdminAccountCreationScreen';

export default function AdminHomeScreen({ fullName }) {
  const [showCreateAccount, setShowCreateAccount] = useState(false);

  if (showCreateAccount) {
    return <AdminAccountCreationScreen onBack={() => setShowCreateAccount(false)} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      <TouchableOpacity style={styles.actionButton} onPress={() => setShowCreateAccount(true)}>
        <Text style={styles.actionButtonText}>Create Account</Text>
      </TouchableOpacity>

      <View style={styles.comingSoonCard}>
        <Text style={styles.comingSoonText}>
          Department/session management and account editing coming soon.
        </Text>
      </View>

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
  comingSoonCard: {
    marginTop: 16,
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
  },
  comingSoonText: { color: '#777', fontSize: 13, textAlign: 'center' },
  signOutButton: {
    marginTop: 'auto',
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  signOutText: { color: '#888', fontSize: 13 },
});
