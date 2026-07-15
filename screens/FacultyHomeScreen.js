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
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

export default function FacultyHomeScreen({ route, navigation }) {
  const { userId, fullName } = route.params || {};

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [employeeId, setEmployeeId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);

  useEffect(() => {
    loadFacultyData();

    navigation.setOptions({
      title: 'Home',
      headerLeft: () => null,
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>{(fullName || 'U').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });

    // Android hardware back button handler: exits app on Home screen
    const backAction = () => {
      BackHandler.exitApp();
      return true;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    return () => backHandler.remove();
  }, [navigation, fullName]);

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
            onPress={() => navigation.navigate('FacultyProfile')}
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
        contentContainerStyle={{ paddingBottom: 80 }}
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
                onPress={() => navigation.navigate('FacultyAttendance', { userId, departmentId: item.department_id, sessionId: currentSessionId })}
              >
                <Text style={styles.actionPillText}>📋 Mark Attendance</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigation.navigate('FacultyAttendanceHistory', { departmentId: item.department_id, sessionId: currentSessionId })}
              >
                <Text style={styles.actionPillText}>⏳ View History</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigation.navigate('FacultyResults', { departmentId: item.department_id, sessionId: currentSessionId })}
              >
                <Text style={styles.actionPillText}>📝 View Results</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigation.navigate('FacultySyllabus', { userId, departmentId: item.department_id, sessionId: currentSessionId })}
              >
                <Text style={styles.actionPillText}>📚 Syllabus</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionPill}
                onPress={() => navigation.navigate('FacultyRoutine', { userId, departmentId: item.department_id, sessionId: currentSessionId })}
              >
                <Text style={styles.actionPillText}>🗓️ Routine</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      {/* Bottom Navigation Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={[styles.tabItem, styles.tabItemActive]}>
          <Text style={styles.tabIcon}>🏠</Text>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('FacultyAlerts')}>
          <Text style={styles.tabIcon}>🔔</Text>
          <Text style={styles.tabLabel}>Alerts</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('FacultyProfile')}>
          <Text style={styles.tabIcon}>👤</Text>
          <Text style={styles.tabLabel}>Profile</Text>
        </TouchableOpacity>
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={fullName}
        roleLabel="Faculty Account"
      />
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
  avatarHeaderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  tabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    backgroundColor: '#1c1f26',
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#2a2d35',
  },
  tabItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabItemActive: {
    borderTopWidth: 2,
    borderTopColor: '#3b82f6',
  },
  tabIcon: { fontSize: 20, marginBottom: 2 },
  tabLabel: { fontSize: 10, color: '#888' },
  tabLabelActive: { color: '#3b82f6', fontWeight: '700' },
});