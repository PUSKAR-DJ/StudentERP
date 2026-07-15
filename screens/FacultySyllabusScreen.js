// screens/FacultySyllabusScreen.js
//
// Faculty CRUD for syllabus entries scoped to one department + session.
// RLS (syllabus_write_faculty_admin) already restricts writes to
// departments the caller is assigned to — no extra guard needed here.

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

export default function FacultySyllabusScreen({ route, navigation }) {
  const userId = route?.params?.userId;
  const departmentId = route?.params?.departmentId;
  const sessionId = route?.params?.sessionId;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  // Form state for add / edit
  const [editingId, setEditingId] = useState(null);
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [contentRef, setContentRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Hardware back exits this screen (no internal steps)
  useEffect(() => {
    const backAction = () => { navigation.goBack(); return true; };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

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
          .select('id, subject_code, subject_name, content_ref')
          .eq('department_id', departmentId)
          .eq('session_id', sessionId)
          .order('subject_code')
      );
      setSubjects(rows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load syllabus.');
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setSubjectCode('');
    setSubjectName('');
    setContentRef('');
    setShowForm(false);
  }

  function startAdd() {
    resetForm();
    setShowForm(true);
  }

  function startEdit(item) {
    setEditingId(item.id);
    setSubjectCode(item.subject_code);
    setSubjectName(item.subject_name);
    setContentRef(item.content_ref || '');
    setShowForm(true);
  }

  async function handleSave() {
    setErrorMsg(null);

    if (!subjectCode.trim() || !subjectName.trim()) {
      setErrorMsg('Subject code and name are required.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        // Update existing
        await safeQuery(
          supabase
            .from('syllabus')
            .update({
              subject_code: subjectCode.trim(),
              subject_name: subjectName.trim(),
              content_ref: contentRef.trim() || null,
              updated_by: userId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', editingId)
        );
      } else {
        // Insert new
        await safeQuery(
          supabase.from('syllabus').insert({
            department_id: departmentId,
            session_id: sessionId,
            subject_code: subjectCode.trim(),
            subject_name: subjectName.trim(),
            content_ref: contentRef.trim() || null,
            updated_by: userId,
          })
        );
      }

      resetForm();
      await loadSubjects();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(item) {
    Alert.alert(
      'Delete Subject',
      `Remove "${item.subject_code} — ${item.subject_name}" from syllabus?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteSubject(item.id) },
      ]
    );
  }

  async function deleteSubject(id) {
    setErrorMsg(null);
    try {
      await safeQuery(supabase.from('syllabus').delete().eq('id', id));
      await loadSubjects();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete.');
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

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {showForm ? (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingId ? 'Edit Subject' : 'Add Subject'}</Text>

            <Text style={styles.label}>Subject Code</Text>
            <TextInput
              style={styles.input}
              value={subjectCode}
              onChangeText={setSubjectCode}
              placeholder="e.g. CS101"
              placeholderTextColor="#666"
              autoCapitalize="characters"
              editable={!editingId} // code is part of unique key, don't allow change on edit
            />

            <Text style={styles.label}>Subject Name</Text>
            <TextInput
              style={styles.input}
              value={subjectName}
              onChangeText={setSubjectName}
              placeholder="e.g. Data Structures"
              placeholderTextColor="#666"
            />

            <Text style={styles.label}>Content URL (optional)</Text>
            <TextInput
              style={styles.input}
              value={contentRef}
              onChangeText={setContentRef}
              placeholder="https://..."
              placeholderTextColor="#666"
              autoCapitalize="none"
              keyboardType="url"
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
            <Text style={styles.addButtonText}>+ Add Subject</Text>
          </TouchableOpacity>
        )}

        <FlatList
          data={subjects}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No subjects added yet for this session.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.subjectCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subjectCode}>{item.subject_code}</Text>
                <Text style={styles.subjectName}>{item.subject_name}</Text>
                {item.content_ref ? (
                  <Text style={styles.contentRef} numberOfLines={1}>
                    📎 {item.content_ref}
                  </Text>
                ) : null}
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
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  label: { color: '#888', fontSize: 12, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#1c1f26',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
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
  subjectCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  subjectCode: { color: '#3b82f6', fontWeight: '700', fontSize: 14 },
  subjectName: { color: '#ddd', fontSize: 14, marginTop: 2 },
  contentRef: { color: '#888', fontSize: 11, marginTop: 4 },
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
