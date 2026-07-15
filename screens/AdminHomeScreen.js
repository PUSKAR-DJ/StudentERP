// screens/AdminHomeScreen.js
//
// Admin hub: account creation, account management, department and
// session CRUD. All admin-only actions behind has_role('admin') RLS.

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, BackHandler } from 'react-native';
import { supabase } from '../lib/supabaseClient';
import GlassMenu from '../components/GlassMenu';

export default function AdminHomeScreen({ route, navigation }) {
  const { fullName } = route.params || {};
  const [menuVisible, setMenuVisible] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: 'Admin Dashboard',
      headerLeft: () => null,
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>{(fullName || 'A').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });

    // Android hardware back button handler: exits app on Home screen
    const backAction = () => {
      BackHandler.exitApp();
      return true;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    return () => backHandler.remove();
  }, [navigation, fullName]);

  return (
    <>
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
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={fullName}
        roleLabel="Admin Account"
      />
    </>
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
  avatarHeaderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
