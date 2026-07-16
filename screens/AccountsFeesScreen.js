// screens/AccountsFeesScreen.js
//
// Same scope/session flow as ExamCellResultsScreen.
// Workarounds:
// - Standardized ActivityIndicator replacement with SafeIndicator.
// - Filter students list by name/roll search query.
// - Modal prompt asking for a reason when editing fee amounts.
// - Action button to view/generate a payment receipt.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

const STATUS_OPTIONS = ['due', 'partial', 'paid', 'overdue'];

export default function AccountsFeesScreen({ route, navigation, userId: propUserId, onViewReceipt: propOnViewReceipt }) {
  const userId = propUserId || route?.params?.userId;

  function handleViewReceipt(feeId) {
    if (typeof propOnViewReceipt === 'function') {
      propOnViewReceipt(feeId);
    } else if (navigation) {
      navigation.navigate('AccountsReceipt', { feeId });
    }
  }

  const [step, setStep] = useState('scope'); // 'scope' | 'fees'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [deptId, setDeptId] = useState(null);
  const [sessionId, setSessionId] = useState(null);

  const [students, setStudents] = useState([]);
  const [entriesByStudent, setEntriesByStudent] = useState({}); // { studentId: { id, amount_due, amount_paid, status } }
  const [originalEntries, setOriginalEntries] = useState({}); // deep copy to check if reason is required
  const [saving, setSaving] = useState(false);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Audit Modal state
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [pendingSavePayload, setPendingSavePayload] = useState(null);

  // Payment Modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [activePaymentStudent, setActivePaymentStudent] = useState(null);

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

      // Fetch student total_fees and fees_per_sem configuration from database
      let studentDistsMap = {};
      if (studentIds.length > 0) {
        const studentDists = await safeQuery(
          supabase.from('students').select('id, courses(total_fees, fees_per_sem)').in('id', studentIds)
        );
        studentDistsMap = Object.fromEntries((studentDists || []).map((sd) => [sd.id, sd]));
      }

      // Fetch historical sum of fees paid by student across all semesters
      const allFeeHistory = await safeQuery(
        supabase
          .from('fees')
          .select('student_id, amount_paid')
          .in('student_id', studentIds.length ? studentIds : ['00000000-0000-0000-0000-000000000000'])
      );
      const paidToDateByStudent = {};
      (allFeeHistory || []).forEach((fh) => {
        paidToDateByStudent[fh.student_id] = (paidToDateByStudent[fh.student_id] || 0) + (parseFloat(fh.amount_paid) || 0);
      });

      const existingFees = await safeQuery(
        supabase
          .from('fees')
          .select('id, student_id, amount_due, amount_paid, status')
          .eq('session_id', sessionId)
          .in('student_id', studentIds.length ? studentIds : ['00000000-0000-0000-0000-000000000000'])
      );
      const existingByStudent = Object.fromEntries(existingFees.map((f) => [f.student_id, f]));

      const builtStudents = studentSessionRows.map((s) => {
        const dist = studentDistsMap[s.student_id];
        return {
          student_id: s.student_id,
          roll_no: s.roll_no,
          full_name: namesById[s.student_id] || 'Unknown',
          total_fees: dist?.courses?.total_fees || 0,
          fees_per_sem: dist?.courses?.fees_per_sem || 0,
          total_paid_to_date: paidToDateByStudent[s.student_id] || 0,
        };
      });

      const initialEntries = {};
      builtStudents.forEach((s) => {
        const existing = existingByStudent[s.student_id];
        initialEntries[s.student_id] = {
          id: existing?.id || null,
          amount_due: existing?.amount_due != null ? String(existing.amount_due) : String(s.fees_per_sem || ''),
          amount_paid: existing?.amount_paid != null ? String(existing.amount_paid) : '0',
          status: existing?.status || 'due',
        };
      });

      setStudents(builtStudents);
      setEntriesByStudent(initialEntries);
      setOriginalEntries(JSON.parse(JSON.stringify(initialEntries))); // deep copy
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

  function handleDueChange(studentId, val) {
    const numericDue = parseFloat(val) || 0;
    const currentPaid = parseFloat(entriesByStudent[studentId].amount_paid) || 0;

    let autoStatus = 'due';
    if (currentPaid >= numericDue && numericDue > 0) {
      autoStatus = 'paid';
    } else if (currentPaid > 0 && currentPaid < numericDue) {
      autoStatus = 'partial';
    }

    setEntriesByStudent((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        amount_due: val,
        status: autoStatus,
      },
    }));
  }

  function handlePaidChange(studentId, val) {
    const numericPaid = parseFloat(val) || 0;
    const currentDue = parseFloat(entriesByStudent[studentId].amount_due) || 0;

    let autoStatus = 'due';
    if (numericPaid >= currentDue && currentDue > 0) {
      autoStatus = 'paid';
    } else if (numericPaid > 0 && numericPaid < currentDue) {
      autoStatus = 'partial';
    }

    setEntriesByStudent((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        amount_paid: val,
        status: autoStatus,
      },
    }));
  }

  async function checkAndSaveFees() {
    setErrorMsg(null);

    // Identify modifications
    const changedPayload = [];
    let requiresAuditReason = false;

    students.forEach((s) => {
      const entry = entriesByStudent[s.student_id];
      const original = originalEntries[s.student_id];

      if (
        entry.amount_due !== original.amount_due ||
        entry.amount_paid !== original.amount_paid ||
        entry.status !== original.status
      ) {
        changedPayload.push({
          student_id: s.student_id,
          db_id: original.id, // if null, it's a new row insert
          amount_due: entry.amount_due,
          amount_paid: entry.amount_paid,
          status: entry.status,
        });

        // Trigger audit prompt if updating an already existing fee record
        if (original.id) {
          requiresAuditReason = true;
        }
      }
    });

    if (changedPayload.length === 0) {
      Alert.alert('No Changes', 'No modifications made to save.');
      return;
    }

    if (requiresAuditReason) {
      setPendingSavePayload(changedPayload);
      setCorrectionReason('');
      setShowReasonModal(true);
    } else {
      await executeSave(changedPayload, null);
    }
  }

  async function executeSave(payload, reasonText) {
    setSaving(true);
    setShowReasonModal(false);
    try {
      const newRowsToInsert = [];
      const correctionsToRun = [];

      payload.forEach((item) => {
        if (item.db_id) {
          correctionsToRun.push(item);
        } else {
          newRowsToInsert.push({
            student_id: item.student_id,
            session_id: sessionId,
            amount_due: parseFloat(item.amount_due || '0'),
            amount_paid: parseFloat(item.amount_paid || '0'),
            status: item.status,
            updated_by: userId,
          });
        }
      });

      // 1. Regular insert for new records
      if (newRowsToInsert.length > 0) {
        await safeQuery(
          supabase.from('fees').insert(newRowsToInsert)
        );
      }

      // 2. RPC-based updates to trigger correct audit logging reasons
      for (const item of correctionsToRun) {
        const { error } = await supabase.rpc('update_fee_with_reason', {
          _id: item.db_id,
          _amount_due: parseFloat(item.amount_due || '0'),
          _amount_paid: parseFloat(item.amount_paid || '0'),
          _status: item.status,
          _reason: reasonText || 'Regular update',
        });
        if (error) throw error;
      }

      Alert.alert('Success', 'Fees saved/updated successfully.');
      loadStudentsAndFees(); // reload to update IDs and flags
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save fees.');
    } finally {
      setSaving(false);
    }
  }

  // === Payment flow: open payment modal for a given student ===
  function openPaymentModal(student) {
    setActivePaymentStudent(student);
    setPaymentAmount('');
    setPaymentMode('Cash');
    setPaymentNotes('');
    setShowPaymentModal(true);
  }

  async function handleSubmitPayment() {
    if (!activePaymentStudent) return;
    const amt = parseFloat(paymentAmount);
    if (!amt || amt <= 0) {
      Alert.alert('Validation', 'Enter a valid payment amount.');
      return;
    }

    setSaving(true);
    setShowPaymentModal(false);
    try {
      const studentId = activePaymentStudent.student_id;
      // Ensure fee record exists for this student+session
      let feeId = entriesByStudent[studentId]?.id;
      if (!feeId) {
        // create a new fee row with amount_paid = 0
        const insertResp = await safeQuery(
          supabase.from('fees').insert({
            student_id: studentId,
            session_id: sessionId,
            amount_due: parseFloat(entriesByStudent[studentId]?.amount_due || '0'),
            amount_paid: 0,
            status: 'due',
            updated_by: userId,
          }).select('id').single()
        );
        feeId = insertResp?.id;
      }

      // Call RPC to record payment and update fees atomically
      const { data, error } = await supabase.rpc('record_fee_payment', {
        _fee_id: feeId,
        _amount: amt,
        _payment_mode: paymentMode,
        _notes: paymentNotes || null,
      });

      if (error) throw error;

      const receiptId = data; // rpc returns receipt id
      // Reload students and fees to refresh state
      await loadStudentsAndFees();

      // Navigate to receipt viewer
      if (navigation) {
        navigation.navigate('AccountsReceipt', { receiptId });
      }
    } catch (err) {
      Alert.alert('Payment failed', err.message || 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  }

  // Filter students list based on Search Query
  const filteredStudents = searchQuery.trim()
    ? students.filter(
        (s) =>
          s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.roll_no.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : students;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (step === 'fees') {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <TouchableOpacity style={styles.changeScopeButton} onPress={() => setStep('scope')}>
            <Text style={styles.changeScopeText}>Change department or session</Text>
          </TouchableOpacity>

          <Text style={styles.title}>Manage Fees</Text>

          {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

          {/* Search Input Bar */}
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search student by name or roll number…"
            placeholderTextColor="#666"
            autoCapitalize="none"
          />

          <FlatList
            data={filteredStudents}
            keyExtractor={(item) => item.student_id}
            ListEmptyComponent={<Text style={styles.emptyText}>No students matched search criteria.</Text>}
            renderItem={({ item }) => {
              const entry = entriesByStudent[item.student_id] || { amount_due: '', amount_paid: '0', status: 'due' };
              return (
                <View style={styles.studentCard}>
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentName}>{item.full_name}</Text>
                      <Text style={styles.studentRoll}>{item.roll_no}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TouchableOpacity style={styles.payButton} onPress={() => openPaymentModal(item)}>
                        <Text style={styles.payButtonText}>Record Payment</Text>
                      </TouchableOpacity>
                      {entry.id && (
                        <TouchableOpacity
                          style={styles.receiptButton}
                          onPress={() => handleViewReceipt(entry.id)}
                        >
                          <Text style={styles.receiptButtonText}>🧾 Receipt</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {/* Admission Fees Configurations */}
                  <View style={styles.feeDetailsBox}>
                    <Text style={styles.admissionFeesText}>
                      Course Fee: ₹{parseFloat(item.total_fees).toLocaleString('en-IN')}  |  Sem Fee: ₹{parseFloat(item.fees_per_sem).toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.paidToDateText}>
                      Total Paid to date: ₹{parseFloat(item.total_paid_to_date).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Due Amount (₹)</Text>
                      <TextInput
                        style={styles.amountInput}
                        keyboardType="numeric"
                        value={entry.amount_due}
                        onChangeText={(v) => handleDueChange(item.student_id, v)}
                        placeholder="0"
                        placeholderTextColor="#666"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Paid Amount (₹)</Text>
                      <TextInput
                        style={styles.amountInput}
                        keyboardType="numeric"
                        value={entry.amount_paid}
                        onChangeText={(v) => handlePaidChange(item.student_id, v)}
                        placeholder="0"
                        placeholderTextColor="#666"
                      />
                    </View>
                  </View>

                  {/* Horizontal Pill Selector for Payment Status */}
                  <View style={styles.statusRow}>
                    <Text style={styles.statusLabel}>Status:</Text>
                    {STATUS_OPTIONS.map((opt) => {
                      const isActive = entry.status === opt;
                      return (
                        <TouchableOpacity
                          key={opt}
                          style={[
                            styles.statusPill,
                            isActive ? styles[`status_${opt}`] : styles.statusPillInactive,
                          ]}
                          onPress={() => updateEntry(item.student_id, 'status', opt)}
                        >
                          <Text style={[styles.statusText, !isActive && styles.statusTextInactive]}>
                            {opt.toUpperCase()}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            }}
          />

          <TouchableOpacity
            style={[styles.saveButton, saving && styles.buttonDisabled]}
            onPress={checkAndSaveFees}
            disabled={saving}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Changes</Text>}
          </TouchableOpacity>

          {/* Audit Reason Modal Dialog */}
          <Modal visible={showReasonModal} transparent animationType="slide">
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Reason for Fee Update Required</Text>
                <Text style={styles.modalDesc}>
                  You are editing an existing financial record. A mandatory audit log reason is required.
                </Text>
                <TextInput
                  style={styles.reasonInput}
                  multiline
                  numberOfLines={3}
                  value={correctionReason}
                  onChangeText={setCorrectionReason}
                  placeholder="e.g. Cleared pending dues, correction of wrong entry"
                  placeholderTextColor="#666"
                />
                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancel}
                    onPress={() => setShowReasonModal(false)}
                  >
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalSave, !correctionReason.trim() && styles.buttonDisabled]}
                    disabled={!correctionReason.trim()}
                    onPress={() => executeSave(pendingSavePayload, correctionReason.trim())}
                  >
                    <Text style={styles.modalSaveText}>Submit</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* Payment Modal */}
          <Modal visible={showPaymentModal} transparent animationType="slide">
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Record Payment</Text>
                <Text style={styles.modalDesc}>Student: {activePaymentStudent?.full_name || ''} ({activePaymentStudent?.roll_no || ''})</Text>
                <Text style={styles.label}>Amount (₹)</Text>
                <TextInput
                  style={styles.reasonInput}
                  keyboardType="numeric"
                  value={paymentAmount}
                  onChangeText={setPaymentAmount}
                  placeholder="e.g. 15000"
                  placeholderTextColor="#666"
                />
                <Text style={styles.label}>Payment Mode</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  {['Cash', 'Card', 'NEFT', 'UPI'].map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.pill, paymentMode === m && styles.pillActive]}
                      onPress={() => setPaymentMode(m)}
                    >
                      <Text style={[styles.pillText, paymentMode === m && styles.pillTextActive]}>{m}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.label, { marginTop: 12 }]}>Notes (optional)</Text>
                <TextInput
                  style={[styles.reasonInput, { height: 50 }]}
                  value={paymentNotes}
                  onChangeText={setPaymentNotes}
                  placeholder="e.g. Paid partial fee at counter"
                  placeholderTextColor="#666"
                />

                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setShowPaymentModal(false)}>
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalSave, !paymentAmount && styles.buttonDisabled]}
                    disabled={!paymentAmount}
                    onPress={handleSubmitPayment}
                  >
                    <Text style={styles.modalSaveText}>Record Payment</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

        </View>
      </KeyboardAvoidingView>
    );
  }

  // step === 'scope'
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Fee Entry</Text>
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
  changeScopeButton: { alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 12 },
  changeScopeText: { color: '#3b82f6', fontSize: 14, fontWeight: '600' },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 14 },
  searchInput: {
    backgroundColor: '#1c1f26',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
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
  studentCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#2a2d35',
    paddingBottom: 8,
    marginBottom: 10,
  },
  feeDetailsBox: {
    backgroundColor: '#0f1115',
    borderRadius: 6,
    padding: 8,
    marginBottom: 12,
  },
  admissionFeesText: {
    color: '#3b82f6',
    fontSize: 11,
    fontWeight: '600',
  },
  paidToDateText: {
    color: '#aaa',
    fontSize: 11,
    marginTop: 4,
  },
  studentName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  studentRoll: { color: '#888', fontSize: 11, marginTop: 2 },
  receiptButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  receiptButtonText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  fieldLabel: { color: '#888', fontSize: 10, marginBottom: 4 },
  amountInput: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 6,
    flexWrap: 'wrap',
  },
  statusLabel: { color: '#888', fontSize: 11, marginRight: 4 },
  statusPill: {
    borderRadius: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  statusPillInactive: {
    backgroundColor: '#0f1115',
    borderWidth: 1,
    borderColor: '#333',
  },
  status_paid: { backgroundColor: '#1d3d2b', borderWidth: 1, borderColor: '#4ade80' },
  status_partial: { backgroundColor: '#3f3a1f', borderWidth: 1, borderColor: '#f59e0b' },
  status_due: { backgroundColor: '#2a2d35', borderWidth: 1, borderColor: '#888' },
  status_overdue: { backgroundColor: '#4a1f1f', borderWidth: 1, borderColor: '#ef4444' },
  statusText: { color: '#fff', fontWeight: '700', fontSize: 9 },
  statusTextInactive: { color: '#888', fontWeight: '500' },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  saveButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 20,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  payButton: { backgroundColor: '#10b981', borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12, marginRight: 8 },
  payButtonText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  editButton: { backgroundColor: '#374151', borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  editButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  // Modal overlay
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: '#1c1f26', borderRadius: 12, padding: 20 },
  modalTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  modalDesc: { color: '#aaa', fontSize: 12, marginBottom: 12, lineHeight: 18 },
  reasonInput: { backgroundColor: '#0f1115', color: '#fff', borderRadius: 8, padding: 10, fontSize: 14, textAlignVertical: 'top', height: 70, marginBottom: 16 },
  modalActions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end' },
  modalCancel: { backgroundColor: '#2a2d35', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  modalCancelText: { color: '#aaa', fontWeight: '600' },
  modalSave: { backgroundColor: '#3b82f6', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  modalSaveText: { color: '#fff', fontWeight: '600' },
});
