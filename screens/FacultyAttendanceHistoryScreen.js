// screens/FacultyAttendanceHistoryScreen.js
//
// Faculty view of historical attendance logs.
// Flow: select period/class -> see list of dates marked -> see student status details.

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

export default function FacultyAttendanceHistoryScreen({ route, navigation, departmentId: propDeptId, sessionId: propSessId, onBack }) {
  const departmentId = propDeptId || route?.params?.departmentId;
  const sessionId = propSessId || route?.params?.sessionId;

  const [step, setStep] = useState('periods'); // 'periods' | 'dates' | 'details'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }

  const [periods, setPeriods] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState(null);

  const [dates, setDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);

  const [attendanceDetails, setAttendanceDetails] = useState([]);

  useEffect(() => {
    loadPeriods();
  }, []);

  async function loadPeriods() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const routineRows = await safeQuery(
        supabase
          .from('routines')
          .select('id, period_number, start_time, end_time, subject_code')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .order('period_number')
      );

      if (!routineRows || routineRows.length === 0) {
        setPeriods([]);
        setLoading(false);
        return;
      }

      // Fetch syllabus names to translate subject codes
      const subjectCodes = [...new Set(routineRows.map((r) => r.subject_code))];
      const syllabusRows = await safeQuery(
        supabase
          .from('syllabus')
          .select('subject_code, subject_name')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .in('subject_code', subjectCodes)
      );

      const nameMap = Object.fromEntries(
        (syllabusRows || []).map((s) => [s.subject_code, s.subject_name])
      );

      setPeriods(
        routineRows.map((r) => ({
          ...r,
          subject_name: nameMap[r.subject_code] || r.subject_code,
        }))
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load classes.');
    } finally {
      setLoading(false);
    }
  }

  async function openPeriod(period) {
    setSelectedPeriod(period);
    setLoading(true);
    setErrorMsg(null);
    try {
      // Find distinct dates marked for this routine
      const { data, error } = await supabase
        .from('attendance')
        .select('class_date')
        .eq('routine_id', period.id)
        .order('class_date', { ascending: false });

      if (error) throw error;

      // Deduplicate dates in JS
      const uniqueDates = [...new Set((data || []).map((d) => d.class_date))];
      setDates(uniqueDates);
      setStep('dates');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load marked dates.');
    } finally {
      setLoading(false);
    }
  }

  async function openDateDetails(dateStr) {
    setSelectedDate(dateStr);
    setLoading(true);
    setErrorMsg(null);
    try {
      // Fetch attendance rows for this date and routine
      const attendanceRows = await safeQuery(
        supabase
          .from('attendance')
          .select('student_id, status')
          .eq('routine_id', selectedPeriod.id)
          .eq('class_date', dateStr)
      );

      const studentIds = (attendanceRows || []).map((a) => a.student_id);
      let studentProfiles = {};
      let studentSessions = {};

      if (studentIds.length > 0) {
        // Fetch profiles
        const profileRows = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', studentIds)
        );
        studentProfiles = Object.fromEntries(profileRows.map((p) => [p.id, p.full_name]));

        // Fetch roll numbers
        const sessionRows = await safeQuery(
          supabase
            .from('student_sessions')
            .select('student_id, roll_no')
            .in('student_id', studentIds)
            .eq('session_id', sessionId)
        );
        studentSessions = Object.fromEntries(sessionRows.map((s) => [s.student_id, s.roll_no]));
      }

      const merged = (attendanceRows || []).map((row) => ({
        student_id: row.student_id,
        status: row.status,
        full_name: studentProfiles[row.student_id] || 'Unknown Student',
        roll_no: studentSessions[row.student_id] || 'N/A',
      }));

      // Sort by roll number
      merged.sort((a, b) => a.roll_no.localeCompare(b.roll_no));

      setAttendanceDetails(merged);
      setStep('details');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load details.');
    } finally {
      setLoading(false);
    }
  }

  function handleBack() {
    if (step === 'details') {
      setStep('dates');
      setSelectedDate(null);
    } else if (step === 'dates') {
      setStep('periods');
      setSelectedPeriod(null);
    } else {
      if (typeof onBack === 'function') {
        onBack();
      } else if (navigation && typeof navigation.goBack === 'function') {
        navigation.goBack();
      }
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={handleBack}>
        <Text style={styles.backLink}>{'< Back'}</Text>
      </TouchableOpacity>

      <Text style={styles.title}>Attendance History</Text>
      {selectedPeriod && (
        <Text style={styles.subtitle}>
          {selectedPeriod.subject_name} (P{selectedPeriod.period_number})
        </Text>
      )}

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      {step === 'periods' && (
        <FlatList
          data={periods}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No routines/periods configured for this department.</Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.itemCard} onPress={() => openPeriod(item)}>
              <Text style={styles.cardHeader}>{item.subject_name}</Text>
              <Text style={styles.cardDetail}>
                Period {item.period_number} · {item.start_time} - {item.end_time}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}

      {step === 'dates' && (
        <FlatList
          data={dates}
          keyExtractor={(item) => item}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No attendance records found for this period.</Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.itemCard} onPress={() => openDateDetails(item)}>
              <Text style={styles.dateText}>📅 {item}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      {step === 'details' && (
        <View style={{ flex: 1 }}>
          <Text style={styles.dateHeader}>Records for {selectedDate}</Text>
          <FlatList
            data={attendanceDetails}
            keyExtractor={(item) => item.student_id}
            renderItem={({ item }) => (
              <View style={styles.studentRow}>
                <View>
                  <Text style={styles.studentName}>{item.full_name}</Text>
                  <Text style={styles.studentRoll}>{item.roll_no}</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    item.status === 'present' ? styles.presentPill : styles.absentPill,
                  ]}
                >
                  <Text style={styles.statusText}>
                    {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                  </Text>
                </View>
              </View>
            )}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  subtitle: { color: '#888', fontSize: 13, marginBottom: 16 },
  itemCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    marginBottom: 10,
  },
  cardHeader: { color: '#fff', fontSize: 15, fontWeight: '600' },
  cardDetail: { color: '#888', fontSize: 12, marginTop: 4 },
  dateText: { color: '#ddd', fontSize: 14, fontWeight: '500' },
  dateHeader: { color: '#3b82f6', fontSize: 15, fontWeight: '600', marginBottom: 12 },
  studentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  studentName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  studentRoll: { color: '#888', fontSize: 12, marginTop: 2 },
  statusPill: { borderRadius: 20, paddingVertical: 5, paddingHorizontal: 12 },
  presentPill: { backgroundColor: '#1d3d2b' },
  absentPill: { backgroundColor: '#4a1f1f' },
  statusText: { color: '#fff', fontWeight: '600', fontSize: 11 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 40 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
});
