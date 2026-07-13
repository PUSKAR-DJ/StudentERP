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
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function StudentResultsScreen({ route, navigation, onBack }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }
  const [resultsBySession, setResultsBySession] = useState({});
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);

  useEffect(() => {
    loadResults();
  }, []);

  async function loadResults() {
    setLoading(true);
    setErrorMsg(null);
    try {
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
        const sInfo = r.sessions;
        const label = `${sInfo.term} ${sInfo.year}`;

        if (!sessionTracker.has(sId)) {
          sessionTracker.add(sId);
          uniqueSessions.push({ id: sId, label, year: sInfo.year, term: sInfo.term });
        }

        if (!grouped[sId]) {
          grouped[sId] = [];
        }

        grouped[sId].push({
          subject_code: r.subject_code,
          subject_name: subjectNameMap[`${sId}|${r.subject_code}`] || r.subject_code,
          marks: r.marks,
          grade: r.grade || 'N/A',
        });
      });

      // Sort sessions descending (latest first)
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
    <View style={styles.container}>
      <TouchableOpacity onPress={handleBack}>
        <Text style={styles.backLink}>{'< Back'}</Text>
      </TouchableOpacity>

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
          <FlatList
            data={activeResults}
            keyExtractor={(item) => item.subject_code}
            renderItem={({ item }) => (
              <View style={styles.resultCard}>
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
            )}
          />
        </>
      )}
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
});
