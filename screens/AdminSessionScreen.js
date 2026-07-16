// screens/AdminSessionScreen.js
//
// Admin CRUD for academic sessions. Supports creating new sessions,
// editing existing ones, toggling is_current (only one can be current
// at a time), and deleting sessions.
//
// RLS (sessions_write_admin_only) restricts writes to admin.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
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

const TERMS = ['Autumn', 'Spring'];

export default function AdminSessionScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [menuVisible, setMenuVisible] = useState(false);

  // Hardware back
  useEffect(() => {
    const backAction = () => { navigation.goBack(); return true; };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>A</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const [editingId, setEditingId] = useState(null);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [term, setTerm] = useState('Autumn');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    loadSessions();
  }, []);

  async function loadSessions() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await safeQuery(
        supabase
          .from('sessions')
          .select('id, year, term, is_current, start_date, end_date')
          .order('year', { ascending: false })
      );
      setSessions(rows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load sessions.');
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setYear(String(new Date().getFullYear()));
    setTerm('Autumn');
    setStartDate('');
    setEndDate('');
    setShowForm(false);
  }

  function startAdd() {
    resetForm();
    setShowForm(true);
  }

  function startEdit(item) {
    setEditingId(item.id);
    setYear(String(item.year));
    setTerm(item.term);
    setStartDate(item.start_date || '');
    setEndDate(item.end_date || '');
    setShowForm(true);
  }

  async function handleSave() {
    setErrorMsg(null);
    const yearNum = parseInt(year, 10);
    if (!yearNum || yearNum < 2000 || yearNum > 2100) {
      setErrorMsg('Enter a valid year (2000–2100).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        year: yearNum,
        term,
        start_date: startDate.trim() || null,
        end_date: endDate.trim() || null,
      };

      if (editingId) {
        await safeQuery(
          supabase.from('sessions').update(payload).eq('id', editingId)
        );
      } else {
        // Use server RPC to create session atomically and with admin check
        const { data, error } = await supabase.rpc('create_session', {
          _year: payload.year,
          _term: payload.term,
          _start_date: payload.start_date,
          _end_date: payload.end_date,
        });
        if (error) throw error;
      }
      resetForm();
      await loadSessions();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save session.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleCurrent(item) {
    setErrorMsg(null);
    try {
      if (item.is_current) {
        // Un-mark current locally
        await safeQuery(
          supabase.from('sessions').update({ is_current: false }).eq('id', item.id)
        );
      } else {
        // Set current session via RPC (server will unmark others)
        await safeQuery(supabase.rpc('set_current_session', { _session_id: item.id }));
      }
      await loadSessions();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update current session.');
    }
  }

  function confirmDelete(item) {
    Alert.alert(
      'Delete Session',
      `Delete "${item.term} ${item.year}"? This will fail if data (syllabus, students, etc.) references it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteSession(item.id) },
      ]
    );
  }

  async function deleteSession(id) {
    setErrorMsg(null);
    try {
      await safeQuery(supabase.from('sessions').delete().eq('id', id));
      await loadSessions();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete. Remove referencing data first.');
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
          <Text style={styles.title}>Manage Sessions</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {showForm ? (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingId ? 'Edit Session' : 'Add Session'}</Text>

            <Text style={styles.label}>Year</Text>
            <TextInput
              style={styles.input}
              value={year}
              onChangeText={setYear}
              keyboardType="numeric"
              placeholder="2026"
              placeholderTextColor="#666"
            />

            <Text style={styles.label}>Term</Text>
            <View style={styles.pillRow}>
              {TERMS.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.pill, term === t && styles.pillActive]}
                  onPress={() => setTerm(t)}
                >
                  <Text style={[styles.pillText, term === t && styles.pillTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Start Date (optional, YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="2026-07-01"
              placeholderTextColor="#666"
            />

            <Text style={styles.label}>End Date (optional, YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={endDate}
              onChangeText={setEndDate}
              placeholder="2026-12-15"
              placeholderTextColor="#666"
            />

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
            <Text style={styles.addButtonText}>+ Add Session</Text>
          </TouchableOpacity>
        )}

        <FlatList
          data={sessions}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={<Text style={styles.emptyText}>No sessions created yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.itemCard}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.itemTitle}>{item.term} {item.year}</Text>
                  {item.is_current && (
                    <View style={styles.currentBadge}>
                      <Text style={styles.currentBadgeText}>Current</Text>
                    </View>
                  )}
                </View>
                {(item.start_date || item.end_date) && (
                  <Text style={styles.itemDate}>
                    {item.start_date || '?'} → {item.end_date || '?'}
                  </Text>
                )}
              </View>
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.currentPill, item.is_current && styles.currentPillActive]}
                  onPress={() => toggleCurrent(item)}
                >
                  <Text style={styles.currentPillText}>
                    {item.is_current ? '★' : '☆'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.editPill} onPress={() => startEdit(item)}>
                  <Text style={styles.editPillText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.deletePill} onPress={() => confirmDelete(item)}>
                  <Text style={styles.deletePillText}>Del</Text>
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
        userName="Admin"
        roleLabel="Admin Account"
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  label: { color: '#888', fontSize: 12, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#0f1115', color: '#fff', borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15,
  },
  pillRow: { flexDirection: 'row', gap: 8 },
  pill: { backgroundColor: '#0f1115', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14 },
  pillActive: { backgroundColor: '#3b82f6' },
  pillText: { color: '#aaa', fontSize: 13 },
  pillTextActive: { color: '#fff', fontWeight: '600' },
  formCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 16, marginBottom: 16 },
  formTitle: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  formButtonRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14, gap: 10 },
  cancelButton: { backgroundColor: '#2a2d35', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18 },
  cancelButtonText: { color: '#aaa', fontWeight: '600' },
  saveButton: { backgroundColor: '#3b82f6', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18 },
  saveButtonText: { color: '#fff', fontWeight: '600' },
  buttonDisabled: { opacity: 0.5 },
  addButton: {
    backgroundColor: '#1c1f26', borderRadius: 8, paddingVertical: 12, alignItems: 'center',
    marginBottom: 16, borderWidth: 1, borderColor: '#3b82f6', borderStyle: 'dashed',
  },
  addButtonText: { color: '#3b82f6', fontWeight: '600' },
  itemCard: {
    backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center',
  },
  itemTitle: { color: '#fff', fontWeight: '700', fontSize: 15 },
  itemDate: { color: '#888', fontSize: 12, marginTop: 2 },
  currentBadge: { backgroundColor: '#1d3d2b', borderRadius: 6, paddingVertical: 2, paddingHorizontal: 8 },
  currentBadgeText: { color: '#4ade80', fontSize: 11, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 6 },
  currentPill: { backgroundColor: '#2a2d35', borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  currentPillActive: { backgroundColor: '#1d3d2b' },
  currentPillText: { fontSize: 14 },
  editPill: { backgroundColor: '#2a2d35', borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  editPillText: { color: '#3b82f6', fontSize: 12, fontWeight: '600' },
  deletePill: { backgroundColor: '#3a1f1f', borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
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
