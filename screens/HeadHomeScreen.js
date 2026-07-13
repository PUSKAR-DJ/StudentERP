// screens/HeadHomeScreen.js
//
// Head is global-view-only per the permission matrix — no writes
// anywhere. Filter is a dropdown (implemented as pills, consistent
// with the rest of the app) over department; "All" shows everyone.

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

export default function HeadHomeScreen({ fullName }) {
  const [tab, setTab] = useState('students'); // 'students' | 'faculty'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [departments, setDepartments] = useState([]);
  const [filterDeptId, setFilterDeptId] = useState(null); // null = All

  const [students, setStudents] = useState([]);
  const [faculty, setFaculty] = useState([]);

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const deptRows = await safeQuery(supabase.from('departments').select('id, name, code'));
      setDepartments(deptRows || []);

      // student_sessions RLS (ss_select_admin_head) allows this
      // globally for head — no department filter applied at the
      // query level, filtering happens client-side via the pill so
      // switching "All" <-> a department doesn't need a re-fetch.
      const studentSessionRows = await safeQuery(
        supabase
          .from('student_sessions')
          .select('student_id, roll_no, department_id')
          .order('roll_no')
      );
      const studentIds = [...new Set(studentSessionRows.map((s) => s.student_id))];
      let studentNames = {};
      if (studentIds.length > 0) {
        const profileRows = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', studentIds)
        );
        studentNames = Object.fromEntries(profileRows.map((p) => [p.id, p.full_name]));
      }
      setStudents(
        studentSessionRows.map((s) => ({
          student_id: s.student_id,
          roll_no: s.roll_no,
          department_id: s.department_id,
          full_name: studentNames[s.student_id] || 'Unknown',
        }))
      );

      // faculty_departments RLS (fd_select_admin_head) allows this
      // globally for head.
      const facultyDeptRows = await safeQuery(
        supabase.from('faculty_departments').select('faculty_id, department_id')
      );
      const facultyIds = [...new Set(facultyDeptRows.map((f) => f.faculty_id))];
      let facultyNames = {};
      if (facultyIds.length > 0) {
        const profileRows = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', facultyIds)
        );
        facultyNames = Object.fromEntries(profileRows.map((p) => [p.id, p.full_name]));
      }
      // A faculty member can belong to multiple departments — group
      // department_ids per faculty_id so each person appears once
      // per relevant filter, not duplicated confusingly.
      const facultyByPerson = {};
      for (const row of facultyDeptRows) {
        if (!facultyByPerson[row.faculty_id]) {
          facultyByPerson[row.faculty_id] = {
            faculty_id: row.faculty_id,
            full_name: facultyNames[row.faculty_id] || 'Unknown',
            department_ids: [],
          };
        }
        facultyByPerson[row.faculty_id].department_ids.push(row.department_id);
      }
      setFaculty(Object.values(facultyByPerson));
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }

  const filteredStudents = filterDeptId
    ? students.filter((s) => s.department_id === filterDeptId)
    : students;

  const filteredFaculty = filterDeptId
    ? faculty.filter((f) => f.department_ids.includes(filterDeptId))
    : faculty;

  function deptCode(id) {
    return departments.find((d) => d.id === id)?.code || '?';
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
      <Text style={styles.greeting}>Hi, {fullName}</Text>

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'students' && styles.tabActive]}
          onPress={() => setTab('students')}
        >
          <Text style={[styles.tabText, tab === 'students' && styles.tabTextActive]}>Students</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'faculty' && styles.tabActive]}
          onPress={() => setTab('faculty')}
        >
          <Text style={[styles.tabText, tab === 'faculty' && styles.tabTextActive]}>Faculty</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Filter by Department</Text>
      <View style={styles.pillRow}>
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

      {tab === 'students' ? (
        <FlatList
          data={filteredStudents}
          keyExtractor={(item) => item.student_id}
          ListEmptyComponent={<Text style={styles.emptyText}>No students in this scope.</Text>}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Text style={styles.rowName}>{item.full_name}</Text>
              <Text style={styles.rowMeta}>
                {item.roll_no} · {deptCode(item.department_id)}
              </Text>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={filteredFaculty}
          keyExtractor={(item) => item.faculty_id}
          ListEmptyComponent={<Text style={styles.emptyText}>No faculty in this scope.</Text>}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Text style={styles.rowName}>{item.full_name}</Text>
              <Text style={styles.rowMeta}>
                {item.department_ids.map(deptCode).join(', ')}
              </Text>
            </View>
          )}
        />
      )}

      <TouchableOpacity style={styles.signOutButton} onPress={() => supabase.auth.signOut()}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  greeting: { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 16 },
  tabRow: { flexDirection: 'row', marginBottom: 16 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    marginRight: 8,
  },
  tabActive: { backgroundColor: '#3b82f6' },
  tabText: { color: '#aaa', fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  label: { color: '#888', fontSize: 12, marginBottom: 6 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  rowName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  rowMeta: { color: '#888', fontSize: 12 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  signOutButton: { alignSelf: 'center', paddingVertical: 10, marginTop: 8 },
  signOutText: { color: '#888', fontSize: 13 },
});
