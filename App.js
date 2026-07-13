// App.js
//
// This is the whole app-level state machine:
//   NO SESSION            -> LoginScreen
//   SESSION, must_reset   -> ForceResetPasswordScreen  (blocking — no nav stack)
//   SESSION, reset done   -> HomePlaceholder (swap for role-based nav later)
//
// Deliberately NOT using React Navigation for this gate. A blocking
// screen that's genuinely unskippable has to live above any navigator,
// not as a route inside one — otherwise back-gestures/hardware back
// button can escape it.

import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import ActivityIndicator from './lib/SafeIndicator';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from './lib/supabaseClient';
import LoginScreen from './screens/LoginScreen';
import ForceResetPasswordScreen from './screens/ForceResetPasswordScreen';
import HomePlaceholder from './screens/HomePlaceholder';
import StudentHomeScreen from './screens/StudentHomeScreen';
import FacultyHomeScreen from './screens/FacultyHomeScreen';
import AdminHomeScreen from './screens/AdminHomeScreen';
import ExamCellHomeScreen from './screens/ExamCellHomeScreen';
import AccountsHomeScreen from './screens/AccountsHomeScreen';
import HeadHomeScreen from './screens/HeadHomeScreen';

function AppContent() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState(null);
  const [initializing, setInitializing] = useState(true);

  // Guards against a race where an older, still-in-flight fetch resolves
  // AFTER a newer one (or after a local optimistic update from
  // ForceResetPasswordScreen) and overwrites correct state with stale data.
  const fetchIdRef = React.useRef(0);

  // Prevents the SAME user's profile/role from being fetched twice when
  // both getSession() and onAuthStateChange fire near-simultaneously.
  const lastFetchedUserIdRef = React.useRef(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        maybeLoadProfileAndRole(session.user.id);
      } else {
        setInitializing(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        maybeLoadProfileAndRole(session.user.id);
      } else {
        lastFetchedUserIdRef.current = null;
        setProfile(null);
        setRole(null);
        setInitializing(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  function maybeLoadProfileAndRole(userId) {
    if (lastFetchedUserIdRef.current === userId) return; // already loaded/loading, skip
    lastFetchedUserIdRef.current = userId;
    loadProfileAndRole(userId);
  }

  async function loadProfileAndRole(userId) {
    setInitializing(true);

    const thisFetchId = ++fetchIdRef.current;

    // Single request instead of two: embeds user_roles -> roles(name)
    // via the foreign key on user_roles.user_id, cutting this from two
    // sequential round-trips down to one.
    const { data, error } = await supabase
      .from('profiles')
      .select('full_name, must_reset_password, user_roles(roles(name))')
      .eq('id', userId)
      .single();

    if (thisFetchId !== fetchIdRef.current) return; // superseded by a newer fetch

    if (error) {
      console.error('Failed to load profile/role:', error.message);
      setInitializing(false);
      return;
    }

    setProfile({ full_name: data.full_name, must_reset_password: data.must_reset_password });
    // Same single-role-per-account assumption as before.
    setRole(data.user_roles?.[0]?.roles?.name || null);
    setInitializing(false);
  }

  if (initializing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  if (profile?.must_reset_password) {
    return (
      <ForceResetPasswordScreen
        onResetComplete={() => {
          // Invalidate any in-flight loadProfileAndRole() call that started
          // before the reset — without this, a slow fetch begun pre-reset
          // could still land afterward and flip must_reset_password back
          // to stale `true`, reopening this exact screen.
          fetchIdRef.current++;
          setProfile((prev) => ({ ...prev, must_reset_password: false }));
        }}
      />
    );
  }

  if (role === 'student') {
    return <StudentHomeScreen userId={session.user.id} fullName={profile?.full_name} />;
  }

  if (role === 'faculty') {
    return <FacultyHomeScreen userId={session.user.id} fullName={profile?.full_name} />;
  }

  if (role === 'admin') {
    return <AdminHomeScreen fullName={profile?.full_name} />;
  }

  if (role === 'exam_cell') {
    return <ExamCellHomeScreen userId={session.user.id} fullName={profile?.full_name} />;
  }

  if (role === 'accounts') {
    return <AccountsHomeScreen userId={session.user.id} fullName={profile?.full_name} />;
  }

  if (role === 'head') {
    return <HeadHomeScreen fullName={profile?.full_name} />;
  }

  return <HomePlaceholder role={role} fullName={profile?.full_name} />;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f1115',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#0f1115',
  },
});

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <AppContent />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}