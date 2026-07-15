// screens/AdminHomeScreen.js
//
// Admin hub: account creation, account management, department and
// session CRUD. All admin-only actions behind has_role('admin') RLS.

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabaseClient';

export default function AdminHomeScreen({ route, navigation }) {
  const { fullName } = route.params || {};

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AdminAccountCreation')}>
        <Text style={styles.actionEmoji}>👤</Text>
        <View>
          <Text style={styles.actionButtonText}>Create Account</Text>
          <Text style={styles.actionHint}>Onboard a new student, faculty, or staff</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AdminAccountList')}>
        <Text style={styles.actionEmoji}>📋</Text>
        <View>
          <Text style={styles.actionButtonText}>Manage Accounts</Text>
          <Text style={styles.actionHint}>Search, edit, deactivate, reset passwords</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AdminDepartment')}>
        <Text style={styles.actionEmoji}>🏛️</Text>
        <View>
          <Text style={styles.actionButtonText}>Departments</Text>
          <Text style={styles.actionHint}>Add, edit, or remove departments</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AdminSession')}>
        <Text style={styles.actionEmoji}>📅</Text>
        <View>
          <Text style={styles.actionButtonText}>Sessions</Text>
          <Text style={styles.actionHint}>Manage academic sessions and set current</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AdminAudit')}>
        <Text style={styles.actionEmoji}>🔍</Text>
        <View>
          <Text style={styles.actionButtonText}>Audit Trail</Text>
          <Text style={styles.actionHint}>Inspect system changes, actors, and reasons</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AdminAnnouncements')}>
        <Text style={styles.actionEmoji}>📢</Text>
        <View>
          <Text style={styles.actionButtonText}>Announcements</Text>
          <Text style={styles.actionHint}>Publish notifications to student or faculty portals</Text>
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
