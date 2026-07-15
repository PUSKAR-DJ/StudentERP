// screens/StudentAlertsScreen.js
//
// Student notification center. Displays published announcements targeting
// "all" or "student" roles, complete with pull-to-refresh.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function StudentAlertsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [announcements, setAnnouncements] = useState([]);

  useEffect(() => {
    loadAlerts();
  }, []);

  async function loadAlerts() {
    setErrorMsg(null);
    try {
      const data = await safeQuery(
        supabase
          .from('announcements')
          .select('id, title, content, created_at')
          .order('created_at', { ascending: false }),
        'student_announcements_cache' // offline caching!
      );
      setAnnouncements(data || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to retrieve notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function handleRefresh() {
    setRefreshing(true);
    loadAlerts();
  }

  if (loading && !refreshing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Notifications Center</Text>
      {errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

      <FlatList
        data={announcements}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 30 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#3b82f6" />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>🔔</Text>
            <Text style={styles.emptyText}>You are all caught up!</Text>
            <Text style={styles.emptySub}>Announcements will appear here when published.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const dateStr = new Date(item.created_at).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });

          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardDate}>{dateStr}</Text>
              </View>
              <Text style={styles.cardContent}>{item.content}</Text>
            </View>
          );
        }}
      />

      {/* Bottom Navigation Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentHome')}>
          <Text style={styles.tabIcon}>🏠</Text>
          <Text style={styles.tabLabel}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentProfile')}>
          <Text style={styles.tabIcon}>👤</Text>
          <Text style={styles.tabLabel}>Profile</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentResults')}>
          <Text style={styles.tabIcon}>📊</Text>
          <Text style={styles.tabLabel}>Academics</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabItem, styles.tabItemActive]}>
          <Text style={styles.tabIcon}>🔔</Text>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Alerts</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20, paddingBottom: 70 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  header: { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 16 },
  error: { color: '#ff6b6b', marginBottom: 12 },
  emptyContainer: { flex: 1, alignItems: 'center', marginTop: 80 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  emptySub: { color: '#666', fontSize: 12, textAlign: 'center' },
  card: {
    backgroundColor: '#1c1f26',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, gap: 8 },
  cardTitle: { color: '#fff', fontSize: 15, fontWeight: '700', flex: 1 },
  cardDate: { color: '#888', fontSize: 11 },
  cardContent: { color: '#ccc', fontSize: 13, lineHeight: 18 },
  tabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: '#1c1f26',
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#2a2d35',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabItem: { alignItems: 'center', justifyContent: 'center' },
  tabItemActive: { opacity: 1 },
  tabIcon: { fontSize: 20 },
  tabLabel: { fontSize: 11, color: '#888', marginTop: 2 },
  tabLabelActive: { color: '#3b82f6', fontWeight: '600' },
});
