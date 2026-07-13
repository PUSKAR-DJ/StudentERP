// screens/AdminHomeScreen.js
//
// Admin hub: account creation, account management, department and
// session CRUD. All admin-only actions behind has_role('admin') RLS.

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabaseClient';
import AdminAccountCreationScreen from './AdminAccountCreationScreen';
import AdminAccountListScreen from './AdminAccountListScreen';
import AdminDepartmentScreen from './AdminDepartmentScreen';
import AdminSessionScreen from './AdminSessionScreen';

export default function AdminHomeScreen({ fullName }) {
  const [activeScreen, setActiveScreen] = useState(null);

  function goBack() {
    setActiveScreen(null);
  }

  if (activeScreen === 'createAccount') {
    return <AdminAccountCreationScreen onBack={goBack} />;
  }
  if (activeScreen === 'accountList') {
    return <AdminAccountListScreen onBack={goBack} />;
  }
  if (activeScreen === 'departments') {
    return <AdminDepartmentScreen onBack={goBack} />;
  }
  if (activeScreen === 'sessions') {
    return <AdminSessionScreen onBack={goBack} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('createAccount')}>
        <Text style={styles.actionEmoji}>👤</Text>
        <View>
          <Text style={styles.actionButtonText}>Create Account</Text>
          <Text style={styles.actionHint}>Onboard a new student, faculty, or staff</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('accountList')}>
        <Text style={styles.actionEmoji}>📋</Text>
        <View>
          <Text style={styles.actionButtonText}>Manage Accounts</Text>
          <Text style={styles.actionHint}>Search, edit, deactivate, reset passwords</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('departments')}>
        <Text style={styles.actionEmoji}>🏛️</Text>
        <View>
          <Text style={styles.actionButtonText}>Departments</Text>
          <Text style={styles.actionHint}>Add, edit, or remove departments</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('sessions')}>
        <Text style={styles.actionEmoji}>📅</Text>
        <View>
          <Text style={styles.actionButtonText}>Sessions</Text>
          <Text style={styles.actionHint}>Manage academic sessions and set current</Text>
        </View>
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
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  actionEmoji: { fontSize: 24 },
  actionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  actionHint: { color: '#888', fontSize: 12, marginTop: 2 },
  signOutButton: {
    marginTop: 'auto',
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  signOutText: { color: '#888', fontSize: 13 },
});
