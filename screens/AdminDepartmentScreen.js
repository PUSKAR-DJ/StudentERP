// screens/AdminDepartmentScreen.js
//
// Admin CRUD for departments. RLS (departments_write_admin_only)
// already restricts writes to admin role only.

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

export default function AdminDepartmentScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [departments, setDepartments] = useState([]);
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
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    loadDepartments();
  }, []);

  async function loadDepartments() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await safeQuery(
        supabase.from('departments').select('id, name, code').order('code')
      );
      setDepartments(rows || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load departments.');
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setName('');
    setCode('');
    setShowForm(false);
  }

  function startAdd() {
    resetForm();
    setShowForm(true);
  }

  function startEdit(item) {
    setEditingId(item.id);
    setName(item.name);
    setCode(item.code);
    setShowForm(true);
  }

  async function handleSave() {
    setErrorMsg(null);
    if (!name.trim() || !code.trim()) {
      setErrorMsg('Both department name and code are required.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await safeQuery(
          supabase
            .from('departments')
            .update({ name: name.trim(), code: code.trim().toUpperCase() })
            .eq('id', editingId)
        );
      } else {
        await safeQuery(
          supabase.from('departments').insert({
            name: name.trim(),
            code: code.trim().toUpperCase(),
          })
        );
      }
      resetForm();
      await loadDepartments();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save department.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(item) {
    Alert.alert(
      'Delete Department',
      `Delete "${item.code} — ${item.name}"? This will fail if students or faculty are still assigned to it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteDepartment(item.id) },
      ]
    );
  }

  async function deleteDepartment(id) {
    setErrorMsg(null);
    try {
      await safeQuery(supabase.from('departments').delete().eq('id', id));
      await loadDepartments();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete. Remove all assigned users first.');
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
          <Text style={styles.title}>Manage Departments</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {showForm ? (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingId ? 'Edit Department' : 'Add Department'}</Text>

            <Text style={styles.label}>Code</Text>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder="e.g. CSE"
              placeholderTextColor="#666"
              autoCapitalize="characters"
            />

            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Computer Science & Engineering"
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
            <Text style={styles.addButtonText}>+ Add Department</Text>
          </TouchableOpacity>
        )}

        <FlatList
          data={departments}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={<Text style={styles.emptyText}>No departments yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.itemCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemCode}>{item.code}</Text>
                <Text style={styles.itemName}>{item.name}</Text>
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
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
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
  itemCode: { color: '#3b82f6', fontWeight: '700', fontSize: 15 },
  itemName: { color: '#ddd', fontSize: 13, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 6 },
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
