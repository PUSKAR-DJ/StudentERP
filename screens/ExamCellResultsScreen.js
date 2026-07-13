// screens/ExamCellResultsScreen.js
//
// Flow: pick department + session -> pick subject -> enter marks per
// student -> Save (draft, is_published untouched) -> Publish (bulk,
// explicit). Editing an already-published result afterward is what
// actually exercises log_result_correction() — this screen never
// touches is_published on Save, only on the dedicated Publish action,
// so a later correction on a published row triggers the audit log.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function ExamCellResultsScreen({ userId, onBack }) {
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
  const [entriesByStudent, setEntriesByStudent] = useState({}); // { studentId: { marks, grade, is_published } }
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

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
      // student_sessions -> profiles is a two-hop relationship (no
      // direct FK), fetched and merged separately, same fix as the
      // Faculty attendance screen.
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
          .select('student_id, marks, grade, is_published')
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

      setStudents(builtStudents);
      setEntriesByStudent(
        Object.fromEntries(
          builtStudents.map((s) => {
            const existing = existingByStudent[s.student_id];
            return [
              s.student_id,
              {
                marks: existing?.marks != null ? String(existing.marks) : '',
                grade: existing?.grade || '',
                is_published: existing?.is_published || false,
              },
            ];
          })
        )
      );
      setStep('marks');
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

  async function saveMarks() {
    setSaving(true);
    setErrorMsg(null);
    try {
      // Deliberately NOT including is_published here — existing rows
      // keep whatever publish state they already have; new rows use
      // the column default (false). This is what makes editing an
      // already-published result later trigger the audit log.
      const rows = students
        .filter((s) => entriesByStudent[s.student_id].marks !== '')
        .map((s) => ({
          student_id: s.student_id,
          session_id: sessionId,
          subject_code: selectedSubject.subject_code,
          marks: parseFloat(entriesByStudent[s.student_id].marks),
          grade: entriesByStudent[s.student_id].grade || null,
          entered_by: userId,
        }));

      if (rows.length === 0) {
        Alert.alert('Nothing to save', 'Enter at least one mark first.');
        setSaving(false);
        return;
      }

      await safeQuery(
        supabase.from('results').upsert(rows, { onConflict: 'student_id,session_id,subject_code' })
      );

      Alert.alert('Saved', `${rows.length} result(s) saved as draft/updated.`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function publishSubject() {
    setPublishing(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase
        .from('results')
        .update({ is_published: true, published_at: new Date().toISOString() })
        .eq('session_id', sessionId)
        .eq('subject_code', selectedSubject.subject_code)
        .eq('is_published', false);

      if (error) throw error;

      Alert.alert('Published', 'Unpublished results for this subject are now published.');
      openSubject(selectedSubject); // refresh published flags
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
    return (
      <View style={styles.container}>
        <TouchableOpacity onPress={() => setStep('subject')}>
          <Text style={styles.backLink}>{'< Back to subjects'}</Text>
        </TouchableOpacity>

        <Text style={styles.title}>{selectedSubject.subject_name}</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        <FlatList
          data={students}
          keyExtractor={(item) => item.student_id}
          ListEmptyComponent={<Text style={styles.emptyText}>No students in this scope.</Text>}
          renderItem={({ item }) => {
            const entry = entriesByStudent[item.student_id];
            return (
              <View style={styles.studentRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.studentName}>{item.full_name}</Text>
                  <Text style={styles.studentRoll}>
                    {item.roll_no} {entry.is_published ? '· Published' : ''}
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
          onPress={saveMarks}
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Marks</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.publishButton, publishing && styles.buttonDisabled]}
          onPress={publishSubject}
          disabled={publishing}
        >
          {publishing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Publish Unpublished Results</Text>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  if (step === 'subject') {
    return (
      <View style={styles.container}>
        <TouchableOpacity onPress={() => setStep('scope')}>
          <Text style={styles.backLink}>{'< Back'}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Choose Subject</Text>
        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
        <FlatList
          data={subjects}
          keyExtractor={(item) => item.subject_code}
          ListEmptyComponent={<Text style={styles.emptyText}>No syllabus found for this scope.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.subjectRow} onPress={() => openSubject(item)}>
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
      <TouchableOpacity onPress={onBack}>
        <Text style={styles.backLink}>{'< Back'}</Text>
      </TouchableOpacity>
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
  subjectRow: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 10 },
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
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});