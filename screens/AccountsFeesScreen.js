// screens/AccountsFeesScreen.js
//
// Same scope/session flow as ExamCellResultsScreen. Simpler than
// Results: fees has no is_published gate — every update to `fees`
// is unconditionally logged by log_fee_change(), so there's no
// separate "publish" action here, just Save.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

const STATUS_OPTIONS = ['due', 'partial', 'paid', 'overdue'];

export default function AccountsFeesScreen({ userId, onBack }) {
  const [step, setStep] = useState('scope'); // 'scope' | 'fees'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [deptId, setDeptId] = useState(null);
  const [sessionId, setSessionId] = useState(null);

  const [students, setStudents] = useState([]);
  const [entriesByStudent, setEntriesByStudent] = useState({}); // { studentId: { amount_due, amount_paid, status } }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadScopeOptions();
  }, []);

  async function loadScopeOptions() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const deptRows = await safeQuery(supabase.from('departments').select('id, name, code'));
      const sessRows = await safeQuery(
        supabase.from('sessions').select('id, year, term, is_current').order('year', { ascending: false })
      );
      setDepartments(deptRows || []);
      setSessions(sessRows || []);
      if (deptRows && deptRows.length === 1) setDeptId(deptRows[0].id);
      const current = (sessRows || []).find((s) => s.is_current);
      if (current) setSessionId(current.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadStudentsAndFees() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // student_sessions -> profiles is a two-hop relationship (no
      // direct FK), fetched and merged separately — same fix as
      // Faculty attendance and Exam Cell results.
      const studentSessionRows = await safeQuery(
        supabase
          .from('student_sessions')
          .select('student_id, roll_no')
          .eq('department_id', deptId)
          .eq('session_id', sessionId)
          .order('roll_no')
      );
      const studentIds = studentSessionRows.map((s) => s.student_id);
      let namesById = {};
      if (studentIds.length > 0) {
        const profileRows = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', studentIds)
        );
        namesById = Object.fromEntries(profileRows.map((p) => [p.id, p.full_name]));
      }

      const existingFees = await safeQuery(
        supabase
          .from('fees')
          .select('student_id, amount_due, amount_paid, status')
          .eq('session_id', sessionId)
          .in('student_id', studentIds.length ? studentIds : ['00000000-0000-0000-0000-000000000000'])
      );
      const existingByStudent = Object.fromEntries(existingFees.map((f) => [f.student_id, f]));

      const builtStudents = studentSessionRows.map((s) => ({
        student_id: s.student_id,
        roll_no: s.roll_no,
        full_name: namesById[s.student_id] || 'Unknown',
      }));

      setStudents(builtStudents);
      setEntriesByStudent(
        Object.fromEntries(
          builtStudents.map((s) => {
            const existing = existingByStudent[s.student_id];
            return [
              s.student_id,
              {
                amount_due: existing?.amount_due != null ? String(existing.amount_due) : '',
                amount_paid: existing?.amount_paid != null ? String(existing.amount_paid) : '0',
                status: existing?.status || 'due',
              },
            ];
          })
        )
      );
      setStep('fees');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  function updateEntry(studentId, field, value) {
    setEntriesByStudent((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], [field]: value },
    }));
  }

  function cycleStatus(studentId) {
    const current = entriesByStudent[studentId].status;
    const idx = STATUS_OPTIONS.indexOf(current);
    const next = STATUS_OPTIONS[(idx + 1) % STATUS_OPTIONS.length];
    updateEntry(studentId, 'status', next);
  }

  async function saveFees() {
    setSaving(true);
    setErrorMsg(null);
    try {
      const rows = students
        .filter((s) => entriesByStudent[s.student_id].amount_due !== '')
        .map((s) => ({
          student_id: s.student_id,
          session_id: sessionId,
          amount_due: parseFloat(entriesByStudent[s.student_id].amount_due),
          amount_paid: parseFloat(entriesByStudent[s.student_id].amount_paid || '0'),
          status: entriesByStudent[s.student_id].status,
          updated_by: userId,
        }));

      if (rows.length === 0) {
        Alert.alert('Nothing to save', 'Enter at least one amount due first.');
        setSaving(false);
        return;
      }

      // Every update here — new or correction — is logged
      // unconditionally by log_fee_change(), no publish gate needed.
      await safeQuery(
        supabase.from('fees').upsert(rows, { onConflict: 'student_id,session_id' })
      );

      Alert.alert('Saved', `${rows.length} fee record(s) saved/updated.`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (step === 'fees') {
    return (
      <View style={styles.container}>
        <TouchableOpacity onPress={() => setStep('scope')}>
          <Text style={styles.backLink}>{'< Back'}</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Fees</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        <FlatList
          data={students}
          keyExtractor={(item) => item.student_id}
          ListEmptyComponent={<Text style={styles.emptyText}>No students in this scope.</Text>}
          renderItem={({ item }) => {
            const entry = entriesByStudent[item.student_id];
            return (
              <View style={styles.studentCard}>
                <Text style={styles.studentName}>{item.full_name}</Text>
                <Text style={styles.studentRoll}>{item.roll_no}</Text>

                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Due</Text>
                    <TextInput
                      style={styles.amountInput}
                      keyboardType="numeric"
                      value={entry.amount_due}
                      onChangeText={(v) => updateEntry(item.student_id, 'amount_due', v)}
                      placeholder="0"
                      placeholderTextColor="#666"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Paid</Text>
                    <TextInput
                      style={styles.amountInput}
                      keyboardType="numeric"
                      value={entry.amount_paid}
                      onChangeText={(v) => updateEntry(item.student_id, 'amount_paid', v)}
                      placeholder="0"
                      placeholderTextColor="#666"
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.statusPill, styles[`status_${entry.status}`]]}
                    onPress={() => cycleStatus(item.student_id)}
                  >
                    <Text style={styles.statusText}>{entry.status}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />

        <TouchableOpacity
          style={[styles.saveButton, saving && styles.buttonDisabled]}
          onPress={saveFees}
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Fees</Text>}
        </TouchableOpacity>
      </View>
    );
  }

  // step === 'scope'
  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={onBack}>
        <Text style={styles.backLink}>{'< Back'}</Text>
      </TouchableOpacity>
      <Text style={styles.title}>Fees Entry</Text>
      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <Text style={styles.label}>Department</Text>
      <View style={styles.pillRow}>
        {departments.map((d) => (
          <TouchableOpacity
            key={d.id}
            style={[styles.pill, deptId === d.id && styles.pillActive]}
            onPress={() => setDeptId(d.id)}
          >
            <Text style={[styles.pillText, deptId === d.id && styles.pillTextActive]}>{d.code}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Session</Text>
      <View style={styles.pillRow}>
        {sessions.map((s) => (
          <TouchableOpacity
            key={s.id}
            style={[styles.pill, sessionId === s.id && styles.pillActive]}
            onPress={() => setSessionId(s.id)}
          >
            <Text style={[styles.pillText, sessionId === s.id && styles.pillTextActive]}>
              {s.term} {s.year}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.saveButton, (!deptId || !sessionId) && styles.buttonDisabled]}
        onPress={loadStudentsAndFees}
        disabled={!deptId || !sessionId}
      >
        <Text style={styles.buttonText}>Continue</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 12 },
  label: { color: '#888', fontSize: 12, marginTop: 12, marginBottom: 6 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap' },
  pill: {
    backgroundColor: '#1c1f26',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
  },
  pillActive: { backgroundColor: '#3b82f6' },
  pillText: { color: '#aaa', fontSize: 13 },
  pillTextActive: { color: '#fff', fontWeight: '600' },
  studentCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 12, marginBottom: 10 },
  studentName: { color: '#fff', fontSize: 15, fontWeight: '600' },
  studentRoll: { color: '#888', fontSize: 11, marginTop: 2, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  fieldLabel: { color: '#666', fontSize: 11, marginBottom: 4 },
  amountInput: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlign: 'center',
  },
  statusPill: { borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  status_due: { backgroundColor: '#4a3f1f' },
  status_partial: { backgroundColor: '#3f3a1f' },
  status_paid: { backgroundColor: '#1d3d2b' },
  status_overdue: { backgroundColor: '#4a1f1f' },
  statusText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  saveButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
