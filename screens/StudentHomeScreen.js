// screens/StudentHomeScreen.js
//
// Student home hub: displays basic session info and links to:
// - My Attendance
// - Exam Results
// - Fee Status
// - My Profile
//
// Relies on RLS to filter backend queries scoped to auth.uid() automatically.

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
import StudentAttendanceScreen from './StudentAttendanceScreen';
import StudentResultsScreen from './StudentResultsScreen';
import StudentFeesScreen from './StudentFeesScreen';
import StudentProfileScreen from './StudentProfileScreen';

export default function StudentHomeScreen({ userId, fullName }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [sessionInfo, setSessionInfo] = useState(null); // { department, roll_no, year, term }
  const [syllabus, setSyllabus] = useState([]);
  
  // Navigation State
  const [activeScreen, setActiveScreen] = useState(null); // null | 'attendance' | 'results' | 'fees' | 'profile'

  useEffect(() => {
    loadStudentData();
  }, []);

  async function loadStudentData() {
    setLoading(true);
    setErrorMsg(null);

    try {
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

  function goBack() {
    setActiveScreen(null);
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

  // Handle active screens
  if (activeScreen === 'attendance') {
    return <StudentAttendanceScreen onBack={goBack} />;
  }
  if (activeScreen === 'results') {
    return <StudentResultsScreen onBack={goBack} />;
  }
  if (activeScreen === 'fees') {
    return <StudentFeesScreen onBack={goBack} />;
  }
  if (activeScreen === 'profile') {
    return <StudentProfileScreen onBack={goBack} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      {/* Info Card */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Department</Text>
        <Text style={styles.cardValue}>{sessionInfo.departmentName}</Text>

        <View style={styles.metaRow}>
          <View>
            <Text style={styles.cardLabel}>Roll No</Text>
            <Text style={styles.cardValue}>{sessionInfo.rollNo}</Text>
          </View>
          <View>
            <Text style={styles.cardLabel}>Session</Text>
            <Text style={styles.cardValue}>
              {sessionInfo.term} {sessionInfo.year}
            </Text>
          </View>
        </View>
      </View>

      {/* Dashboard Actions */}
      <Text style={styles.sectionTitle}>Dashboard</Text>
      <View style={styles.grid}>
        <TouchableOpacity style={styles.gridBtn} onPress={() => setActiveScreen('attendance')}>
          <Text style={styles.gridEmoji}>📊</Text>
          <Text style={styles.gridBtnText}>Attendance</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.gridBtn} onPress={() => setActiveScreen('results')}>
          <Text style={styles.gridEmoji}>📝</Text>
          <Text style={styles.gridBtnText}>Results</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.gridBtn} onPress={() => setActiveScreen('fees')}>
          <Text style={styles.gridEmoji}>💵</Text>
          <Text style={styles.gridBtnText}>Fees Status</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.gridBtn} onPress={() => setActiveScreen('profile')}>
          <Text style={styles.gridEmoji}>👤</Text>
          <Text style={styles.gridBtnText}>My Profile</Text>
        </TouchableOpacity>
      </View>

      {/* Syllabus FlatList */}
      <Text style={styles.sectionTitle}>Current Syllabus</Text>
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
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  cardLabel: { color: '#888', fontSize: 12, marginTop: 4 },
  cardValue: { color: '#fff', fontSize: 15, fontWeight: '600' },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 10 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  gridBtn: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    width: '48%',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridEmoji: { fontSize: 22, marginBottom: 4 },
  gridBtnText: { color: '#ddd', fontSize: 13, fontWeight: '600' },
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