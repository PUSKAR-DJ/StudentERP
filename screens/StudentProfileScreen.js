// screens/StudentProfileScreen.js
//
// Refactored Premium Mobile-First Student Profile Screen.
// Features condensed top bar, centered quick info hero card, sticky active session filter,
// single-column collapsible accordion detail tabs, and bottom navigation bar.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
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

export default function StudentProfileScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);

  // Hardware back on tab screens navigates to Home, not back in stack
  useEffect(() => {
    const backAction = () => {
      navigation.navigate('StudentHome');
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  // Profile data state
  const [profile, setProfile] = useState({
    fullName: '',
    orgUserId: '',
    email: '',
    phone: '',
    department: '',
    degree: '',
    course: '',
    activeSession: '',
  });

  const [phoneInput, setPhoneInput] = useState('');
  const [activeSession, setActiveSession] = useState('');

  // Accordion toggle states
  const [expandedSection, setExpandedSection] = useState('academic'); // 'academic' | 'contact' | null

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
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      const [profileData, studentSession, courseData] = await Promise.all([
        safeQuery(
          supabase
            .from('profiles')
            .select('full_name, org_user_id, phone')
            .eq('id', user.id)
            .single(),
          `student_profile_meta:${user.id}`
        ),
        safeQuery(
          supabase
            .from('student_sessions')
            .select('roll_no, departments(name), sessions(year, term)')
            .eq('student_id', user.id)
            .maybeSingle(),
          `student_profile_session:${user.id}`
        ),
        safeQuery(
          supabase
            .from('students')
            .select('courses(name, degree)')
            .eq('id', user.id)
            .maybeSingle(),
          `student_profile_course:${user.id}`
        ),
      ]);

      if (profileData) {
        const activeSessStr = studentSession?.sessions
          ? `${studentSession.sessions.term} ${studentSession.sessions.year}`
          : 'N/A';

        setProfile({
          fullName: profileData.full_name || 'N/A',
          orgUserId: studentSession?.roll_no || profileData.org_user_id || 'N/A',
          email: user.email || 'N/A',
          phone: profileData.phone || 'N/A',
          department: studentSession?.departments?.name || 'N/A',
          degree: courseData?.courses?.degree || 'N/A',
          course: courseData?.courses?.name || 'N/A',
          activeSession: activeSessStr,
        });
        setPhoneInput(profileData.phone || '');
        setActiveSession(activeSessStr);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load profile data.');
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

      const { error } = await supabase
        .from('profiles')
        .update({ phone: phoneInput.trim() })
        .eq('id', user.id);

      if (error) throw error;
      setProfile((prev) => ({ ...prev, phone: phoneInput.trim() }));
      Alert.alert('Success', 'Phone number updated successfully.');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update phone number.');
    } finally {
      setUpdating(false);
    }
  }

  function toggleSection(sectionName) {
    setExpandedSection(expandedSection === sectionName ? null : sectionName);
  }

  function handleBack() {
    if (onBack) {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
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
      style={{ flex: 1, backgroundColor: '#0f1115' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 100 }}>
        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {/* 2. Primary Hero Card ("Quick Info" Header) */}
        <View style={styles.heroCard}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeText}>{profile.fullName.charAt(0)}</Text>
          </View>
          <Text style={styles.heroName}>{profile.fullName}</Text>
          <Text style={styles.heroRollNo}>{profile.orgUserId}</Text>
          
          <View style={styles.badgeRow}>
            <View style={[styles.badge, styles.badgeActive]}>
              <Text style={styles.badgeTextActive}>Active</Text>
            </View>
            <View style={[styles.badge, styles.badgeAdmitted]}>
              <Text style={styles.badgeTextAdmitted}>Admitted</Text>
            </View>
          </View>
        </View>

        {/* 3. Context Selector (Sticky Filter) */}
        <View style={styles.selectorCard}>
          <Text style={styles.selectorLabel}>Active Academic Term</Text>
          <View style={styles.dropdownContainer}>
            <Text style={styles.dropdownText}>{activeSession}</Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </View>
        </View>

        {/* 4. Collapsible Accordion Cards */}
        
        {/* Accordion 1: Academic Details */}
        <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('academic')}>
          <Text style={styles.accordionTitle}>🎓 Academic Details</Text>
          <Text style={styles.accordionToggle}>{expandedSection === 'academic' ? '▲' : '▼'}</Text>
        </TouchableOpacity>
        {expandedSection === 'academic' && (
          <View style={styles.accordionContent}>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Degree</Text>
              <Text style={styles.fieldValue}>{profile.degree}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Course</Text>
              <Text style={styles.fieldValue}>{profile.course}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Branch / Department</Text>
              <Text style={styles.fieldValue}>{profile.department}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Active Session</Text>
              <Text style={styles.fieldValue}>{profile.activeSession}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Roll No / Org ID</Text>
              <Text style={styles.fieldValue}>{profile.orgUserId}</Text>
            </View>
          </View>
        )}

        {/* Accordion 2: Contact Information */}
        <TouchableOpacity style={styles.accordionHeader} onPress={() => toggleSection('contact')}>
          <Text style={styles.accordionTitle}>📞 Contact Information</Text>
          <Text style={styles.accordionToggle}>{expandedSection === 'contact' ? '▲' : '▼'}</Text>
        </TouchableOpacity>
        {expandedSection === 'contact' && (
          <View style={styles.accordionContent}>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Mobile</Text>
              <TextInput
                style={styles.editableInput}
                value={phoneInput}
                onChangeText={setPhoneInput}
                keyboardType="phone-pad"
              />
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Email</Text>
              <Text style={styles.fieldValue}>{profile.email}</Text>
            </View>
            <TouchableOpacity
              style={[styles.actionBtn, updating && styles.buttonDisabled]}
              onPress={handleUpdatePhone}
              disabled={updating}
            >
              <Text style={styles.actionBtnText}>{updating ? 'Saving...' : 'Update Phone'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* 5. Bottom Tab Navigation Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentHome')}>
          <Text style={styles.tabIcon}>🏠</Text>
          <Text style={styles.tabLabel}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabItem, styles.tabItemActive]}>
          <Text style={styles.tabIcon}>👤</Text>
          <Text style={[styles.tabLabel, styles.tabLabelActive]}>Profile</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentResults')}>
          <Text style={styles.tabIcon}>📝</Text>
          <Text style={styles.tabLabel}>Academics</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('StudentAlerts')}>
          <Text style={styles.tabIcon}>🔔</Text>
          <Text style={styles.tabLabel}>Alerts</Text>
        </TouchableOpacity>
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={profile.fullName}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  topBar: {
    height: 60,
    backgroundColor: '#1c1f26',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2d35',
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  avatarMini: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  scrollContainer: { flex: 1, padding: 16 },
  heroCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2a2d35',
    marginBottom: 16,
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarLargeText: { color: '#fff', fontSize: 32, fontWeight: '800' },
  heroName: { fontSize: 20, fontWeight: '800', color: '#fff', marginBottom: 4 },
  heroRollNo: { fontSize: 13, color: '#888', marginBottom: 12 },
  badgeRow: { flexDirection: 'row' },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  badgeActive: { backgroundColor: 'rgba(16, 185, 129, 0.15)' },
  badgeAdmitted: { backgroundColor: 'rgba(59, 130, 246, 0.15)' },
  badgeTextActive: { color: '#10b981', fontSize: 11, fontWeight: '700' },
  badgeTextAdmitted: { color: '#3b82f6', fontSize: 11, fontWeight: '700' },
  selectorCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2a2d35',
    marginBottom: 16,
  },
  selectorLabel: { fontSize: 11, color: '#888', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  dropdownContainer: {
    backgroundColor: '#0f1115',
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  dropdownText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  dropdownArrow: { color: '#888', fontSize: 12 },
  accordionHeader: {
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#2a2d35',
    marginBottom: 8,
  },
  accordionTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  accordionToggle: { color: '#888', fontSize: 12 },
  accordionContent: {
    backgroundColor: '#14161d',
    borderWidth: 1,
    borderColor: '#2a2d35',
    borderRadius: 8,
    padding: 16,
    marginTop: -4,
    marginBottom: 12,
  },
  fieldRow: {
    borderBottomWidth: 1,
    borderBottomColor: '#20222a',
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fieldLabel: { color: '#888', fontSize: 13 },
  fieldValue: { color: '#fff', fontSize: 13, fontWeight: '600' },
  editableInput: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#2a2d35',
    width: 150,
    textAlign: 'right',
  },
  actionBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  actionBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  buttonDisabled: { opacity: 0.5 },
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
    paddingBottom: Platform.OS === 'ios' ? 12 : 0,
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
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  avatarHeaderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarMiniText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
