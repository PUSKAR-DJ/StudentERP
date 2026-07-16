// screens/ExamCellResultsScreen.js
//
// Flow: pick department + session -> pick subject -> enter marks per
// student -> Save (draft, is_published untouched) -> Publish (bulk,
// explicit). Editing an already-published result afterward is what
// actually exercises log_result_correction() via update_result_with_reason() RPC.
//
// Workaround: replaced default ActivityIndicator with SafeIndicator.
// Added a paste-based CSV importer.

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
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function ExamCellResultsScreen({ route, userId: propUserId }) {
  const userId = propUserId || route?.params?.userId;

  const [step, setStep] = useState('scope'); // 'scope' | 'subject' | 'marks'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [deptId, setDeptId] = useState(null);
  const [sessionId, setSessionId] = useState(null);

  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);

  const [students, setStudents] = useState([]);
  const [entriesByStudent, setEntriesByStudent] = useState({}); // { studentId: { id, marks, grade, is_published } }
  const [originalEntries, setOriginalEntries] = useState({}); // tracker to detect corrections to published rows
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');

  // CSV Importer State
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Correction Modal State
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [pendingSavePayload, setPendingSavePayload] = useState(null);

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

  async function loadSubjects() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await safeQuery(
        supabase
          .from('syllabus')
          .select('subject_code, subject_name')
          .eq('department_id', deptId)
          .eq('session_id', sessionId)
          .order('subject_code')
      );
      setSubjects(rows || []);
      setStep('subject');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function openSubject(subject) {
    setSelectedSubject(subject);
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

      const existingResults = await safeQuery(
        supabase
          .from('results')
          .select('id, student_id, marks, grade, is_published')
          .eq('session_id', sessionId)
          .eq('subject_code', subject.subject_code)
          .in('student_id', studentIds.length ? studentIds : ['00000000-0000-0000-0000-000000000000'])
      );
      const existingByStudent = Object.fromEntries(existingResults.map((r) => [r.student_id, r]));

      const builtStudents = studentSessionRows.map((s) => ({
        student_id: s.student_id,
        roll_no: s.roll_no,
        full_name: namesById[s.student_id] || 'Unknown',
      }));

      const initialEntries = {};
      builtStudents.forEach((s) => {
        const existing = existingByStudent[s.student_id];
        initialEntries[s.student_id] = {
          id: existing?.id || null,
          marks: existing?.marks != null ? String(existing.marks) : '',
          grade: existing?.grade || '',
          is_published: existing?.is_published || false,
        };
      });

      setStudents(builtStudents);
      setEntriesByStudent(initialEntries);
      setOriginalEntries(JSON.parse(JSON.stringify(initialEntries))); // deep copy to track edits
      setStep('marks');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  function updateEntry(studentId, field, value) {
    const normalizedValue = field === 'grade' ? value.toUpperCase() : value;
    setEntriesByStudent((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], [field]: normalizedValue },
    }));
  }

  // Parse pastable CSV input
  function handleCsvImport() {
    if (!csvText.trim()) {
      Alert.alert('Empty Input', 'Paste some CSV values first.');
      return;
    }

    const lines = csvText.split('\n');
    let matchedCount = 0;
    const updatedEntries = { ...entriesByStudent };

    lines.forEach((line) => {
      // support comma, tab, or semicolon separated columns
      const parts = line.split(/[,\t;]/).map((p) => p.trim());
      if (parts.length >= 2) {
        const rollNo = parts[0];
        const marks = parts[1];
        const grade = parts[2] || '';

        // Find student with matching Roll No
        const student = students.find((s) => s.roll_no.toLowerCase() === rollNo.toLowerCase());
        if (student) {
          updatedEntries[student.student_id] = {
            ...updatedEntries[student.student_id],
            marks: marks,
            grade: grade.toUpperCase(),
          };
          matchedCount++;
        }
      }
    });

    setEntriesByStudent(updatedEntries);
    setCsvText('');
    setShowCsvImport(false);
    Alert.alert('CSV Parsed', `Successfully matched and imported ${matchedCount} student score(s).`);
  }

  async function checkAndSaveMarks() {
    setErrorMsg(null);
    
    // 1. Identify which rows actually changed
    const changedRows = [];
    let containsPublishedEdits = false;

    students.forEach((s) => {
      const entry = entriesByStudent[s.student_id];
      const original = originalEntries[s.student_id];

      // Check if marks or grade changed
      if (entry.marks !== original.marks || entry.grade !== original.grade) {
        changedRows.push({
          student_id: s.student_id,
          db_id: entry.id,
          marks: entry.marks,
          grade: entry.grade,
          is_published: original.is_published,
        });

        if (original.is_published) {
          containsPublishedEdits = true;
        }
      }
    });

    const invalidMark = changedRows.find((row) => {
      if (row.marks === '') return false;
      const value = Number(row.marks);
      return !Number.isFinite(value) || value < 0 || value > 100;
    });

    if (invalidMark) {
      setErrorMsg('Marks must be a number from 0 to 100.');
      return;
    }

    if (changedRows.length === 0) {
      Alert.alert('No Changes', 'There are no modified marks to save.');
      return;
    }

    if (containsPublishedEdits) {
      // Prompt for correction reason before executing updates
      setPendingSavePayload(changedRows);
      setCorrectionReason('');
      setShowReasonModal(true);
    } else {
      // Just drafts, proceed directly
      await executeSave(changedRows, null);
    }
  }

  async function executeSave(payload, reasonText) {
    setSaving(true);
    setShowReasonModal(false);
    try {
      // Split into draft (simple upsert) and correction (RPC-based update) updates
      const draftsToUpsert = [];
      const correctionsToRun = [];

      payload.forEach((item) => {
        if (item.is_published) {
          correctionsToRun.push(item);
        } else {
          draftsToUpsert.push({
            student_id: item.student_id,
            session_id: sessionId,
            subject_code: selectedSubject.subject_code,
            marks: item.marks === '' ? null : parseFloat(item.marks),
            grade: item.grade || null,
            entered_by: userId,
          });
        }
      });

      // 1. Run regular drafts upsert
      if (draftsToUpsert.length > 0) {
        await safeQuery(
          supabase.from('results').upsert(draftsToUpsert, { onConflict: 'student_id,session_id,subject_code' })
        );
      }

      // 2. Run RPC corrections for already-published records
      for (const item of correctionsToRun) {
        const { error } = await supabase.rpc('update_result_with_reason', {
          _id: item.db_id,
          _marks: item.marks === '' ? null : parseFloat(item.marks),
          _grade: item.grade || null,
          _reason: reasonText || 'Correction reason not provided',
        });
        if (error) throw error;
      }

      Alert.alert('Success', 'Marks updated successfully.');
      openSubject(selectedSubject); // reload to get new ids and sync flags
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save marks.');
    } finally {
      setSaving(false);
    }
  }

  async function publishSubject() {
    setPublishing(true);
    setErrorMsg(null);
    try {
      const studentIds = students.map((student) => student.student_id);
      if (studentIds.length === 0) {
        setErrorMsg('There are no students in the selected department and session.');
        return;
      }

      const { error } = await supabase
        .from('results')
        .update({ is_published: true, published_at: new Date().toISOString() })
        .eq('session_id', sessionId)
        .eq('subject_code', selectedSubject.subject_code)
        .in('student_id', studentIds)
        .eq('is_published', false);

      if (error) throw error;

      Alert.alert('Published', 'All draft results for this subject have been published.');
      openSubject(selectedSubject);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPublishing(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (step === 'marks') {
    const filteredStudents = studentSearch.trim()
      ? students.filter((student) => {
          const query = studentSearch.trim().toLowerCase();
          return student.full_name.toLowerCase().includes(query) || student.roll_no.toLowerCase().includes(query);
        })
      : students;

    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <TouchableOpacity style={styles.changeStepButton} onPress={() => setStep('subject')}>
            <Text style={styles.changeStepText}>Change subject</Text>
          </TouchableOpacity>

          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{selectedSubject.subject_name}</Text>
              <Text style={styles.subtitle}>{selectedSubject.subject_code}</Text>
            </View>
            <TouchableOpacity
              style={styles.csvToggle}
              onPress={() => setShowCsvImport(!showCsvImport)}
            >
              <Text style={styles.csvToggleText}>{showCsvImport ? '✕ Close' : '📥 CSV Paste'}</Text>
            </TouchableOpacity>
          </View>

          {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

          <Text style={styles.filterSummary}>
            {departments.find((department) => department.id === deptId)?.code || 'Department'} · {sessions.find((session) => session.id === sessionId)?.term || 'Session'} {sessions.find((session) => session.id === sessionId)?.year || ''}
          </Text>
          <TextInput
            style={styles.searchInput}
            value={studentSearch}
            onChangeText={setStudentSearch}
            placeholder="Search by student name or roll number…"
            placeholderTextColor="#666"
            autoCapitalize="none"
          />

          {showCsvImport && (
            <View style={styles.csvCard}>
              <Text style={styles.csvTitle}>CSV Paste Importer</Text>
              <Text style={styles.csvHint}>Format: RollNumber, Marks, Grade (one per line)</Text>
              <TextInput
                style={styles.csvInput}
                multiline
                numberOfLines={5}
                value={csvText}
                onChangeText={setCsvText}
                placeholder="R101,85,A&#10;R102,78,B"
                placeholderTextColor="#666"
              />
              <TouchableOpacity style={styles.csvApplyBtn} onPress={handleCsvImport}>
                <Text style={styles.csvApplyText}>Parse & Import</Text>
              </TouchableOpacity>
            </View>
          )}

          <FlatList
            data={filteredStudents}
            keyExtractor={(item) => item.student_id}
            ListEmptyComponent={<Text style={styles.emptyText}>No students in this department.</Text>}
            renderItem={({ item }) => {
              const entry = entriesByStudent[item.student_id] || { marks: '', grade: '', is_published: false };
              return (
                <View style={styles.studentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.studentName}>{item.full_name}</Text>
                    <Text style={styles.studentRoll}>
                      {item.roll_no} {entry.is_published ? '· Published 🔒' : '· Draft 📝'}
                    </Text>
                  </View>
                  <TextInput
                    style={styles.marksInput}
                    keyboardType="numeric"
                    placeholder="Marks"
                    placeholderTextColor="#666"
                    value={entry.marks}
                    onChangeText={(v) => updateEntry(item.student_id, 'marks', v)}
                  />
                  <TextInput
                    style={styles.gradeInput}
                    placeholder="Grade"
                    placeholderTextColor="#666"
                    value={entry.grade}
                    onChangeText={(v) => updateEntry(item.student_id, 'grade', v)}
                    autoCapitalize="characters"
                  />
                </View>
              );
            }}
          />

          <TouchableOpacity
            style={[styles.saveButton, saving && styles.buttonDisabled]}
            onPress={checkAndSaveMarks}
            disabled={saving}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Changes</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.publishButton, publishing && styles.buttonDisabled]}
            onPress={publishSubject}
            disabled={publishing}
          >
            {publishing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Publish All Drafts</Text>
            )}
          </TouchableOpacity>

          {/* Correction Reason Modal */}
          <Modal visible={showReasonModal} transparent animationType="slide">
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Reason for Correction Required</Text>
                <Text style={styles.modalDesc}>
                  You are editing scores that have already been published. A mandatory audit log reason is required.
                </Text>
                <TextInput
                  style={styles.reasonInput}
                  multiline
                  numberOfLines={3}
                  value={correctionReason}
                  onChangeText={setCorrectionReason}
                  placeholder="e.g. Recorrection request, typing error"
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
        </View>
      </KeyboardAvoidingView>
    );
  }

  if (step === 'subject') {
    return (
      <View style={styles.container}>
        <TouchableOpacity style={styles.changeStepButton} onPress={() => setStep('scope')}>
          <Text style={styles.changeStepText}>Change department or session</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Choose Subject</Text>
        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
        <FlatList
          data={subjects}
          keyExtractor={(item) => item.subject_code}
          ListEmptyComponent={<Text style={styles.emptyText}>No subjects in this syllabus.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.subjectCard} onPress={() => openSubject(item)}>
              <Text style={styles.subjectCode}>{item.subject_code}</Text>
              <Text style={styles.subjectName}>{item.subject_name}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    );
  }

  // step === 'scope'
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Result Entry</Text>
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
        onPress={loadSubjects}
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
  changeStepButton: { alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 12 },
  changeStepText: { color: '#3b82f6', fontSize: 14, fontWeight: '600' },
  filterSummary: { color: '#888', fontSize: 12, marginBottom: 8 },
  searchInput: {
    backgroundColor: '#1c1f26',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  subtitle: { color: '#888', fontSize: 13, marginBottom: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  csvToggle: { backgroundColor: '#1c1f26', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  csvToggleText: { color: '#3b82f6', fontSize: 12, fontWeight: '600' },
  csvCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 14 },
  csvTitle: { color: '#fff', fontSize: 14, fontWeight: '600', marginBottom: 4 },
  csvHint: { color: '#666', fontSize: 11, marginBottom: 8 },
  csvInput: { backgroundColor: '#0f1115', color: '#fff', borderRadius: 8, padding: 10, fontSize: 13, textAlignVertical: 'top', height: 80, marginBottom: 10 },
  csvApplyBtn: { backgroundColor: '#3b82f6', borderRadius: 6, paddingVertical: 8, alignItems: 'center' },
  csvApplyText: { color: '#fff', fontSize: 13, fontWeight: '600' },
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
  subjectCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 10 },
  subjectCode: { color: '#3b82f6', fontWeight: '600' },
  subjectName: { color: '#ddd', marginTop: 4 },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    gap: 8,
  },
  studentName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  studentRoll: { color: '#888', fontSize: 11, marginTop: 2 },
  marksInput: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    width: 70,
    textAlign: 'center',
  },
  gradeInput: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    width: 60,
    textAlign: 'center',
  },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  saveButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  publishButton: {
    backgroundColor: '#3b3f4a',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  // Modal Styles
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
