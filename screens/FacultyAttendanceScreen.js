// screens/FacultyAttendanceScreen.js
//
// Faculty's first WRITE action in the app — everything before this
// was read-only. This is the screen that actually validates
// attendance_write_faculty_admin under a real faculty session, not
// service_role or Postman.
//
// Flow: today's classes (routines for this department/session/weekday)
//   -> pick one -> list students in that department/session -> mark
//   present/absent per student -> upsert into `attendance`.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

// JS Date.getDay(): 0=Sun..6=Sat. Schema uses 1=Mon..7=Sun (per the
// dummy routine data). Convert so "today" lines up with the right rows.
function todaySchemaWeekday() {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 7 : jsDay;
}

export default function FacultyAttendanceScreen({ route, navigation }) {
  const userId = route?.params?.userId;
  const departmentId = route?.params?.departmentId;
  const sessionId = route?.params?.sessionId;

  const [step, setStep] = useState('periods'); // 'periods' | 'mark'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [selectedRoutine, setSelectedRoutine] = useState(null);
  const [students, setStudents] = useState([]);
  const [statusByStudent, setStatusByStudent] = useState({});
  const [saving, setSaving] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  // Hardware back: step backward through internal steps, then navigate.goBack()
  useEffect(() => {
    const backAction = () => {
      if (step === 'mark') {
        setStep('periods');
        setSelectedRoutine(null);
        return true;
      }
      navigation.goBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [step, navigation]);

  useEffect(() => {
    loadTodaysPeriods();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        supabase.from('profiles').select('full_name').eq('id', user.id).single()
          .then(({ data }) => { if (data) setUserName(data.full_name || ''); });
      }
    });
  }, []);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>{(userName || 'U').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, userName]);

  async function loadTodaysPeriods() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const weekday = todaySchemaWeekday();

      const rows = await safeQuery(
        supabase
          .from('routines')
          .select('id, period_number, start_time, end_time, subject_code')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .eq('day_of_week', weekday)
          .order('period_number')
      );

      if (!rows || rows.length === 0) {
        setPeriods([]);
        setLoading(false);
        return;
      }

      const subjectCodes = [...new Set(rows.map((r) => r.subject_code))];
      const syllabusRows = await safeQuery(
        supabase
          .from('syllabus')
          .select('subject_code, subject_name')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .in('subject_code', subjectCodes)
      );
      const nameByCode = Object.fromEntries(
        (syllabusRows || []).map((s) => [s.subject_code, s.subject_name])
      );

      setPeriods(
        rows.map((r) => ({
          ...r,
          subject_name: nameByCode[r.subject_code] || r.subject_code,
        }))
      );
    } catch (err) {
      setErrorMsg(err.message || "Failed to load today's classes.");
    } finally {
      setLoading(false);
    }
  }

  async function openPeriod(routine) {
    setSelectedRoutine(routine);
    setLoading(true);
    setErrorMsg(null);
    try {
      const studentSessionRows = await safeQuery(
        supabase
          .from('student_sessions')
          .select('student_id, roll_no')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .order('roll_no')
      );

      const studentIds = (studentSessionRows || []).map((r) => r.student_id);
      let namesById = {};
      if (studentIds.length > 0) {
        const profileRows = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', studentIds)
        );
        namesById = Object.fromEntries((profileRows || []).map((p) => [p.id, p.full_name]));
      }

      const studentRows = (studentSessionRows || []).map((r) => ({
        student_id: r.student_id,
        roll_no: r.roll_no,
        full_name: namesById[r.student_id] || 'Unknown',
      }));

      const today = new Date().toISOString().slice(0, 10);
      const existing = await safeQuery(
        supabase
          .from('attendance')
          .select('student_id, status')
          .eq('routine_id', routine.id)
          .eq('class_date', today)
      );
      const existingByStudent = Object.fromEntries(
        (existing || []).map((e) => [e.student_id, e.status])
      );

      setStudents(studentRows || []);
      setStatusByStudent(
        Object.fromEntries(
          (studentRows || []).map((s) => [s.student_id, existingByStudent[s.student_id] || 'present'])
        )
      );
      setStep('mark');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load students for this class.');
    } finally {
      setLoading(false);
    }
  }

  function toggleStatus(studentId) {
    setStatusByStudent((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === 'present' ? 'absent' : 'present',
    }));
  }

  async function saveAttendance() {
    setSaving(true);
    setErrorMsg(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const rows = students.map((s) => ({
        student_id: s.student_id,
        session_id: sessionId,
        routine_id: selectedRoutine.id,
        class_date: today,
        status: statusByStudent[s.student_id] || 'present',
        marked_by: userId,
      }));

      await safeQuery(
        supabase
          .from('attendance')
          .upsert(rows, { onConflict: 'student_id,routine_id,class_date' })
      );

      Alert.alert('Saved', 'Attendance recorded successfully.');
      setStep('periods');
      setSelectedRoutine(null);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save attendance.');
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

  if (step === 'mark') {
    return (
      <>
        <View style={styles.container}>
          <Text style={styles.title}>{selectedRoutine.subject_name}</Text>
          <Text style={styles.subtitle}>
            Period {selectedRoutine.period_number} · {selectedRoutine.start_time}–{selectedRoutine.end_time}
          </Text>

          {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

          <FlatList
            data={students}
            keyExtractor={(item) => item.student_id}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No students found for this department/session.</Text>
            }
            renderItem={({ item }) => {
              const status = statusByStudent[item.student_id];
              const isPresent = status === 'present';
              return (
                <TouchableOpacity
                  style={styles.studentRow}
                  onPress={() => toggleStatus(item.student_id)}
                >
                  <View>
                    <Text style={styles.studentName}>{item.full_name}</Text>
                    <Text style={styles.studentRoll}>{item.roll_no}</Text>
                  </View>
                  <View style={[styles.statusPill, isPresent ? styles.presentPill : styles.absentPill]}>
                    <Text style={styles.statusText}>{isPresent ? 'Present' : 'Absent'}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />

          <TouchableOpacity
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={saveAttendance}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>Save Attendance</Text>
            )}
          </TouchableOpacity>
        </View>

        <GlassMenu
          visible={menuVisible}
          onClose={() => setMenuVisible(false)}
          userName={userName}
          roleLabel="Faculty Account"
        />
      </>
    );
  }

  // step === 'periods'
  return (
    <>
      <View style={styles.container}>
        <Text style={styles.title}>Today's Classes</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        <FlatList
          data={periods}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No classes scheduled today for this department.</Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.periodRow} onPress={() => openPeriod(item)}>
              <Text style={styles.periodSubject}>{item.subject_name}</Text>
              <Text style={styles.periodTime}>
                P{item.period_number} · {item.start_time}–{item.end_time}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={userName}
        roleLabel="Faculty Account"
      />
    </>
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
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 4 },
  subtitle: { fontSize: 13, color: '#888', marginBottom: 16 },
  periodRow: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
  },
  periodSubject: { color: '#fff', fontSize: 16, fontWeight: '600' },
  periodTime: { color: '#888', fontSize: 12, marginTop: 4 },
  studentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
  },
  studentName: { color: '#fff', fontSize: 15, fontWeight: '600' },
  studentRoll: { color: '#888', fontSize: 12, marginTop: 2 },
  statusPill: { borderRadius: 20, paddingVertical: 6, paddingHorizontal: 14 },
  presentPill: { backgroundColor: '#1d3d2b' },
  absentPill: { backgroundColor: '#4a1f1f' },
  statusText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12, fontSize: 14 },
  saveButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  avatarHeaderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});