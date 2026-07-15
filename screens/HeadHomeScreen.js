// screens/HeadHomeScreen.js
//
// Head: executive read-only analytics portal. Displays aggregate statistics
// (total students, faculty, average attendance %, fee collection %) scoped by session,
// department summaries, and contains a nested directory browser.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  TextInput,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

export default function HeadHomeScreen({ route, navigation }) {
  const { fullName } = route.params || {};
  const [viewMode, setViewMode] = useState('dashboard'); // 'dashboard' | 'directory'
  const [tab, setTab] = useState('students'); // 'students' | 'faculty' (used in directory)
  const [menuVisible, setMenuVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [departments, setDepartments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);

  // Aggregated analytical stats
  const [totalStudents, setTotalStudents] = useState(0);
  const [totalFaculty, setTotalFaculty] = useState(0);
  const [avgAttendance, setAvgAttendance] = useState(0);
  const [feeCollectionPct, setFeeCollectionPct] = useState(0);
  const [deptAnalytics, setDeptAnalytics] = useState([]);

  // Directory explorer state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDeptId, setFilterDeptId] = useState(null); // null = All
  const [studentsList, setStudentsList] = useState([]);
  const [facultyList, setFacultyList] = useState([]);

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: 'Executive Dashboard',
      headerLeft: () => null,
      headerRight: () => (
        <TouchableOpacity style={styles.avatarHeaderBtn} onPress={() => setMenuVisible(true)}>
          <Text style={styles.avatarMiniText}>{(fullName || 'H').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => backHandler.remove();
  }, [navigation, fullName]);

  useEffect(() => {
    if (selectedSessionId) {
      loadAnalyticsAndDirectory();
    }
  }, [selectedSessionId]);

  async function loadLookups() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [deptRows, sessRows] = await Promise.all([
        safeQuery(supabase.from('departments').select('id, name, code')),
        safeQuery(supabase.from('sessions').select('id, year, term, is_current').order('year', { ascending: false })),
      ]);

      setDepartments(deptRows || []);
      setSessions(sessRows || []);

      const current = (sessRows || []).find((s) => s.is_current) || sessRows?.[0];
      if (current) {
        setSelectedSessionId(current.id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load metadata.');
      setLoading(false);
    }
  }

  async function loadAnalyticsAndDirectory() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Fetch directories and faculty
      const [studentSessionRows, facultyDeptRows, attendanceRows, resultsRows, feeRows, profileRows] = await Promise.all([
        safeQuery(supabase.from('student_sessions').select('student_id, roll_no, department_id').eq('session_id', selectedSessionId)),
        safeQuery(supabase.from('faculty_departments').select('faculty_id, department_id')),
        safeQuery(supabase.from('attendance').select('student_id, status').eq('session_id', selectedSessionId)),
        safeQuery(supabase.from('results').select('student_id, marks, is_published').eq('session_id', selectedSessionId).eq('is_published', true)),
        safeQuery(supabase.from('fees').select('student_id, amount_due, amount_paid').eq('session_id', selectedSessionId)),
        safeQuery(supabase.from('profiles').select('id, full_name')),
      ]);

      const nameMap = Object.fromEntries((profileRows || []).map((p) => [p.id, p.full_name]));

      // 2. Format students directory list
      const formattedStudents = (studentSessionRows || []).map((s) => ({
        student_id: s.student_id,
        roll_no: s.roll_no,
        department_id: s.department_id,
        full_name: nameMap[s.student_id] || 'Unknown Student',
      }));
      setStudentsList(formattedStudents);

      // 3. Format faculty directory list
      const facultyByPerson = {};
      (facultyDeptRows || []).forEach((row) => {
        if (!facultyByPerson[row.faculty_id]) {
          facultyByPerson[row.faculty_id] = {
            faculty_id: row.faculty_id,
            full_name: nameMap[row.faculty_id] || 'Unknown Faculty',
            department_ids: [],
          };
        }
        facultyByPerson[row.faculty_id].department_ids.push(row.department_id);
      });
      const formattedFaculty = Object.values(facultyByPerson);
      setFacultyList(formattedFaculty);

      // 4. Compute executive dashboard statistics
      const totalStuds = formattedStudents.length;
      const totalFac = formattedFaculty.length;
      setTotalStudents(totalStuds);
      setTotalFaculty(totalFac);

      // Attendance average computation
      const totalAttRecords = (attendanceRows || []).length;
      const presentCount = (attendanceRows || []).filter((r) => r.status === 'present').length;
      const attAvg = totalAttRecords > 0 ? Math.round((presentCount / totalAttRecords) * 100) : 0;
      setAvgAttendance(attAvg);

      // Fee collection average computation
      let totalDueSum = 0;
      let totalPaidSum = 0;
      (feeRows || []).forEach((f) => {
        totalDueSum += parseFloat(f.amount_due) || 0;
        totalPaidSum += parseFloat(f.amount_paid) || 0;
      });
      const feeCollectedPct = totalDueSum > 0 ? Math.round((totalPaidSum / totalDueSum) * 100) : 0;
      setFeeCollectionPct(feeCollectedPct);

      // 5. Compute Department Breakdown
      const deptBreakdowns = departments.map((dept) => {
        // Filter students in this department
        const deptStudIds = new Set(
          formattedStudents.filter((s) => s.department_id === dept.id).map((s) => s.student_id)
        );

        // Attendance % by department
        const deptAtt = (attendanceRows || []).filter((a) => deptStudIds.has(a.student_id));
        const deptAttTotal = deptAtt.length;
        const deptAttPresent = deptAtt.filter((a) => a.status === 'present').length;
        const deptAttAvg = deptAttTotal > 0 ? Math.round((deptAttPresent / deptAttTotal) * 100) : 0;

        // Grade average by department
        const deptGrades = (resultsRows || []).filter((r) => deptStudIds.has(r.student_id));
        const deptGradesCount = deptGrades.length;
        const deptGradesSum = deptGrades.reduce((sum, r) => sum + (parseFloat(r.marks) || 0), 0);
        const deptGradesAvg = deptGradesCount > 0 ? Math.round(deptGradesSum / deptGradesCount) : 0;

        // Fees by department
        const deptFees = (feeRows || []).filter((f) => deptStudIds.has(f.student_id));
        let deptOutstanding = 0;
        deptFees.forEach((f) => {
          const due = parseFloat(f.amount_due) || 0;
          const paid = parseFloat(f.amount_paid) || 0;
          deptOutstanding += (due - paid);
        });

        return {
          id: dept.id,
          code: dept.code,
          name: dept.name,
          studentCount: deptStudIds.size,
          avgAttendance: deptAttAvg,
          avgMarks: deptGradesAvg,
          outstandingFees: deptOutstanding.toFixed(2),
        };
      });

      setDeptAnalytics(deptBreakdowns);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }

  // Directory search filters
  const filteredStudents = filterDeptId
    ? studentsList.filter((s) => s.department_id === filterDeptId)
    : studentsList;

  const searchedStudents = searchQuery.trim()
    ? filteredStudents.filter((s) => s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || s.roll_no.toLowerCase().includes(searchQuery.toLowerCase()))
    : filteredStudents;

  const filteredFaculty = filterDeptId
    ? facultyList.filter((f) => f.department_ids.includes(filterDeptId))
    : facultyList;

  const searchedFaculty = searchQuery.trim()
    ? filteredFaculty.filter((f) => f.full_name.toLowerCase().includes(searchQuery.toLowerCase()))
    : filteredFaculty;

  function getDeptCode(id) {
    return departments.find((d) => d.id === id)?.code || '?';
  }

  if (loading && sessions.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <>
      <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hi, {fullName}</Text>
          <Text style={styles.roleSub}>Institution Head</Text>
        </View>
        <TouchableOpacity
          style={styles.modeBtn}
          onPress={() => setViewMode(viewMode === 'dashboard' ? 'directory' : 'dashboard')}
        >
          <Text style={styles.modeBtnText}>
            {viewMode === 'dashboard' ? '🗂️ Directory' : '📊 Dashboard'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Session Pill Filter */}
      <Text style={styles.label}>Select Academic Session</Text>
      <View style={{ height: 40, marginBottom: 14 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.sessionRow}>
            {sessions.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.sessionPill, selectedSessionId === s.id && styles.sessionPillActive]}
                onPress={() => setSelectedSessionId(s.id)}
              >
                <Text style={[styles.sessionPillText, selectedSessionId === s.id && styles.sessionPillTextActive]}>
                  {s.term} {s.year}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator size="medium" color="#3b82f6" style={{ marginTop: 20 }} />
      ) : errorMsg ? (
        <Text style={styles.error}>{errorMsg}</Text>
      ) : viewMode === 'dashboard' ? (
        // DASHBOARD VIEW
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Summary Grid */}
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Students</Text>
              <Text style={styles.statNum}>{totalStudents}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Assigned Faculty</Text>
              <Text style={styles.statNum}>{totalFaculty}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Avg Attendance</Text>
              <Text style={[styles.statNum, { color: '#4ade80' }]}>{avgAttendance}%</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Fees Collected</Text>
              <Text style={[styles.statNum, { color: '#60a5fa' }]}>{feeCollectionPct}%</Text>
            </View>
          </View>

          {/* Department breakdown report card */}
          <Text style={styles.sectionTitle}>Department Performance</Text>
          {deptAnalytics.map((dept) => (
            <View key={dept.id} style={styles.deptAnalyticsCard}>
              <View style={styles.deptHeaderRow}>
                <Text style={styles.deptCode}>{dept.code}</Text>
                <Text style={styles.deptFullName} numberOfLines={1}>{dept.name}</Text>
              </View>

              <View style={styles.gridStats}>
                <View style={styles.miniStat}>
                  <Text style={styles.miniLabel}>Students</Text>
                  <Text style={styles.miniVal}>{dept.studentCount}</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={styles.miniLabel}>Attendance</Text>
                  <Text style={[styles.miniVal, { color: '#4ade80' }]}>{dept.avgAttendance}%</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={styles.miniLabel}>Marks Avg</Text>
                  <Text style={[styles.miniVal, { color: '#f59e0b' }]}>{dept.avgMarks || 'N/A'}</Text>
                </View>
                <View style={styles.miniStat}>
                  <Text style={styles.miniLabel}>Unpaid Fees</Text>
                  <Text style={[styles.miniVal, { color: '#ff6b6b' }]}>₹{dept.outstandingFees}</Text>
                </View>
              </View>
            </View>
          ))}
          <View style={{ height: 20 }} />
        </ScrollView>
      ) : (
        // DIRECTORY BROWSER VIEW
        <View style={{ flex: 1 }}>
          {/* Tab Selection */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tab, tab === 'students' && styles.tabActive]}
              onPress={() => { setTab('students'); setSearchQuery(''); }}
            >
              <Text style={[styles.tabText, tab === 'students' && styles.tabTextActive]}>Students List</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, tab === 'faculty' && styles.tabActive]}
              onPress={() => { setTab('faculty'); setSearchQuery(''); }}
            >
              <Text style={[styles.tabText, tab === 'faculty' && styles.tabTextActive]}>Faculty List</Text>
            </TouchableOpacity>
          </View>

          {/* Department filter pills */}
          <View style={styles.pillContainer}>
            <TouchableOpacity
              style={[styles.pill, filterDeptId === null && styles.pillActive]}
              onPress={() => setFilterDeptId(null)}
            >
              <Text style={[styles.pillText, filterDeptId === null && styles.pillTextActive]}>All</Text>
            </TouchableOpacity>
            {departments.map((d) => (
              <TouchableOpacity
                key={d.id}
                style={[styles.pill, filterDeptId === d.id && styles.pillActive]}
                onPress={() => setFilterDeptId(d.id)}
              >
                <Text style={[styles.pillText, filterDeptId === d.id && styles.pillTextActive]}>
                  {d.code}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Text Input Search */}
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={tab === 'students' ? "Search student by name or roll number…" : "Search faculty by name…"}
            placeholderTextColor="#666"
            autoCapitalize="none"
          />

          {tab === 'students' ? (
            <FlatList
              data={searchedStudents}
              keyExtractor={(item) => item.student_id}
              ListEmptyComponent={<Text style={styles.emptyText}>No students matched the criteria.</Text>}
              renderItem={({ item }) => (
                <View style={styles.row}>
                  <Text style={styles.rowName}>{item.full_name}</Text>
                  <Text style={styles.rowMeta}>
                    {item.roll_no} · {getDeptCode(item.department_id)}
                  </Text>
                </View>
              )}
            />
          ) : (
            <FlatList
              data={searchedFaculty}
              keyExtractor={(item) => item.faculty_id}
              ListEmptyComponent={<Text style={styles.emptyText}>No faculty matched the criteria.</Text>}
              renderItem={({ item }) => (
                <View style={styles.row}>
                  <Text style={styles.rowName}>{item.full_name}</Text>
                  <Text style={styles.rowMeta}>
                    {item.department_ids.map(getDeptCode).join(', ') || 'N/A'}
                  </Text>
                </View>
              )}
            />
          )}
        </View>
      )}

      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={fullName}
        roleLabel="Institution Head"
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  greeting: { fontSize: 20, fontWeight: '700', color: '#fff' },
  roleSub: { color: '#3b82f6', fontSize: 12, fontWeight: '600' },
  modeBtn: { backgroundColor: '#1c1f26', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  modeBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  label: { color: '#888', fontSize: 11, marginBottom: 6 },
  sessionRow: { flexDirection: 'row', gap: 6 },
  sessionPill: { backgroundColor: '#1c1f26', borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12, height: 32 },
  sessionPillActive: { backgroundColor: '#3b82f6' },
  sessionPillText: { color: '#aaa', fontSize: 12 },
  sessionPillTextActive: { color: '#fff', fontWeight: '600' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  statBox: { backgroundColor: '#1c1f26', borderRadius: 10, flex: 1, minWidth: '45%', padding: 14 },
  statLabel: { color: '#888', fontSize: 11 },
  statNum: { color: '#fff', fontSize: 20, fontWeight: '700', marginTop: 4 },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 12 },
  deptAnalyticsCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 10 },
  deptHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: '#2a2d35', paddingBottom: 8, marginBottom: 8 },
  deptCode: { color: '#3b82f6', fontWeight: '700', fontSize: 14 },
  deptFullName: { color: '#aaa', fontSize: 12, flex: 1 },
  gridStats: { flexDirection: 'row', justifyContent: 'space-between' },
  miniStat: { alignItems: 'center', flex: 1 },
  miniLabel: { color: '#666', fontSize: 9 },
  miniVal: { color: '#ddd', fontSize: 12, fontWeight: '600', marginTop: 2 },
  tabRow: { flexDirection: 'row', marginBottom: 12, gap: 8 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: '#1c1f26', borderRadius: 8 },
  tabActive: { backgroundColor: '#3b82f6' },
  tabText: { color: '#aaa', fontWeight: '600', fontSize: 13 },
  tabTextActive: { color: '#fff' },
  pillContainer: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  pill: { backgroundColor: '#1c1f26', borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12, marginRight: 6, marginBottom: 6 },
  pillActive: { backgroundColor: '#3b82f6' },
  pillText: { color: '#aaa', fontSize: 12 },
  pillTextActive: { color: '#fff', fontWeight: '600' },
  searchInput: { backgroundColor: '#1c1f26', color: '#fff', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#1c1f26', borderRadius: 8, padding: 12, marginBottom: 6 },
  rowName: { color: '#fff', fontSize: 13, fontWeight: '600' },
  rowMeta: { color: '#888', fontSize: 11 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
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
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
});
