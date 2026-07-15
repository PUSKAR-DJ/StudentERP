// screens/FacultyRoutineScreen.js
//
// Faculty CRUD for weekly class schedule (routines) scoped to one
// department + session. Day-of-week tabs, period list per day,
// add/edit/delete individual periods.
//
// RLS (routines_write_faculty_admin) already restricts writes to
// departments the caller is assigned to.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

const DAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
];

export default function FacultyRoutineScreen({ route, navigation }) {
  const userId = route?.params?.userId;
  const departmentId = route?.params?.departmentId;
  const sessionId = route?.params?.sessionId;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  const [selectedDay, setSelectedDay] = useState(todaySchemaWeekday());
  const [periods, setPeriods] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // Form state
  const [editingId, setEditingId] = useState(null);
  const [periodNumber, setPeriodNumber] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [selectedSubjectCode, setSelectedSubjectCode] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  function todaySchemaWeekday() {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 7 : jsDay;
  }

  // Hardware back exits this screen (no internal steps)
  useEffect(() => {
    const backAction = () => { navigation.goBack(); return true; };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    loadData();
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

  async function loadData() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [routineRows, syllabusRows] = await Promise.all([
        safeQuery(
          supabase
            .from('routines')
            .select('id, day_of_week, period_number, start_time, end_time, subject_code, faculty_id')
            .eq('department_id', departmentId)
            .eq('session_id', sessionId)
            .order('period_number')
        ),
        safeQuery(
          supabase
            .from('syllabus')
            .select('subject_code, subject_name')
            .eq('department_id', departmentId)
            .eq('session_id', sessionId)
            .order('subject_code')
        ),
      ]);
      setPeriods(routineRows || []);
      setSubjects(syllabusRows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load routine data.');
    } finally {
      setLoading(false);
    }
  }

  const dayPeriods = periods
    .filter((p) => p.day_of_week === selectedDay)
    .sort((a, b) => a.period_number - b.period_number);

  function subjectNameFor(code) {
    const found = subjects.find((s) => s.subject_code === code);
    return found ? found.subject_name : code;
  }

  function resetForm() {
    setEditingId(null);
    setPeriodNumber('');
    setStartTime('');
    setEndTime('');
    setSelectedSubjectCode(null);
    setShowForm(false);
  }

  function startAdd() {
    resetForm();
    // Pre-fill period number as next in sequence for this day
    const maxPeriod = dayPeriods.reduce((max, p) => Math.max(max, p.period_number), 0);
    setPeriodNumber(String(maxPeriod + 1));
    setShowForm(true);
  }

  function startEdit(item) {
    setEditingId(item.id);
    setPeriodNumber(String(item.period_number));
    setStartTime(item.start_time || '');
    setEndTime(item.end_time || '');
    setSelectedSubjectCode(item.subject_code);
    setShowForm(true);
  }

  async function handleSave() {
    setErrorMsg(null);

    const pNum = parseInt(periodNumber, 10);
    if (!pNum || pNum < 1) {
      setErrorMsg('Period number must be a positive integer.');
      return;
    }
    if (!startTime.trim() || !endTime.trim()) {
      setErrorMsg('Start time and end time are required (e.g. 09:00).');
      return;
    }
    if (!selectedSubjectCode) {
      setErrorMsg('Select a subject. Add subjects in Syllabus first if the list is empty.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await safeQuery(
          supabase
            .from('routines')
            .update({
              period_number: pNum,
              start_time: startTime.trim(),
              end_time: endTime.trim(),
              subject_code: selectedSubjectCode,
              faculty_id: userId,
              updated_by: userId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', editingId)
        );
      } else {
        await safeQuery(
          supabase.from('routines').insert({
            department_id: departmentId,
            session_id: sessionId,
            day_of_week: selectedDay,
            period_number: pNum,
            start_time: startTime.trim(),
            end_time: endTime.trim(),
            subject_code: selectedSubjectCode,
            faculty_id: userId,
            updated_by: userId,
          })
        );
      }

      resetForm();
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save period.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(item) {
    Alert.alert(
      'Delete Period',
      `Remove Period ${item.period_number} (${subjectNameFor(item.subject_code)}) from ${DAYS.find((d) => d.value === selectedDay)?.label}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deletePeriod(item.id) },
      ]
    );
  }

  async function deletePeriod(id) {
    setErrorMsg(null);
    try {
      await safeQuery(supabase.from('routines').delete().eq('id', id));
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete period.');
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
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <Text style={styles.title}>Manage Routine</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {/* Day picker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dayScroll}>
          <View style={styles.dayRow}>
            {DAYS.map((d) => (
              <TouchableOpacity
                key={d.value}
                style={[styles.dayPill, selectedDay === d.value && styles.dayPillActive]}
                onPress={() => { setSelectedDay(d.value); resetForm(); }}
              >
                <Text style={[styles.dayText, selectedDay === d.value && styles.dayTextActive]}>
                  {d.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {showForm ? (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingId ? 'Edit Period' : 'Add Period'}</Text>

            <Text style={styles.label}>Period Number</Text>
            <TextInput
              style={styles.input}
              value={periodNumber}
              onChangeText={setPeriodNumber}
              keyboardType="numeric"
              placeholder="1"
              placeholderTextColor="#666"
            />

            <View style={styles.timeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Start Time</Text>
                <TextInput
                  style={styles.input}
                  value={startTime}
                  onChangeText={setStartTime}
                  placeholder="09:00"
                  placeholderTextColor="#666"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>End Time</Text>
                <TextInput
                  style={styles.input}
                  value={endTime}
                  onChangeText={setEndTime}
                  placeholder="09:50"
                  placeholderTextColor="#666"
                />
              </View>
            </View>

            <Text style={styles.label}>Subject</Text>
            {subjects.length === 0 ? (
              <Text style={styles.hintText}>No subjects in syllabus. Add them first.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.pillRow}>
                  {subjects.map((s) => (
                    <TouchableOpacity
                      key={s.subject_code}
                      style={[
                        styles.subjectPill,
                        selectedSubjectCode === s.subject_code && styles.subjectPillActive,
                      ]}
                      onPress={() => setSelectedSubjectCode(s.subject_code)}
                    >
                      <Text
                        style={[
                          styles.subjectPillText,
                          selectedSubjectCode === s.subject_code && styles.subjectPillTextActive,
                        ]}
                      >
                        {s.subject_code}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            )}

            <View style={styles.formButtonRow}>
              <TouchableOpacity style={styles.cancelButton} onPress={resetForm}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, saving && styles.buttonDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>{editingId ? 'Update' : 'Add'}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.addButton} onPress={startAdd}>
            <Text style={styles.addButtonText}>+ Add Period</Text>
          </TouchableOpacity>
        )}

        <FlatList
          data={dayPeriods}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No periods scheduled for {DAYS.find((d) => d.value === selectedDay)?.label}.
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.periodCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.periodNumber}>Period {item.period_number}</Text>
                <Text style={styles.periodSubject}>{subjectNameFor(item.subject_code)}</Text>
                <Text style={styles.periodTime}>
                  {item.start_time} – {item.end_time}
                </Text>
              </View>
              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.editPill} onPress={() => startEdit(item)}>
                  <Text style={styles.editPillText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.deletePill} onPress={() => confirmDelete(item)}>
                  <Text style={styles.deletePillText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
        </View>
      </KeyboardAvoidingView>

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
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 12 },
  dayScroll: { marginBottom: 16, flexGrow: 0 },
  dayRow: { flexDirection: 'row', gap: 6 },
  dayPill: {
    backgroundColor: '#1c1f26',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  dayPillActive: { backgroundColor: '#3b82f6' },
  dayText: { color: '#aaa', fontWeight: '600', fontSize: 13 },
  dayTextActive: { color: '#fff' },
  label: { color: '#888', fontSize: 12, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  timeRow: { flexDirection: 'row', gap: 10 },
  pillRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  subjectPill: {
    backgroundColor: '#0f1115',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  subjectPillActive: { backgroundColor: '#3b82f6' },
  subjectPillText: { color: '#aaa', fontSize: 13 },
  subjectPillTextActive: { color: '#fff', fontWeight: '600' },
  hintText: { color: '#666', fontSize: 12, fontStyle: 'italic', marginTop: 4 },
  formCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
  },
  formTitle: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  formButtonRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14, gap: 10 },
  cancelButton: {
    backgroundColor: '#2a2d35',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  cancelButtonText: { color: '#aaa', fontWeight: '600' },
  saveButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  saveButtonText: { color: '#fff', fontWeight: '600' },
  buttonDisabled: { opacity: 0.5 },
  addButton: {
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#3b82f6',
    borderStyle: 'dashed',
  },
  addButtonText: { color: '#3b82f6', fontWeight: '600' },
  periodCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  periodNumber: { color: '#3b82f6', fontWeight: '700', fontSize: 14 },
  periodSubject: { color: '#ddd', fontSize: 14, marginTop: 2 },
  periodTime: { color: '#888', fontSize: 12, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 6 },
  editPill: {
    backgroundColor: '#2a2d35',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  editPillText: { color: '#3b82f6', fontSize: 12, fontWeight: '600' },
  deletePill: {
    backgroundColor: '#3a1f1f',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  deletePillText: { color: '#ff6b6b', fontSize: 12, fontWeight: '600' },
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
