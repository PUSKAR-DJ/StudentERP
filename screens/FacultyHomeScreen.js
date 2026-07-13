// screens/FacultyHomeScreen.js
//
// Faculty home: employee info, assigned departments, and per-department
// actions — Mark Attendance, View History, View Results, Manage Syllabus, Manage Routine.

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
import FacultyAttendanceScreen from './FacultyAttendanceScreen';
import FacultySyllabusScreen from './FacultySyllabusScreen';
import FacultyRoutineScreen from './FacultyRoutineScreen';
import FacultyAttendanceHistoryScreen from './FacultyAttendanceHistoryScreen';
import FacultyResultsScreen from './FacultyResultsScreen';
import FacultyProfileScreen from './FacultyProfileScreen';

export default function FacultyHomeScreen({ userId, fullName }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [employeeId, setEmployeeId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);

  // Navigation state: which sub-screen + which department
  const [activeScreen, setActiveScreen] = useState(null); // 'attendance' | 'history' | 'results' | 'syllabus' | 'routine' | 'profile'
  const [activeDeptId, setActiveDeptId] = useState(null);

  useEffect(() => {
    loadFacultyData();
  }, []);

  async function loadFacultyData() {
    setLoading(true);
    setErrorMsg(null);

    try {
      const facultyRow = await safeQuery(
        supabase.from('faculty').select('employee_id').eq('id', userId).single()
      );
      setEmployeeId(facultyRow.employee_id);

      const deptRows = await safeQuery(
        supabase
          .from('faculty_departments')
          .select('department_id, departments(name, code)')
          .eq('faculty_id', userId)
      );
      setDepartments(deptRows || []);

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

  function goBack() {
    setActiveScreen(null);
    setActiveDeptId(null);
  }

  function navigate(screen, deptId) {
    setActiveScreen(screen);
    setActiveDeptId(deptId);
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

  // Sub-screen routing
  if (activeScreen === 'profile') {
    return <FacultyProfileScreen onBack={goBack} />;
  }
  if (activeScreen === 'attendance' && activeDeptId) {
    return (
      <FacultyAttendanceScreen
        userId={userId}
        departmentId={activeDeptId}
        sessionId={currentSessionId}
        onBack={goBack}
      />
    );
  }
  if (activeScreen === 'history' && activeDeptId) {
    return (
      <FacultyAttendanceHistoryScreen
        departmentId={activeDeptId}
        sessionId={currentSessionId}
        onBack={goBack}
      />
    );
  }
  if (activeScreen === 'results' && activeDeptId) {
    return (
      <FacultyResultsScreen
        departmentId={activeDeptId}
        sessionId={currentSessionId}
        onBack={goBack}
      />
    );
  }
  if (activeScreen === 'syllabus' && activeDeptId) {
    return (
      <FacultySyllabusScreen
        userId={userId}
        departmentId={activeDeptId}
        sessionId={currentSessionId}
        onBack={goBack}
      />
    );
  }
  if (activeScreen === 'routine' && activeDeptId) {
    return (
      <FacultyRoutineScreen
        userId={userId}
        departmentId={activeDeptId}
        sessionId={currentSessionId}
        onBack={goBack}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      {/* Profile/Employee ID Card */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={styles.cardLabel}>Employee ID</Text>
            <Text style={styles.cardValue}>{employeeId}</Text>
          </View>
          <TouchableOpacity
            style={styles.profileBtn}
            onPress={() => setActiveScreen('profile')}
          >
            <Text style={styles.profileBtnText}>👤 View Profile</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Assigned Departments</Text>
      <Text style={styles.hint}>Choose a department then an action</Text>

      <FlatList
        data={departments}
        keyExtractor={(item) => String(item.department_id)}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No department assignments yet. Contact your administrator.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.deptCard}>
            <Text style={styles.deptCode}>{item.departments?.code}</Text>
            <Text style={styles.deptName}>{item.departments?.name}</Text>
            <View style={styles.deptActions}>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigate('attendance', item.department_id)}
              >
                <Text style={styles.actionPillText}>📋 Mark Attendance</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigate('history', item.department_id)}
              >
                <Text style={styles.actionPillText}>⏳ View History</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigate('results', item.department_id)}
              >
                <Text style={styles.actionPillText}>📝 View Results</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigate('syllabus', item.department_id)}
              >
                <Text style={styles.actionPillText}>📚 Syllabus</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigate('routine', item.department_id)}
              >
                <Text style={styles.actionPillText}>🗓️ Routine</Text>
              </TouchableOpacity>
            </View>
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
  cardLabel: { color: '#888', fontSize: 12 },
  cardValue: { color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 4 },
  profileBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  profileBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 4 },
  hint: { color: '#666', fontSize: 12, marginBottom: 12 },
  deptCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  deptCode: { color: '#3b82f6', fontWeight: '700', fontSize: 15 },
  deptName: { color: '#ddd', fontSize: 14, marginTop: 2 },
  deptActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionPill: {
    backgroundColor: '#0f1115',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  actionPillText: { color: '#ccc', fontSize: 12, fontWeight: '500' },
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