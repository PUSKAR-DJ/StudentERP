// screens/AccountsAuditScreen.js
//
// Accounts role: Fee Audit Trail screen.
// Lists updates to the fees table, translating student IDs and editor IDs to names,
// and displaying modification reasons.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function AccountsAuditScreen({ route, navigation, onBack }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }

  useEffect(() => {
    loadAuditLogs();
  }, []);

  async function loadAuditLogs() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Fetch audit logs for fees table
      const logs = await safeQuery(
        supabase
          .from('audit_log')
          .select('id, user_id, action, record_id, old_value, new_value, reason, created_at')
          .eq('table_name', 'fees')
          .order('created_at', { ascending: false })
      );

      if (!logs || logs.length === 0) {
        setAuditLogs([]);
        setLoading(false);
        return;
      }

      // 2. Identify editor profiles (user_id) and student profiles (embedded in old_value/new_value jsonb)
      const userIds = [...new Set(logs.map((l) => l.user_id))];
      const studentIds = [
        ...new Set(
          logs.map((l) => l.old_value?.student_id || l.new_value?.student_id).filter(Boolean)
        ),
      ];

      const allProfileIds = [...new Set([...userIds, ...studentIds])];

      let namesMap = {};
      if (allProfileIds.length > 0) {
        const profiles = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', allProfileIds)
        );
        namesMap = Object.fromEntries(profiles.map((p) => [p.id, p.full_name]));
      }

      // 3. Match names and format values
      const formatted = logs.map((log) => {
        const studentId = log.old_value?.student_id || log.new_value?.student_id;
        const studentName = namesMap[studentId] || 'Unknown Student';
        const editorName = namesMap[log.user_id] || 'Unknown Editor';

        const oldDue = parseFloat(log.old_value?.amount_due) || 0;
        const newDue = parseFloat(log.new_value?.amount_due) || 0;

        const oldPaid = parseFloat(log.old_value?.amount_paid) || 0;
        const newPaid = parseFloat(log.new_value?.amount_paid) || 0;

        return {
          id: log.id,
          studentName,
          editorName,
          dueChange: `₹${oldDue.toFixed(2)} → ₹${newDue.toFixed(2)}`,
          paidChange: `₹${oldPaid.toFixed(2)} → ₹${newPaid.toFixed(2)}`,
          reason: log.reason || 'Regular update',
          timestamp: new Date(log.created_at).toLocaleString(),
        };
      });

      setAuditLogs(formatted);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={handleBack}>
        <Text style={styles.backLink}>{'< Back'}</Text>
      </TouchableOpacity>

      <Text style={styles.title}>Fee Audit Trail</Text>
      <Text style={styles.subtitle}>Changelog of billing and collections</Text>

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <FlatList
        data={auditLogs}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No fee modification records found.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.logCard}>
            <View style={styles.logHeader}>
              <Text style={styles.studentName}>👤 {item.studentName}</Text>
              <Text style={styles.timestamp}>{item.timestamp}</Text>
            </View>

            <View style={styles.detailRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailLabel}>Billed Amount</Text>
                <Text style={styles.detailValue}>{item.dueChange}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailLabel}>Paid Amount</Text>
                <Text style={[styles.detailValue, { color: '#4ade80' }]}>{item.paidChange}</Text>
              </View>
            </View>

            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Correction Reason:</Text>
              <Text style={styles.reasonText}>"{item.reason}"</Text>
            </View>

            <Text style={styles.editorText}>Modified by: {item.editorName}</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  subtitle: { color: '#888', fontSize: 13, marginBottom: 16 },
  logCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#2a2d35',
    paddingBottom: 8,
    marginBottom: 8,
  },
  studentName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  timestamp: { color: '#666', fontSize: 10 },
  detailRow: { flexDirection: 'row', marginBottom: 10, gap: 10 },
  detailLabel: { color: '#666', fontSize: 9 },
  detailValue: { color: '#ddd', fontSize: 12, fontWeight: '500', marginTop: 2 },
  reasonBox: {
    backgroundColor: '#0f1115',
    borderRadius: 6,
    padding: 8,
    marginBottom: 8,
  },
  reasonLabel: { color: '#888', fontSize: 9, fontWeight: '600' },
  reasonText: { color: '#f59e0b', fontSize: 12, marginTop: 2, fontStyle: 'italic' },
  editorText: { color: '#666', fontSize: 10, textAlign: 'right' },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 40 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
});
