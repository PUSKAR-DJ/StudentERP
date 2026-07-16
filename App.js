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
import { View, StyleSheet, AppState, Platform, Text } from 'react-native';
import ActivityIndicator from './lib/SafeIndicator';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from './lib/supabaseClient';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import ErrorBoundary from './components/ErrorBoundary';

// Screens imports
import LoginScreen from './screens/LoginScreen';
import ForceResetPasswordScreen from './screens/ForceResetPasswordScreen';
import HomePlaceholder from './screens/HomePlaceholder';
import StudentHomeScreen from './screens/StudentHomeScreen';
import StudentAttendanceScreen from './screens/StudentAttendanceScreen';
import StudentResultsScreen from './screens/StudentResultsScreen';
import StudentFeesScreen from './screens/StudentFeesScreen';
import StudentProfileScreen from './screens/StudentProfileScreen';

import FacultyHomeScreen from './screens/FacultyHomeScreen';
import FacultyAttendanceScreen from './screens/FacultyAttendanceScreen';
import FacultyAttendanceHistoryScreen from './screens/FacultyAttendanceHistoryScreen';
import FacultyResultsScreen from './screens/FacultyResultsScreen';
import FacultySyllabusScreen from './screens/FacultySyllabusScreen';
import FacultyRoutineScreen from './screens/FacultyRoutineScreen';
import FacultyProfileScreen from './screens/FacultyProfileScreen';
import FacultyAlertsScreen from './screens/FacultyAlertsScreen';

import AdminHomeScreen from './screens/AdminHomeScreen';
import AdminDepartmentScreen from './screens/AdminDepartmentScreen';
import AdminSessionScreen from './screens/AdminSessionScreen';
import AdminAccountListScreen from './screens/AdminAccountListScreen';
import AdminAccountCreationScreen from './screens/AdminAccountCreationScreen';
import AdminAuditScreen from './screens/AdminAuditScreen';
import AdminAnnouncementsScreen from './screens/AdminAnnouncementsScreen';
import StudentAlertsScreen from './screens/StudentAlertsScreen';

import ExamCellHomeScreen from './screens/ExamCellHomeScreen';
import ExamCellResultsScreen from './screens/ExamCellResultsScreen';

import AccountsHomeScreen from './screens/AccountsHomeScreen';
import AccountsFeesScreen from './screens/AccountsFeesScreen';
import AccountsReportsScreen from './screens/AccountsReportsScreen';
import AccountsAuditScreen from './screens/AccountsAuditScreen';
import AccountsReceiptScreen from './screens/AccountsReceiptScreen';

import HeadHomeScreen from './screens/HeadHomeScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const screenOptions = {
  headerStyle: { backgroundColor: '#0f1115' },
  headerTintColor: '#fff',
  headerTitleStyle: { fontWeight: '700', fontSize: 16 },
  contentStyle: { backgroundColor: '#0f1115' },
};

const studentTabIcons = {
  StudentHome: '🏠',
  StudentResults: '📝',
  StudentProfile: '👤',
  StudentAlerts: '🔔',
};

const facultyTabIcons = {
  FacultyHome: '🏠',
  FacultyAlerts: '🔔',
  FacultyProfile: '👤',
};

function StudentTabs({ route }) {
  const { userId, fullName } = route.params || {};

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: screenOptions.headerStyle,
        headerTintColor: screenOptions.headerTintColor,
        headerTitleStyle: screenOptions.headerTitleStyle,
        contentStyle: screenOptions.contentStyle,
        tabBarStyle: {
          backgroundColor: '#1c1f26',
          borderTopColor: '#2a2d35',
          borderTopWidth: 1,
          height: 64,
          paddingBottom: Platform.OS === 'ios' ? 12 : 0,
        },
        tabBarActiveTintColor: '#3b82f6',
        tabBarInactiveTintColor: '#888',
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarIcon: ({ color }) => (
          <Text style={{ color, fontSize: 18 }}>
            {studentTabIcons[route.name] || '•'}
          </Text>
        ),
      })}
    >
      <Tab.Screen
        name="StudentHome"
        component={StudentHomeScreen}
        options={{ title: 'Home' }}
        initialParams={{ userId, fullName }}
      />
      <Tab.Screen
        name="StudentResults"
        component={StudentResultsScreen}
        options={{ title: 'Academics' }}
        initialParams={{ userId, fullName }}
      />
      <Tab.Screen
        name="StudentProfile"
        component={StudentProfileScreen}
        options={{ title: 'Profile' }}
        initialParams={{ userId, fullName }}
      />
      <Tab.Screen
        name="StudentAlerts"
        component={StudentAlertsScreen}
        options={{ title: 'Alerts' }}
        initialParams={{ userId, fullName }}
      />
    </Tab.Navigator>
  );
}

function FacultyTabs({ route }) {
  const { userId, fullName } = route.params || {};

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: screenOptions.headerStyle,
        headerTintColor: screenOptions.headerTintColor,
        headerTitleStyle: screenOptions.headerTitleStyle,
        contentStyle: screenOptions.contentStyle,
        tabBarStyle: {
          backgroundColor: '#1c1f26',
          borderTopColor: '#2a2d35',
          borderTopWidth: 1,
          height: 64,
          paddingBottom: Platform.OS === 'ios' ? 12 : 0,
        },
        tabBarActiveTintColor: '#3b82f6',
        tabBarInactiveTintColor: '#888',
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarIcon: ({ color }) => (
          <Text style={{ color, fontSize: 18 }}>
            {facultyTabIcons[route.name] || '•'}
          </Text>
        ),
      })}
    >
      <Tab.Screen
        name="FacultyHome"
        component={FacultyHomeScreen}
        options={{ title: 'Home' }}
        initialParams={{ userId, fullName }}
      />
      <Tab.Screen
        name="FacultyAlerts"
        component={FacultyAlertsScreen}
        options={{ title: 'Notifications' }}
        initialParams={{ userId, fullName }}
      />
      <Tab.Screen
        name="FacultyProfile"
        component={FacultyProfileScreen}
        options={{ title: 'Profile' }}
        initialParams={{ userId, fullName }}
      />
    </Tab.Navigator>
  );
}

function StudentStack({ userId, fullName }) {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="StudentTabs"
        component={StudentTabs}
        options={{ headerShown: false }}
        initialParams={{ userId, fullName }}
      />
      <Stack.Screen
        name="StudentAttendance"
        component={StudentAttendanceScreen}
        options={{ title: 'My Attendance' }}
      />
      <Stack.Screen
        name="StudentFees"
        component={StudentFeesScreen}
        options={{ title: 'Fee Status' }}
      />
    </Stack.Navigator>
  );
}

function FacultyStack({ userId, fullName }) {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="FacultyHome"
        component={FacultyHomeScreen}
        options={{ title: 'Faculty Dashboard' }}
        initialParams={{ userId, fullName }}
      />
      <Stack.Screen
        name="FacultyAttendance"
        component={FacultyAttendanceScreen}
        options={{ title: 'Mark Attendance' }}
      />
      <Stack.Screen
        name="FacultyAttendanceHistory"
        component={FacultyAttendanceHistoryScreen}
        options={{ title: 'Attendance History' }}
      />
      <Stack.Screen
        name="FacultyResults"
        component={FacultyResultsScreen}
        options={{ title: 'Subject Results' }}
      />
      <Stack.Screen
        name="FacultySyllabus"
        component={FacultySyllabusScreen}
        options={{ title: 'Manage Syllabus' }}
      />
      <Stack.Screen
        name="FacultyRoutine"
        component={FacultyRoutineScreen}
        options={{ title: 'Weekly Timetable' }}
      />
      <Stack.Screen
        name="FacultyProfile"
        component={FacultyProfileScreen}
        options={{ title: 'My Profile' }}
      />
      <Stack.Screen
        name="FacultyAlerts"
        component={FacultyAlertsScreen}
        options={{ title: 'Notifications' }}
      />
    </Stack.Navigator>
  );
}

function AdminStack({ fullName }) {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="AdminHome"
        component={AdminHomeScreen}
        options={{ title: 'Admin Dashboard' }}
        initialParams={{ fullName }}
      />
      <Stack.Screen
        name="AdminDepartment"
        component={AdminDepartmentScreen}
        options={{ title: 'Manage Departments' }}
      />
      <Stack.Screen
        name="AdminSession"
        component={AdminSessionScreen}
        options={{ title: 'Manage Sessions' }}
      />
      <Stack.Screen
        name="AdminAccountList"
        component={AdminAccountListScreen}
        options={{ title: 'Manage Accounts' }}
      />
      <Stack.Screen
        name="AdminAccountCreation"
        component={AdminAccountCreationScreen}
        options={{ title: 'Onboard User' }}
      />
      <Stack.Screen
        name="AdminAudit"
        component={AdminAuditScreen}
        options={{ title: 'System Audit Trail' }}
      />
      <Stack.Screen
        name="AdminAnnouncements"
        component={AdminAnnouncementsScreen}
        options={{ title: 'Manage Announcements' }}
      />
    </Stack.Navigator>
  );
}

function ExamCellStack({ userId, fullName }) {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="ExamCellHome"
        component={ExamCellHomeScreen}
        options={{ title: 'Exam Cell Dashboard' }}
        initialParams={{ userId, fullName }}
      />
      <Stack.Screen
        name="ExamCellResults"
        component={ExamCellResultsScreen}
        options={{ title: 'Enter Results' }}
      />
    </Stack.Navigator>
  );
}

function AccountsStack({ userId, fullName }) {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="AccountsHome"
        component={AccountsHomeScreen}
        options={{ title: 'Accounts Dashboard' }}
        initialParams={{ userId, fullName }}
      />
      <Stack.Screen
        name="AccountsFees"
        component={AccountsFeesScreen}
        options={{ title: 'Manage Fees' }}
      />
      <Stack.Screen
        name="AccountsReports"
        component={AccountsReportsScreen}
        options={{ title: 'Financial Reports' }}
      />
      <Stack.Screen
        name="AccountsAudit"
        component={AccountsAuditScreen}
        options={{ title: 'Fee Audit Trail' }}
      />
      <Stack.Screen
        name="AccountsReceipt"
        component={AccountsReceiptScreen}
        options={{ title: 'Fee Invoice' }}
      />
    </Stack.Navigator>
  );
}

function HeadStack({ fullName }) {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="HeadHome"
        component={HeadHomeScreen}
        options={{ title: 'Executive Dashboard' }}
        initialParams={{ fullName }}
      />
    </Stack.Navigator>
  );
}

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

  const appStateRef = React.useRef(AppState.currentState);
  const lastActiveTimeRef = React.useRef(Date.now());

  useEffect(() => {
    // 1. AppState listener for idle session timeout
    const handleAppStateChange = (nextAppState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        // App is resuming to the foreground - check inactive delta
        const elapsedSeconds = (Date.now() - lastActiveTimeRef.current) / 1000;
        const TIMEOUT_LIMIT_SECONDS = 900; // 15 minutes
        if (elapsedSeconds > TIMEOUT_LIMIT_SECONDS) {
          supabase.auth.signOut();
        }
      }

      if (nextAppState === 'background' || nextAppState === 'active') {
        lastActiveTimeRef.current = Date.now();
      }
      appStateRef.current = nextAppState;
    };

    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

    // 2. Load auth session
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

    return () => {
      appStateSubscription.remove();
      subscription.unsubscribe();
    };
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
          // could still land after and flip must_reset_password back
          // to stale `true`, reopening this exact screen.
          fetchIdRef.current++;
          setProfile((prev) => ({ ...prev, must_reset_password: false }));
        }}
      />
    );
  }

  let roleContent = null;

  if (role === 'student') {
    roleContent = <StudentStack userId={session.user.id} fullName={profile?.full_name} />;
  } else if (role === 'faculty') {
    roleContent = <FacultyStack userId={session.user.id} fullName={profile?.full_name} />;
  } else if (role === 'admin') {
    roleContent = <AdminStack fullName={profile?.full_name} />;
  } else if (role === 'exam_cell') {
    roleContent = <ExamCellStack userId={session.user.id} fullName={profile?.full_name} />;
  } else if (role === 'accounts') {
    roleContent = <AccountsStack userId={session.user.id} fullName={profile?.full_name} />;
  } else if (role === 'head') {
    roleContent = <HeadStack fullName={profile?.full_name} />;
  }

  if (roleContent) {
    return <NavigationContainer>{roleContent}</NavigationContainer>;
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
    <ErrorBoundary>
      <SafeAreaProvider>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <AppContent />
        </SafeAreaView>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}