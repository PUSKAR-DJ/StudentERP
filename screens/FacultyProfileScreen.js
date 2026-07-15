// screens/FacultyProfileScreen.js
//
// Faculty Profile screen. Displays Name, Employee ID, Email, Assigned Departments
// and allows updating the profile phone number (using profiles_update_self RLS policy).

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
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

export default function FacultyProfileScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);

  // Hardware back on tab screens navigates to Home, not back in stack
  useEffect(() => {
    const backAction = () => {
      navigation.navigate('FacultyHome');
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  const [profile, setProfile] = useState({
    fullName: '',
    employeeId: '',
    email: '',
    phone: '',
    departments: [],
  });

  const [phoneInput, setPhoneInput] = useState('');

  useEffect(() => {
    loadProfileData();
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: 'My Profile',
      headerLeft: () => null,
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>{(profile.fullName || 'U').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, profile.fullName]);

  async function loadProfileData() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Get current user
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      // 2. Fetch profile, employee_id, and assigned department codes
      const [profileData, facultyData, deptRows] = await Promise.all([
        safeQuery(
          supabase
            .from('profiles')
            .select('full_name, phone')
            .eq('id', user.id)
            .single()
        ),
        safeQuery(
          supabase
            .from('faculty')
            .select('employee_id')
            .eq('id', user.id)
            .single()
        ),
        safeQuery(
          supabase
            .from('faculty_departments')
            .select('departments(code, name)')
            .eq('faculty_id', user.id)
        ),
      ]);

      const depts = (deptRows || []).map(
        (d) => `${d.departments?.code} (${d.departments?.name})`
      );

      setProfile({
        fullName: profileData.full_name,
        employeeId: facultyData.employee_id,
        email: user.email,
        phone: profileData.phone || '',
        departments: depts,
      });

      setPhoneInput(profileData.phone || '');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdatePhone() {
    setUpdating(true);
    setErrorMsg(null);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      await safeQuery(
        supabase
          .from('profiles')
          .update({ phone: phoneInput.trim() || null })
          .eq('id', user.id)
      );

      setProfile((prev) => ({ ...prev, phone: phoneInput.trim() }));
      Alert.alert('Success', 'Phone number updated successfully.');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update phone number.');
    } finally {
      setUpdating(false);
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
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {/* Display Fields */}
        <View style={styles.infoCard}>
          <View style={styles.infoGroup}>
            <Text style={styles.label}>Full Name</Text>
            <Text style={styles.value}>{profile.fullName}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Employee ID</Text>
            <Text style={styles.value}>{profile.employeeId}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Email Address</Text>
            <Text style={styles.value}>{profile.email}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Assigned Departments</Text>
            {profile.departments.length === 0 ? (
              <Text style={styles.value}>None</Text>
            ) : (
              profile.departments.map((d, i) => (
                <Text key={String(i)} style={styles.value}>• {d}</Text>
              ))
            )}
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Current Phone</Text>
            <Text style={styles.value}>{profile.phone || 'None linked'}</Text>
          </View>
        </View>

        {/* Edit Phone Form */}
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Update Contact Phone</Text>
          <TextInput
            style={styles.input}
            value={phoneInput}
            onChangeText={setPhoneInput}
            placeholder="Enter new phone number"
            placeholderTextColor="#666"
            keyboardType="phone-pad"
          />

          <TouchableOpacity
            style={[styles.saveButton, updating && styles.buttonDisabled]}
            onPress={handleUpdatePhone}
            disabled={updating}
          >
            {updating ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>Update Phone</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={profile.fullName}
        roleLabel="Faculty Account"
      />

      {/* Bottom Navigation Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('FacultyHome')}>
          <Text style={styles.tabIcon}>🏠</Text>
          <Text style={styles.tabLabel}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('FacultyAlerts')}>
          <Text style={styles.tabIcon}>🔔</Text>
          <Text style={styles.tabLabel}>Alerts</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabItem, styles.tabItemActive]}>
          <Text style={styles.tabIcon}>👤</Text>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Profile</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  avatarHeaderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  infoCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    marginBottom: 20,
  },
  infoGroup: {
    borderBottomWidth: 1,
    borderBottomColor: '#2a2d35',
    paddingVertical: 10,
  },
  label: { color: '#888', fontSize: 11, marginBottom: 2 },
  value: { color: '#fff', fontSize: 14, fontWeight: '500', marginTop: 2 },
  formCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
  },
  formTitle: { color: '#fff', fontSize: 14, fontWeight: '600', marginBottom: 10 },
  input: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  saveButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveButtonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  buttonDisabled: { opacity: 0.5 },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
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
