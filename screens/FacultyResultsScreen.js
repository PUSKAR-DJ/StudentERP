// screens/FacultyResultsScreen.js
//
// Read-only dashboard for faculty to view student results by subject code.
// Scoped to faculty's department + session.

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

export default function FacultyResultsScreen({ route, navigation }) {
  const departmentId = route?.params?.departmentId;
  const sessionId = route?.params?.sessionId;

  const [step, setStep] = useState('subjects'); // 'subjects' | 'results'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [studentResults, setStudentResults] = useState([]);
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  // Hardware back: step backward through internal steps, then navigate.goBack()
  useEffect(() => {
    const backAction = () => {
      if (step === 'results') {
        setStep('subjects');
        setSelectedSubject(null);
        return true;
      }
      navigation.goBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [step, navigation]);

  useEffect(() => {
    loadSubjects();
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

  async function loadSubjects() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await safeQuery(
        supabase
          .from('syllabus')
          .select('subject_code, subject_name')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .order('subject_code')
      );
      setSubjects(rows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load subjects.');
    } finally {
      setLoading(false);
    }
  }

  async function openSubjectResults(subj) {
    setSelectedSubject(subj);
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
      let studentNames = {};
      let resultsMap = {};

      if (studentIds.length > 0) {
        const profileRows = await safeQuery(
          supabase.from('profiles').select('id, full_name').in('id', studentIds)
        );
        studentNames = Object.fromEntries(profileRows.map((p) => [p.id, p.full_name]));

        const resultRows = await safeQuery(
          supabase
            .from('results')
            .select('student_id, marks, grade, is_published')
            .eq('session_id', sessionId)
            .eq('subject_code', subj.subject_code)
            .in('student_id', studentIds)
        );

        resultsMap = Object.fromEntries(
          (resultRows || []).map((res) => [
            res.student_id,
            { marks: res.marks, grade: res.grade || 'N/A', is_published: res.is_published },
          ])
        );
      }

      const merged = (studentSessionRows || []).map((row) => {
        const result = resultsMap[row.student_id];
        return {
          student_id: row.student_id,
          roll_no: row.roll_no,
          full_name: studentNames[row.student_id] || 'Unknown Student',
          marks: result ? result.marks : 'Not Entered',
          grade: result ? result.grade : 'N/A',
          is_published: result ? result.is_published : false,
        };
      });

      setStudentResults(merged);
      setStep('results');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load results.');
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
        <Text style={styles.title}>Student Results</Text>
        {selectedSubject && (
          <Text style={styles.subtitle}>
            {selectedSubject.subject_name} ({selectedSubject.subject_code})
          </Text>
        )}

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {step === 'subjects' && (
          <FlatList
            data={subjects}
            keyExtractor={(item) => item.subject_code}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No subjects published in this session's syllabus.</Text>
            }
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.itemCard} onPress={() => openSubjectResults(item)}>
                <Text style={styles.cardHeader}>{item.subject_code}</Text>
                <Text style={styles.cardDetail}>{item.subject_name}</Text>
              </TouchableOpacity>
            )}
          />
        )}

        {step === 'results' && (
          <FlatList
            data={studentResults}
            keyExtractor={(item) => item.student_id}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No students enrolled in this session.</Text>
            }
            renderItem={({ item }) => (
              <View style={styles.studentRow}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.studentName}>{item.full_name}</Text>
                    {!item.is_published && item.marks !== 'Not Entered' && (
                      <View style={styles.draftBadge}>
                        <Text style={styles.draftBadgeText}>Draft</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.studentRoll}>{item.roll_no}</Text>
                </View>
                <View style={styles.scoreContainer}>
                  <Text style={styles.marksText}>{item.marks}</Text>
                  <View style={styles.gradeBadge}>
                    <Text style={styles.gradeText}>{item.grade}</Text>
                  </View>
                </View>
              </View>
            )}
          />
        )}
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  subtitle: { color: '#888', fontSize: 13, marginBottom: 16 },
  itemCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    marginBottom: 10,
  },
  cardHeader: { color: '#3b82f6', fontSize: 15, fontWeight: '700' },
  cardDetail: { color: '#ddd', fontSize: 13, marginTop: 4 },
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
  scoreContainer: { alignItems: 'flex-end', gap: 6 },
  marksText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  gradeBadge: {
    backgroundColor: '#2a2d35',
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  gradeText: { color: '#4ade80', fontSize: 11, fontWeight: '700' },
  draftBadge: { backgroundColor: '#4a3f1f', borderRadius: 4, paddingVertical: 1, paddingHorizontal: 6 },
  draftBadgeText: { color: '#f59e0b', fontSize: 9, fontWeight: '700' },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 40 },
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
