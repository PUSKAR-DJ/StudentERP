// screens/AdminAccountListScreen.js
//
// Admin view of all accounts with search/filter, inline actions:
// - Edit profile (full_name, phone) via admin_update_profile() RPC
// - Toggle is_active (deactivate/reactivate)
// - Force password reset (set must_reset_password = true)
//
// NOTE: profile column-level grants restrict authenticated users
// to only updating (phone, must_reset_password). For admin edits
// to full_name and is_active, this screen calls the
// admin_update_profile() SECURITY DEFINER function instead.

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

export default function AdminAccountListScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);

  // Edit modal state
  const [editingAccount, setEditingAccount] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [saving, setSaving] = useState(false);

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

  useEffect(() => {
    loadAccounts();
  }, []);

  async function loadAccounts() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // profiles + their role(s)
      const profileRows = await safeQuery(
        supabase
          .from('profiles')
          .select('id, org_user_id, full_name, phone, is_active, must_reset_password, user_roles(roles(name))')
          .order('org_user_id')
      );

      const built = (profileRows || []).map((p) => ({
        id: p.id,
        org_user_id: p.org_user_id,
        full_name: p.full_name,
        phone: p.phone,
        is_active: p.is_active,
        must_reset_password: p.must_reset_password,
        role: p.user_roles?.[0]?.roles?.name || 'none',
      }));

      setAccounts(built);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }

  const filtered = searchQuery.trim()
    ? accounts.filter((a) => {
        const q = searchQuery.toLowerCase();
        return (
          a.org_user_id.toLowerCase().includes(q) ||
          a.full_name.toLowerCase().includes(q) ||
          a.role.toLowerCase().includes(q)
        );
      })
    : accounts;

  function startEdit(account) {
    setEditingAccount(account);
    setEditName(account.full_name);
    setEditPhone(account.phone || '');
  }

  function cancelEdit() {
    setEditingAccount(null);
    setEditName('');
    setEditPhone('');
  }

  async function handleSaveEdit() {
    if (!editName.trim()) {
      setErrorMsg('Name cannot be empty.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      // Use the SECURITY DEFINER RPC to bypass column-level grants
      const { error } = await supabase.rpc('admin_update_profile', {
        _user_id: editingAccount.id,
        _full_name: editName.trim(),
        _phone: editPhone.trim() || null,
      });
      if (error) throw error;

      cancelEdit();
      await loadAccounts();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(account) {
    const newActive = !account.is_active;
    const action = newActive ? 'reactivate' : 'deactivate';

    Alert.alert(
      `${newActive ? 'Reactivate' : 'Deactivate'} Account`,
      `${action.charAt(0).toUpperCase() + action.slice(1)} ${account.org_user_id} (${account.full_name})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: newActive ? 'Reactivate' : 'Deactivate',
          style: newActive ? 'default' : 'destructive',
          onPress: async () => {
            setErrorMsg(null);
            try {
              const { error } = await supabase.rpc('admin_update_profile', {
                _user_id: account.id,
                _is_active: newActive,
              });
              if (error) throw error;
              await loadAccounts();
            } catch (err) {
              setErrorMsg(err.message || `Failed to ${action}.`);
            }
          },
        },
      ]
    );
  }

  async function forcePasswordReset(account) {
    Alert.alert(
      'Force Password Reset',
      `${account.org_user_id} will be forced to set a new password on next login.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          onPress: async () => {
            setErrorMsg(null);
            try {
              const { error } = await supabase.rpc('admin_update_profile', {
                _user_id: account.id,
                _must_reset_password: true,
              });
              if (error) throw error;
              await loadAccounts();
              Alert.alert('Done', 'Password reset will be required on next login.');
            } catch (err) {
              setErrorMsg(err.message || 'Failed to trigger password reset.');
            }
          },
        },
      ]
    );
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
          <Text style={styles.title}>All Accounts</Text>
          <Text style={styles.subtitle}>{accounts.length} total</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by name, ID, or role…"
          placeholderTextColor="#666"
          autoCapitalize="none"
        />

        {editingAccount && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Edit: {editingAccount.org_user_id}</Text>

            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={styles.input}
              value={editName}
              onChangeText={setEditName}
              placeholderTextColor="#666"
            />

            <Text style={styles.label}>Phone</Text>
            <TextInput
              style={styles.input}
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="Phone number"
              placeholderTextColor="#666"
              keyboardType="phone-pad"
            />

            <View style={styles.formButtonRow}>
              <TouchableOpacity style={styles.cancelButton} onPress={cancelEdit}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, saving && styles.buttonDisabled]}
                onPress={handleSaveEdit}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {searchQuery ? 'No accounts match your search.' : 'No accounts found.'}
            </Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.accountCard, !item.is_active && styles.accountInactive]}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.accountName}>{item.full_name}</Text>
                  {!item.is_active && (
                    <View style={styles.inactiveBadge}>
                      <Text style={styles.inactiveBadgeText}>Inactive</Text>
                    </View>
                  )}
                  {item.must_reset_password && (
                    <View style={styles.resetBadge}>
                      <Text style={styles.resetBadgeText}>Reset</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.accountMeta}>
                  {item.org_user_id} · {item.role}
                </Text>
                {item.phone ? <Text style={styles.accountPhone}>{item.phone}</Text> : null}
              </View>
              <View style={styles.actionColumn}>
                <TouchableOpacity style={styles.actionPill} onPress={() => startEdit(item)}>
                  <Text style={styles.actionPillText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionPill, item.is_active ? styles.deactivatePill : styles.activatePill]}
                  onPress={() => toggleActive(item)}
                >
                  <Text style={[styles.actionPillText, item.is_active ? styles.deactivateText : styles.activateText]}>
                    {item.is_active ? 'Deactivate' : 'Activate'}
                  </Text>
                </TouchableOpacity>
                {!item.must_reset_password && (
                  <TouchableOpacity style={styles.actionPill} onPress={() => forcePasswordReset(item)}>
                    <Text style={[styles.actionPillText, { color: '#f59e0b' }]}>Reset Pwd</Text>
                  </TouchableOpacity>
                )}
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
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  subtitle: { color: '#888', fontSize: 13, marginBottom: 12 },
  searchInput: {
    backgroundColor: '#1c1f26', color: '#fff', borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, marginBottom: 16,
  },
  label: { color: '#888', fontSize: 12, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#0f1115', color: '#fff', borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15,
  },
  formCard: { backgroundColor: '#1c1f26', borderRadius: 10, padding: 16, marginBottom: 16 },
  formTitle: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  formButtonRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14, gap: 10 },
  cancelButton: { backgroundColor: '#2a2d35', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18 },
  cancelButtonText: { color: '#aaa', fontWeight: '600' },
  saveButton: { backgroundColor: '#3b82f6', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 18 },
  saveButtonText: { color: '#fff', fontWeight: '600' },
  buttonDisabled: { opacity: 0.5 },
  accountCard: {
    backgroundColor: '#1c1f26', borderRadius: 10, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'flex-start',
  },
  accountInactive: { opacity: 0.6 },
  accountName: { color: '#fff', fontWeight: '600', fontSize: 14 },
  accountMeta: { color: '#888', fontSize: 12, marginTop: 2 },
  accountPhone: { color: '#666', fontSize: 11, marginTop: 2 },
  inactiveBadge: { backgroundColor: '#4a1f1f', borderRadius: 6, paddingVertical: 2, paddingHorizontal: 6 },
  inactiveBadgeText: { color: '#ff6b6b', fontSize: 10, fontWeight: '600' },
  resetBadge: { backgroundColor: '#4a3f1f', borderRadius: 6, paddingVertical: 2, paddingHorizontal: 6 },
  resetBadgeText: { color: '#f59e0b', fontSize: 10, fontWeight: '600' },
  actionColumn: { gap: 4 },
  actionPill: { backgroundColor: '#2a2d35', borderRadius: 6, paddingVertical: 5, paddingHorizontal: 10 },
  actionPillText: { color: '#3b82f6', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  deactivatePill: { backgroundColor: '#3a1f1f' },
  deactivateText: { color: '#ff6b6b' },
  activatePill: { backgroundColor: '#1d3d2b' },
  activateText: { color: '#4ade80' },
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
