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
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from './lib/supabaseClient';
import LoginScreen from './screens/LoginScreen';
import ForceResetPasswordScreen from './screens/ForceResetPasswordScreen';
import HomePlaceholder from './screens/HomePlaceholder';

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState(null);
  const [initializing, setInitializing] = useState(true);

  // Guards against a race where an older, still-in-flight fetch resolves
  // AFTER a newer one (or after a local optimistic update from
  // ForceResetPasswordScreen) and overwrites correct state with stale data.
  const fetchIdRef = React.useRef(0);

  useEffect(() => {
    // Fast path: read whatever session is already persisted, immediately.
    // Safe to run alongside the subscription below now that
    // loadProfileAndRole() discards stale results via fetchIdRef —
    // whichever call actually finishes last wins, no race.
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        loadProfileAndRole(session.user.id);
      } else {
        setInitializing(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        loadProfileAndRole(session.user.id);
      } else {
        setProfile(null);
        setRole(null);
        setInitializing(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function loadProfileAndRole(userId) {
    setInitializing(true);

    // Mark this call as the latest. Any earlier in-flight call will see
    // its own id no longer matches fetchIdRef.current when it resolves,
    // and will discard its (now stale) result instead of applying it.
    const thisFetchId = ++fetchIdRef.current;

    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('full_name, must_reset_password')
      .eq('id', userId)
      .single();

    if (thisFetchId !== fetchIdRef.current) return; // a newer fetch superseded this one

    if (profileErr) {
      console.error('Failed to load profile:', profileErr.message);
      setInitializing(false);
      return;
    }

    const { data: roleData, error: roleErr } = await supabase
      .from('user_roles')
      .select('roles(name)')
      .eq('user_id', userId);

    if (thisFetchId !== fetchIdRef.current) return; // a newer fetch superseded this one

    if (roleErr) {
      console.error('Failed to load role:', roleErr.message);
      setInitializing(false);
      return;
    }

    setProfile(profileData);
    // A user could theoretically hold more than one role row; for now
    // take the first. Revisit if you actually assign multiple roles
    // to one login (you said combined duties get separate credentials,
    // so this should hold as single-role-per-account in practice).
    setRole(roleData?.[0]?.roles?.name || null);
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

  return <HomePlaceholder role={role} fullName={profile?.full_name} />;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f1115',
  },
});