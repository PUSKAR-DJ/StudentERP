// screens/StudentHomeScreen.js
//
// First real (non-placeholder) role screen. Deliberately kept simple —
// its job is to prove the whole chain works under a real student
// session: RLS policy -> supabase-js query -> rendered UI. Everything
// here relies on RLS to scope data to `student_id = auth.uid()`; there
// is no manual filtering by identity in this code, the database does it.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import StudentAttendanceScreen from './StudentAttendanceScreen';

export default function StudentHomeScreen({ userId, fullName }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [sessionInfo, setSessionInfo] = useState(null); // { department, roll_no, year, term }
  const [syllabus, setSyllabus] = useState([]);
  const [showAttendance, setShowAttendance] = useState(false);

  useEffect(() => {
    loadStudentData();
  }, []);

  async function loadStudentData() {
    setLoading(true);
    setErrorMsg(null);

    try {
      // Fetch every student_sessions row for this student, embedding
      // department name and session year/term. RLS (student_sessions
      // policy) already restricts this to rows where student_id =
      // auth.uid() — no .eq('student_id', ...) needed or even useful,
      // since the database enforces it regardless of what we ask for.
      const rows = await safeQuery(
        supabase
          .from('student_sessions')
          .select('department_id, session_id, roll_no, departments(name), sessions(year, term, is_current)')
      );

      const current = rows.find((r) => r.sessions?.is_current) || rows[0];

      if (!current) {
        setErrorMsg('No session record found for this account. Contact your administrator.');
        setLoading(false);
        return;
      }

      setSessionInfo({
        departmentName: current.departments?.name || 'Unknown department',
        rollNo: current.roll_no,
        year: current.sessions?.year,
        term: current.sessions?.term,
      });

      // Syllabus for that department + session — also RLS-scoped, but
      // here the policy allows it based on matching student_sessions,
      // not direct ownership, so we DO need to pass the filters.
      const syllabusRows = await safeQuery(
        supabase
          .from('syllabus')
          .select('subject_code, subject_name, content_ref')
          .eq('department_id', current.department_id)
          .eq('session_id', current.session_id)
          .order('subject_code')
      );

      setSyllabus(syllabusRows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load your data.');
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

  if (errorMsg) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{errorMsg}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={loadStudentData}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (showAttendance) {
    return <StudentAttendanceScreen onBack={() => setShowAttendance(false)} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Department</Text>
        <Text style={styles.cardValue}>{sessionInfo.departmentName}</Text>

        <Text style={styles.cardLabel}>Roll No</Text>
        <Text style={styles.cardValue}>{sessionInfo.rollNo}</Text>

        <Text style={styles.cardLabel}>Session</Text>
        <Text style={styles.cardValue}>
          {sessionInfo.term} {sessionInfo.year}
        </Text>
      </View>

      <TouchableOpacity style={styles.attendanceButton} onPress={() => setShowAttendance(true)}>
        <Text style={styles.attendanceButtonText}>View My Attendance</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Syllabus</Text>

      <FlatList
        data={syllabus}
        keyExtractor={(item) => item.subject_code}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No syllabus published yet for this session.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.subjectRow}>
            <Text style={styles.subjectCode}>{item.subject_code}</Text>
            <Text style={styles.subjectName}>{item.subject_name}</Text>
          </View>
        )}
      />

      <TouchableOpacity style={styles.signOutButton} onPress={() => supabase.auth.signOut()}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f1115',
    padding: 24,
  },
  greeting: { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 16 },
  card: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    marginBottom: 20,
  },
  cardLabel: { color: '#888', fontSize: 12, marginTop: 8 },
  cardValue: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  attendanceButton: {
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 20,
  },
  attendanceButtonText: { color: '#3b82f6', fontWeight: '600' },
  subjectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomColor: '#2a2d35',
    borderBottomWidth: 1,
  },
  subjectCode: { color: '#3b82f6', fontWeight: '600', width: 90 },
  subjectName: { color: '#ddd', flex: 1 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 16, fontSize: 15 },
  retryButton: {
    backgroundColor: '#3b3f4a',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  retryText: { color: '#fff', fontWeight: '600' },
  signOutButton: {
    marginTop: 16,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  signOutText: { color: '#888', fontSize: 13 },
});