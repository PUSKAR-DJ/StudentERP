// screens/ForceResetPasswordScreen.js
//
// This screen is rendered as the ENTIRE app tree when
// profile.must_reset_password === true — it is not pushed onto a
// navigation stack, so there is no back button, no swipe-to-dismiss,
// and no route to any other screen until the reset succeeds.

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';

export default function ForceResetPasswordScreen({ onResetComplete }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  async function handleReset() {
    setErrorMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);

    // Step 1: update the actual auth password.
    const { error: authError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (authError) {
      setLoading(false);
      setErrorMsg(authError.message || 'Failed to update password.');
      return;
    }

    // Step 2: clear the must_reset_password flag on their own profile.
    // RLS already permits this — profiles_update_self + the column
    // grant on must_reset_password from the schema/RLS migrations.
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ must_reset_password: false })
      .eq('id', user.id);

    setLoading(false);

    if (profileError) {
      // Password changed but flag didn't clear — surface this clearly
      // rather than silently leaving the user stuck on this screen
      // forever on next login.
      setErrorMsg(
        'Password updated, but failed to clear reset flag: ' +
          profileError.message +
          '. Contact your administrator.'
      );
      return;
    }

    onResetComplete();
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.title}>Set a New Password</Text>
      <Text style={styles.subtitle}>
        You're using a temporary password. You must set your own before
        continuing.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="New password"
        placeholderTextColor="#888"
        secureTextEntry
        value={newPassword}
        onChangeText={setNewPassword}
        editable={!loading}
      />

      <TextInput
        style={styles.input}
        placeholder="Confirm new password"
        placeholderTextColor="#888"
        secureTextEntry
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        editable={!loading}
      />

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleReset}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Set Password & Continue</Text>
        )}
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: '#0f1115',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#aaa',
    marginBottom: 28,
    textAlign: 'center',
  },
  input: {
    backgroundColor: '#1c1f26',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  error: {
    color: '#ff6b6b',
    marginBottom: 12,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
