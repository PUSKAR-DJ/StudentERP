// screens/FacultyHomeScreen.js
//
// Same scope level as StudentHomeScreen for now: proves the Faculty
// read-path works under RLS (faculty seeing their OWN assigned
// departments via faculty_departments). Write features — marking
// attendance, editing syllabus/routine — are a deliberate follow-up,
// not missing by accident.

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
import FacultyAttendanceScreen from './FacultyAttendanceScreen';

export default function FacultyHomeScreen({ userId, fullName }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [employeeId, setEmployeeId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(null);

  useEffect(() => {
    loadFacultyData();
  }, []);

  async function loadFacultyData() {
    setLoading(true);
    setErrorMsg(null);

    try {
      // RLS (faculty_select_self policy) already restricts this to the
      // caller's own row — no .eq('id', userId) needed for correctness,
      // but harmless to include for clarity/readability.
      const facultyRow = await safeQuery(
        supabase.from('faculty').select('employee_id').eq('id', userId).single()
      );
      setEmployeeId(facultyRow.employee_id);

      // faculty_departments RLS (fd_select_self) restricts this to rows
      // where faculty_id = auth.uid().
      const deptRows = await safeQuery(
        supabase
          .from('faculty_departments')
          .select('department_id, departments(name, code)')
          .eq('faculty_id', userId)
      );
      setDepartments(deptRows || []);

      // sessions is readable by any authenticated user (sessions_select_
      // authenticated policy) — needed to know which session "today's
      // classes" and "current students" should scope to.
      const currentSession = await safeQuery(
        supabase.from('sessions').select('id').eq('is_current', true).single()
      );
      setCurrentSessionId(currentSession.id);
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
        <TouchableOpacity style={styles.retryButton} onPress={loadFacultyData}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (selectedDepartmentId) {
    return (
      <FacultyAttendanceScreen
        userId={userId}
        departmentId={selectedDepartmentId}
        sessionId={currentSessionId}
        onBack={() => setSelectedDepartmentId(null)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Employee ID</Text>
        <Text style={styles.cardValue}>{employeeId}</Text>
      </View>

      <Text style={styles.sectionTitle}>Assigned Departments</Text>
      <Text style={styles.hint}>Tap a department to mark attendance</Text>

      <FlatList
        data={departments}
        keyExtractor={(item) => String(item.department_id)}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No department assignments yet. Contact your administrator.
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.deptRow}
            onPress={() => setSelectedDepartmentId(item.department_id)}
          >
            <Text style={styles.deptCode}>{item.departments?.code}</Text>
            <Text style={styles.deptName}>{item.departments?.name}</Text>
          </TouchableOpacity>
        )}
      />

      <View style={styles.comingSoonCard}>
        <Text style={styles.comingSoonText}>
          Syllabus editing and routine management coming soon.
        </Text>
      </View>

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
  cardLabel: { color: '#888', fontSize: 12 },
  cardValue: { color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 4 },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 4 },
  hint: { color: '#666', fontSize: 12, marginBottom: 8 },
  deptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomColor: '#2a2d35',
    borderBottomWidth: 1,
  },
  deptCode: { color: '#3b82f6', fontWeight: '600', width: 90 },
  deptName: { color: '#ddd', flex: 1 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 16, fontSize: 15 },
  retryButton: {
    backgroundColor: '#3b3f4a',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  retryText: { color: '#fff', fontWeight: '600' },
  comingSoonCard: {
    marginTop: 16,
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
  },
  comingSoonText: { color: '#777', fontSize: 13, textAlign: 'center' },
  signOutButton: {
    marginTop: 16,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  signOutText: { color: '#888', fontSize: 13 },
});