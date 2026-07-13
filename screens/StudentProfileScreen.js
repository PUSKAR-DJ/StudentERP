// screens/StudentProfileScreen.js
//
// Student Profile screen. Allows students to view their identity details
// (Roll No/Org User ID, Name, Email, Department) and update their phone number.
// Profile phone updates are allowed via profiles_update_self RLS policy.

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
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function StudentProfileScreen({ route, navigation, onBack }) {
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }

  const [profile, setProfile] = useState({
    fullName: '',
    orgUserId: '',
    email: '',
    phone: '',
    department: '',
  });

  const [phoneInput, setPhoneInput] = useState('');

  useEffect(() => {
    loadProfileData();
  }, []);

  async function loadProfileData() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Get current authenticated user
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      // 2. Load profile and current student session
      const [profileData, studentSession] = await Promise.all([
        safeQuery(
          supabase
            .from('profiles')
            .select('full_name, org_user_id, phone')
            .eq('id', user.id)
            .single()
        ),
        safeQuery(
          supabase
            .from('student_sessions')
            .select('departments(name)')
            .eq('student_id', user.id)
            .maybeSingle()
        ),
      ]);

      const deptName = studentSession?.departments?.name || 'Not assigned';

      setProfile({
        fullName: profileData.full_name,
        orgUserId: profileData.org_user_id,
        email: user.email,
        phone: profileData.phone || '',
        department: deptName,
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
        <TouchableOpacity onPress={handleBack}>
          <Text style={styles.backLink}>{'< Back'}</Text>
        </TouchableOpacity>

        <Text style={styles.title}>My Profile</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {/* Display Fields */}
        <View style={styles.infoCard}>
          <View style={styles.infoGroup}>
            <Text style={styles.label}>Full Name</Text>
            <Text style={styles.value}>{profile.fullName}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Roll No / Org ID</Text>
            <Text style={styles.value}>{profile.orgUserId}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Email Address</Text>
            <Text style={styles.value}>{profile.email}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Department</Text>
            <Text style={styles.value}>{profile.department}</Text>
          </View>

          <View style={styles.infoGroup}>
            <Text style={styles.label}>Current Phone</Text>
            <Text style={styles.value}>{profile.phone || 'None linked'}</Text>
          </View>
        </View>

        {/* Edit Field */}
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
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
  value: { color: '#fff', fontSize: 14, fontWeight: '500' },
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
});
