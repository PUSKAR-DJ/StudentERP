// screens/AccountsReportsScreen.js
//
// Accounts role: session-wise financial reports dashboard.
// Sums up fees collected vs outstanding by department.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function AccountsReportsScreen({ route, navigation, onBack }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }

  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [deptSummary, setDeptSummary] = useState([]);

  // Session totals
  const [totalDue, setTotalDue] = useState(0);
  const [totalPaid, setTotalPaid] = useState(0);

  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      loadFinancials();
    }
  }, [selectedSessionId]);

  async function loadSessions() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const sessRows = await safeQuery(
        supabase.from('sessions').select('id, year, term, is_current').order('year', { ascending: false })
      );
      setSessions(sessRows || []);
      const current = (sessRows || []).find((s) => s.is_current) || sessRows?.[0];
      if (current) {
        setSelectedSessionId(current.id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load sessions.');
      setLoading(false);
    }
  }

  async function loadFinancials() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [departments, studentSessions, feeRows] = await Promise.all([
        safeQuery(supabase.from('departments').select('id, name, code')),
        safeQuery(supabase.from('student_sessions').select('student_id, department_id').eq('session_id', selectedSessionId)),
        safeQuery(supabase.from('fees').select('student_id, amount_due, amount_paid').eq('session_id', selectedSessionId)),
      ]);

      // Map students to their department
      const studentDeptMap = {};
      (studentSessions || []).forEach((ss) => {
        studentDeptMap[ss.student_id] = ss.department_id;
      });

      // Aggregate financials per department
      const financialsByDept = {};
      departments.forEach((dept) => {
        financialsByDept[dept.id] = {
          code: dept.code,
          name: dept.name,
          due: 0,
          paid: 0,
        };
      });

      let overallDue = 0;
      let overallPaid = 0;

      (feeRows || []).forEach((f) => {
        const deptId = studentDeptMap[f.student_id];
        if (deptId && financialsByDept[deptId]) {
          const dueVal = parseFloat(f.amount_due) || 0;
          const paidVal = parseFloat(f.amount_paid) || 0;
          financialsByDept[deptId].due += dueVal;
          financialsByDept[deptId].paid += paidVal;

          overallDue += dueVal;
          overallPaid += paidVal;
        }
      });

      setTotalDue(overallDue.toFixed(2));
      setTotalPaid(overallPaid.toFixed(2));

      // Calculate ratios and formats
      const summaryList = Object.values(financialsByDept).map((dept) => {
        const outstanding = dept.due - dept.paid;
        const ratio = dept.due > 0 ? Math.round((dept.paid / dept.due) * 100) : 0;
        return {
          ...dept,
          due: dept.due.toFixed(2),
          paid: dept.paid.toFixed(2),
          outstanding: outstanding.toFixed(2),
          percentage: ratio,
        };
      });

      setDeptSummary(summaryList);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load financials.');
    } finally {
      setLoading(false);
    }
  }

  const outstandingOverall = (totalDue - totalPaid).toFixed(2);
  const collectionOverallPct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

  if (loading && sessions.length === 0) {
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

      <Text style={styles.title}>Financial Reports</Text>

      {/* Session Pill Selector */}
      <Text style={styles.label}>Academic Session</Text>
      <View style={{ height: 40, marginBottom: 14 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.sessionRow}>
            {sessions.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.sessionPill, selectedSessionId === s.id && styles.sessionPillActive]}
                onPress={() => setSelectedSessionId(s.id)}
              >
                <Text style={[styles.sessionPillText, selectedSessionId === s.id && styles.sessionPillTextActive]}>
                  {s.term} {s.year}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator size="medium" color="#3b82f6" style={{ marginTop: 20 }} />
      ) : errorMsg ? (
        <Text style={styles.error}>{errorMsg}</Text>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Overall Session Financial Dashboard */}
          <View style={styles.dashboardCard}>
            <View style={styles.dashHeader}>
              <Text style={styles.dashTitle}>Overall Collection</Text>
              <Text style={styles.dashPct}>{collectionOverallPct}%</Text>
            </View>

            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${collectionOverallPct}%` }]} />
            </View>

            <View style={styles.statsRow}>
              <View>
                <Text style={styles.statLabel}>Total Billed</Text>
                <Text style={styles.statValue}>₹{totalDue}</Text>
              </View>
              <View>
                <Text style={styles.statLabel}>Collected</Text>
                <Text style={[styles.statValue, { color: '#4ade80' }]}>₹{totalPaid}</Text>
              </View>
              <View>
                <Text style={styles.statLabel}>Outstanding</Text>
                <Text style={[styles.statValue, { color: '#ff6b6b' }]}>₹{outstandingOverall}</Text>
              </View>
            </View>
          </View>

          {/* Department breakdown list */}
          <Text style={styles.sectionHeader}>Breakdown by Department</Text>
          {deptSummary.map((dept, index) => (
            <View key={index} style={styles.deptCard}>
              <View style={styles.deptHeader}>
                <Text style={styles.deptCode}>{dept.code}</Text>
                <Text style={styles.deptPct}>{dept.percentage}%</Text>
              </View>
              <Text style={styles.deptName}>{dept.name}</Text>

              <View style={styles.miniProgressBarBg}>
                <View style={[styles.miniProgressBarFill, { width: `${dept.percentage}%` }]} />
              </View>

              <View style={styles.miniStats}>
                <View>
                  <Text style={styles.miniLabel}>Collected</Text>
                  <Text style={[styles.miniValue, { color: '#4ade80' }]}>₹{dept.paid}</Text>
                </View>
                <View>
                  <Text style={styles.miniLabel}>Billed</Text>
                  <Text style={styles.miniValue}>₹{dept.due}</Text>
                </View>
                <View>
                  <Text style={styles.miniLabel}>Unpaid</Text>
                  <Text style={[styles.miniValue, { color: '#ff6b6b' }]}>₹{dept.outstanding}</Text>
                </View>
              </View>
            </View>
          ))}
          <View style={{ height: 20 }} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 14 },
  label: { color: '#888', fontSize: 12, marginBottom: 6 },
  sessionRow: { flexDirection: 'row', gap: 6 },
  sessionPill: { backgroundColor: '#1c1f26', borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12, height: 32 },
  sessionPillActive: { backgroundColor: '#3b82f6' },
  sessionPillText: { color: '#aaa', fontSize: 12 },
  sessionPillTextActive: { color: '#fff', fontWeight: '600' },
  dashboardCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 16, marginBottom: 20 },
  dashHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  dashTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  dashPct: { color: '#3b82f6', fontSize: 18, fontWeight: '700' },
  progressBarBg: { backgroundColor: '#0f1115', height: 8, borderRadius: 4, marginBottom: 14, overflow: 'hidden' },
  progressBarFill: { backgroundColor: '#3b82f6', height: '100%' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: '#666', fontSize: 10 },
  statValue: { color: '#fff', fontSize: 14, fontWeight: '600', marginTop: 2 },
  sectionHeader: { color: '#fff', fontSize: 15, fontWeight: '600', marginBottom: 12 },
  deptCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 10 },
  deptHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  deptCode: { color: '#3b82f6', fontWeight: '700', fontSize: 14 },
  deptPct: { color: '#aaa', fontSize: 12, fontWeight: '600' },
  deptName: { color: '#ddd', fontSize: 12, marginTop: 2, marginBottom: 10 },
  miniProgressBarBg: { backgroundColor: '#0f1115', height: 4, borderRadius: 2, marginBottom: 10, overflow: 'hidden' },
  miniProgressBarFill: { backgroundColor: '#4ade80', height: '100%' },
  miniStats: { flexDirection: 'row', justifyContent: 'space-between' },
  miniLabel: { color: '#666', fontSize: 9 },
  miniValue: { color: '#ddd', fontSize: 11, fontWeight: '600', marginTop: 1 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
});
