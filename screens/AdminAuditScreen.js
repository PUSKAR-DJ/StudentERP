// screens/AdminAuditScreen.js
//
// Admin-only Audit Trail Screen. Reads from the `audit_log` table
// joined with actor profile details. Shows chronological system modifications
// with action tags, change descriptions, reasons, and JSON diff views.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ScrollView,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

export default function AdminAuditScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [logs, setLogs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);

  useEffect(() => {
    loadAuditLogs();
  }, []);

  async function loadAuditLogs() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await safeQuery(
        supabase
          .from('audit_log')
          .select('id, action, table_name, record_id, old_value, new_value, reason, created_at, profiles(full_name, org_user_id)')
          .order('created_at', { ascending: false })
      );
      setLogs(rows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }

  // Hardware back
  useEffect(() => {
    const backAction = () => { navigation.goBack(); return true; };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>A</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const filteredLogs = logs.filter((log) => {
    const query = searchQuery.toLowerCase();
    const actor = log.profiles?.full_name?.toLowerCase() || '';
    const actorId = log.profiles?.org_user_id?.toLowerCase() || '';
    const table = log.table_name?.toLowerCase() || '';
    const action = log.action?.toLowerCase() || '';
    const reason = log.reason?.toLowerCase() || '';
    return (
      actor.includes(query) ||
      actorId.includes(query) ||
      table.includes(query) ||
      action.includes(query) ||
      reason.includes(query)
    );
  });

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <>
      <View style={styles.container}>

      <Text style={styles.title}>System Audit Trail</Text>
      <Text style={styles.subtitle}>{logs.length} changes logged</Text>

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <TextInput
        style={styles.searchInput}
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Filter logs by actor, table, action, or reason…"
        placeholderTextColor="#666"
        autoCapitalize="none"
      />

      <FlatList
        data={filteredLogs}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 30 }}
        ListEmptyComponent={<Text style={styles.emptyText}>No matching logs found.</Text>}
        renderItem={({ item }) => {
          const isExpanded = expandedLogId === item.id;
          const formattedDate = new Date(item.created_at).toLocaleString('en-IN');
          const actorName = item.profiles?.full_name || 'System Operator';
          const actorId = item.profiles?.org_user_id ? `(${item.profiles.org_user_id})` : '';

          return (
            <View style={styles.logCard}>
              <TouchableOpacity onPress={() => setExpandedLogId(isExpanded ? null : item.id)}>
                <View style={styles.cardHeader}>
                  <View style={styles.headerTitleRow}>
                    <View
                      style={[
                        styles.actionBadge,
                        item.action === 'delete' ? styles.badgeDelete : styles.badgeUpdate,
                      ]}
                    >
                      <Text style={styles.actionText}>{item.action.toUpperCase()}</Text>
                    </View>
                    <Text style={styles.tableName}>on {item.table_name}</Text>
                  </View>
                  <Text style={styles.toggleArrow}>{isExpanded ? '▲' : '▼'}</Text>
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Actor:</Text>
                  <Text style={styles.metaValue}>{actorName} {actorId}</Text>
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Record ID:</Text>
                  <Text style={styles.metaValue}>{item.record_id}</Text>
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Timestamp:</Text>
                  <Text style={styles.metaValue}>{formattedDate}</Text>
                </View>

                {item.reason ? (
                  <View style={styles.reasonBox}>
                    <Text style={styles.reasonLabel}>Audit Reason:</Text>
                    <Text style={styles.reasonValue}>{item.reason}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.detailBox}>
                  {item.old_value ? (
                    <View style={styles.jsonCol}>
                      <Text style={styles.jsonTitle}>Before Changes:</Text>
                      <ScrollView style={styles.jsonScroll} nestedScrollEnabled>
                        <Text style={styles.jsonText}>{JSON.stringify(item.old_value, null, 2)}</Text>
                      </ScrollView>
                    </View>
                  ) : null}

                  {item.new_value ? (
                    <View style={styles.jsonCol}>
                      <Text style={styles.jsonTitle}>After Changes:</Text>
                      <ScrollView style={styles.jsonScroll} nestedScrollEnabled>
                        <Text style={styles.jsonText}>{JSON.stringify(item.new_value, null, 2)}</Text>
                      </ScrollView>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          );
        }}
      />
    </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName="Admin"
        roleLabel="Admin Account"
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#fff' },
  subtitle: { color: '#888', fontSize: 12, marginTop: 4, marginBottom: 16 },
  searchInput: {
    backgroundColor: '#1c1f26',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 30, fontSize: 14 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  logCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  badgeUpdate: { backgroundColor: '#3b82f6' },
  badgeDelete: { backgroundColor: '#ef4444' },
  actionText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  tableName: { color: '#fff', fontSize: 13, fontWeight: '600' },
  toggleArrow: { color: '#888', fontSize: 12 },
  metaRow: { flexDirection: 'row', marginBottom: 4 },
  metaLabel: { color: '#888', fontSize: 12, width: 80 },
  metaValue: { color: '#fff', fontSize: 12, fontWeight: '500', flex: 1 },
  reasonBox: {
    backgroundColor: '#14161d',
    borderRadius: 6,
    padding: 8,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#3b82f6',
  },
  reasonLabel: { color: '#888', fontSize: 10, marginBottom: 2 },
  reasonValue: { color: '#fff', fontSize: 12, fontStyle: 'italic' },
  detailBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#2a2d35',
    gap: 10,
  },
  jsonCol: { flex: 1 },
  jsonTitle: { color: '#888', fontSize: 11, marginBottom: 4, fontWeight: '600' },
  jsonScroll: {
    maxHeight: 120,
    backgroundColor: '#0f1115',
    borderRadius: 6,
    padding: 8,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  jsonText: { color: '#a78bfa', fontSize: 10, fontFamily: 'monospace' },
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
