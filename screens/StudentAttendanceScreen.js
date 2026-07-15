// screens/StudentAttendanceScreen.js
//
// Everything here relies on RLS (attendance_select_scoped) to restrict
// rows to student_id = auth.uid() — no manual filtering by identity
// needed for correctness, same pattern as StudentHomeScreen.
//
// Note: routines.subject_code and syllabus.subject_code are matching
// text columns with NO foreign key between them, so PostgREST can't
// embed syllabus via routines at all. Fetched separately and merged
// in JS, same approach used to fix the Faculty attendance screen.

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

export default function StudentAttendanceScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [summary, setSummary] = useState([]); // [{ subject_name, present, total, pct }]
  const [entries, setEntries] = useState([]); // [{ class_date, subject_name, status }]
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  // Hardware back: goBack (sub-screen navigated from Home)
  useEffect(() => {
    const backAction = () => { navigation.goBack(); return true; };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    loadAttendance();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        supabase.from('profiles').select('full_name').eq('id', user.id).single()
          .then(({ data }) => { if (data) setUserName(data.full_name || ''); });
      }
    });
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: 'My Attendance',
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

  async function loadAttendance() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // RLS already restricts this to the caller's own rows.
      const attendanceRows = await safeQuery(
        supabase
          .from('attendance')
          .select('id, class_date, status, routine_id')
          .order('class_date', { ascending: false })
      );

      if (!attendanceRows || attendanceRows.length === 0) {
        setSummary([]);
        setEntries([]);
        setLoading(false);
        return;
      }

      // Direct FK: routines.department_id / session_id are real foreign
      // keys, so this embed works in one call.
      const routineIds = [...new Set(attendanceRows.map((a) => a.routine_id))];
      const routineRows = await safeQuery(
        supabase
          .from('routines')
          .select('id, subject_code, department_id, session_id')
          .in('id', routineIds)
      );
      const routineById = Object.fromEntries(routineRows.map((r) => [r.id, r]));

      // Gather the distinct (department_id, session_id, subject_code)
      // triples actually needed, then fetch syllabus names for them.
      const deptIds = [...new Set(routineRows.map((r) => r.department_id))];
      const sessIds = [...new Set(routineRows.map((r) => r.session_id))];
      const subjectCodes = [...new Set(routineRows.map((r) => r.subject_code))];

      const syllabusRows = await safeQuery(
        supabase
          .from('syllabus')
          .select('department_id, session_id, subject_code, subject_name')
          .in('department_id', deptIds)
          .in('session_id', sessIds)
          .in('subject_code', subjectCodes)
      );
      const nameByTriple = {};
      for (const s of syllabusRows) {
        nameByTriple[`${s.department_id}|${s.session_id}|${s.subject_code}`] = s.subject_name;
      }

      function subjectNameForRoutine(routine) {
        if (!routine) return 'Unknown subject';
        const key = `${routine.department_id}|${routine.session_id}|${routine.subject_code}`;
        return nameByTriple[key] || routine.subject_code;
      }

      // Build the chronological entry list.
      const builtEntries = attendanceRows.map((a) => {
        const routine = routineById[a.routine_id];
        return {
          id: a.id,
          class_date: a.class_date,
          status: a.status,
          subject_name: subjectNameForRoutine(routine),
        };
      });

      // Build the per-subject summary.
      const statsBySubject = {};
      for (const e of builtEntries) {
        if (!statsBySubject[e.subject_name]) {
          statsBySubject[e.subject_name] = { present: 0, total: 0 };
        }
        statsBySubject[e.subject_name].total += 1;
        if (e.status === 'present') statsBySubject[e.subject_name].present += 1;
      }
      const builtSummary = Object.entries(statsBySubject).map(([subject_name, stats]) => ({
        subject_name,
        present: stats.present,
        total: stats.total,
        pct: Math.round((stats.present / stats.total) * 100),
      }));

      setSummary(builtSummary);
      setEntries(builtEntries);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load attendance.');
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

  return (
    <>
      <View style={styles.container}>
        <Text style={styles.title}>My Attendance</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {summary.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>By Subject</Text>
            {summary.map((s) => (
              <View key={s.subject_name} style={styles.summaryRow}>
                <Text style={styles.summarySubject}>{s.subject_name}</Text>
                <Text
                  style={[
                    styles.summaryPct,
                    s.pct < 75 ? styles.pctLow : styles.pctOk,
                  ]}
                >
                  {s.pct}% ({s.present}/{s.total})
                </Text>
              </View>
            ))}
          </>
        )}

        <Text style={styles.sectionTitle}>Recent</Text>

        <FlatList
          data={entries}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No attendance records yet.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.entryRow}>
              <View>
                <Text style={styles.entryDate}>{item.class_date}</Text>
                <Text style={styles.entrySubject}>{item.subject_name}</Text>
              </View>
              <View
                style={[
                  styles.statusPill,
                  item.status === 'present' ? styles.presentPill : styles.absentPill,
                ]}
              >
                <Text style={styles.statusText}>
                  {item.status === 'present' ? 'Present' : 'Absent'}
                </Text>
              </View>
            </View>
          )}
        />
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={userName}
        roleLabel="Student Account"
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
  title: { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 16 },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 8 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    padding: 12,
    marginBottom: 6,
  },
  summarySubject: { color: '#ddd', fontSize: 14, flex: 1 },
  summaryPct: { fontWeight: '700', fontSize: 14 },
  pctOk: { color: '#4ade80' },
  pctLow: { color: '#ff6b6b' },
  entryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomColor: '#2a2d35',
    borderBottomWidth: 1,
  },
  entryDate: { color: '#888', fontSize: 12 },
  entrySubject: { color: '#fff', fontSize: 14, marginTop: 2 },
  statusPill: { borderRadius: 20, paddingVertical: 5, paddingHorizontal: 12 },
  presentPill: { backgroundColor: '#1d3d2b' },
  absentPill: { backgroundColor: '#4a1f1f' },
  statusText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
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
