// screens/StudentResultsScreen.js
//
// Student view of published exam results. Filtered by student_id = auth.uid()
// and is_published = true. Groups results by session.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

export default function StudentResultsScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  // Hardware back on tab screens navigates to Home, not back in stack
  useEffect(() => {
    const backAction = () => {
      navigation.navigate('StudentHome');
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  const [resultsBySession, setResultsBySession] = useState({});
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);

  useEffect(() => {
    loadResults();
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: 'Exam Results',
      headerLeft: () => null,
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

  async function loadResults() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const prof = await safeQuery(
          supabase.from('profiles').select('full_name').eq('id', user.id).single()
        );
        if (prof) setUserName(prof.full_name || '');
      }

      // 1. Fetch all published results for current student, joined with session info
      const resultRows = await safeQuery(
        supabase
          .from('results')
          .select('marks, grade, subject_code, session_id, sessions(year, term)')
          .eq('is_published', true)
      );

      if (!resultRows || resultRows.length === 0) {
        setSessions([]);
        setResultsBySession({});
        setLoading(false);
        return;
      }

      // 2. Fetch syllabus mappings to translate subject_code -> subject_name
      const sessionIds = [...new Set(resultRows.map((r) => r.session_id))];
      const syllabusRows = await safeQuery(
        supabase
          .from('syllabus')
          .select('session_id, subject_code, subject_name')
          .in('session_id', sessionIds)
      );

      // Create a dictionary for quick O(1) translation
      const subjectNameMap = {};
      (syllabusRows || []).forEach((s) => {
        subjectNameMap[`${s.session_id}|${s.subject_code}`] = s.subject_name;
      });

      // 3. Group results by session
      const grouped = {};
      const uniqueSessions = [];
      const sessionTracker = new Set();

      resultRows.forEach((r) => {
        const sId = r.session_id;
        const subject_name = subjectNameMap[`${sId}|${r.subject_code}`] || r.subject_code;

        if (!grouped[sId]) {
          grouped[sId] = [];
        }
        grouped[sId].push({
          subject_code: r.subject_code,
          subject_name,
          marks: r.marks,
          grade: r.grade || 'N/A',
        });

        if (!sessionTracker.has(sId)) {
          sessionTracker.add(sId);
          uniqueSessions.push({
            id: sId,
            year: r.sessions?.year,
            term: r.sessions?.term,
            label: `${r.sessions?.term} ${r.sessions?.year}`,
          });
        }
      });

      // Sort sessions descending (latest year and term first)
      uniqueSessions.sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        // Autumn > Spring > Summer order
        const termOrder = { Autumn: 3, Spring: 2, Summer: 1 };
        return termOrder[b.term] - termOrder[a.term];
      });

      setSessions(uniqueSessions);
      setResultsBySession(grouped);
      if (uniqueSessions.length > 0) {
        setSelectedSessionId(uniqueSessions[0].id);
      }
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

  const activeResults = selectedSessionId ? resultsBySession[selectedSessionId] || [] : [];

  return (
    <View style={{ flex: 1, backgroundColor: '#0f1115' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 100 }}>
        <Text style={styles.title}>My Exam Results</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {sessions.length === 0 ? (
          <Text style={styles.emptyText}>No results published yet.</Text>
        ) : (
          <>
            {/* Session Selector */}
            <View style={styles.pillRow}>
              {sessions.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.pill, selectedSessionId === s.id && styles.pillActive]}
                  onPress={() => setSelectedSessionId(s.id)}
                >
                  <Text style={[styles.pillText, selectedSessionId === s.id && styles.pillTextActive]}>
                    {s.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Results List */}
            {activeResults.length === 0 ? (
              <Text style={styles.emptyText}>No results for this session.</Text>
            ) : (
              activeResults.map((item) => (
                <View key={item.subject_code} style={styles.resultCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subjectCode}>{item.subject_code}</Text>
                    <Text style={styles.subjectName}>{item.subject_name}</Text>
                  </View>
                  <View style={styles.scoreContainer}>
                    <Text style={styles.marksText}>{item.marks} / 100</Text>
                    <View style={styles.gradeBadge}>
                      <Text style={styles.gradeText}>{item.grade}</Text>
                    </View>
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* 5. Bottom Tab Navigation Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentHome')}>
          <Text style={styles.tabIcon}>🏠</Text>
          <Text style={styles.tabLabel}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentProfile')}>
          <Text style={styles.tabIcon}>👤</Text>
          <Text style={styles.tabLabel}>Profile</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabItem, styles.tabItemActive]}>
          <Text style={styles.tabIcon}>📝</Text>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Academics</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentAlerts')}>
          <Text style={styles.tabIcon}>🔔</Text>
          <Text style={styles.tabLabel}>Alerts</Text>
        </TouchableOpacity>
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={userName}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  pill: {
    backgroundColor: '#1c1f26',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  pillActive: { backgroundColor: '#3b82f6' },
  pillText: { color: '#aaa', fontSize: 13 },
  pillTextActive: { color: '#fff', fontWeight: '600' },
  resultCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subjectCode: { color: '#3b82f6', fontWeight: '700', fontSize: 14 },
  subjectName: { color: '#ddd', fontSize: 14, marginTop: 2 },
  scoreContainer: { alignItems: 'flex-end', gap: 6 },
  marksText: { color: '#fff', fontSize: 13, fontWeight: '500' },
  gradeBadge: {
    backgroundColor: '#2a2d35',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  gradeText: { color: '#4ade80', fontSize: 12, fontWeight: '700' },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 40 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  topBar: {
    height: 60,
    backgroundColor: '#1c1f26',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2d35',
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  avatarMini: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  avatarHeaderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContainer: { flex: 1, padding: 16 },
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
