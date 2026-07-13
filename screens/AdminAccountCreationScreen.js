// screens/AdminAccountCreationScreen.js
//
// Wraps three Edge Functions (create-account, then either
// assign-student-department or assign-faculty-departments) into one
// form, so onboarding a new user no longer requires Postman.
//
// Note: Head, Admin, Exam Cell, and Accounts roles only need
// create-account (identity + role) — no department/session assignment
// step exists for them, since only Student and Faculty are scoped to
// departments in this schema.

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
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase, SUPABASE_URL } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

const ROLES = ['student', 'faculty', 'head', 'admin', 'exam_cell', 'accounts'];

export default function AdminAccountCreationScreen({ route, navigation, onBack }) {
  const [departments, setDepartments] = useState([]);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }
  const [sessions, setSessions] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgUserId, setOrgUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('student');

  // Student-specific
  const [studentDeptId, setStudentDeptId] = useState(null);
  const [studentSessionId, setStudentSessionId] = useState(null);
  const [rollNo, setRollNo] = useState('');
  const [totalFees, setTotalFees] = useState('0');
  const [feesPerSem, setFeesPerSem] = useState('0');

  // Faculty-specific
  const [employeeId, setEmployeeId] = useState('');
  const [facultyDeptIds, setFacultyDeptIds] = useState([]); // array, multi-select

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    loadLookups();
  }, []);

  async function loadLookups() {
    try {
      const deptRows = await safeQuery(supabase.from('departments').select('id, name, code'));
      const sessRows = await safeQuery(
        supabase.from('sessions').select('id, year, term, is_current').order('year', { ascending: false })
      );
      setDepartments(deptRows || []);
      setSessions(sessRows || []);

      const current = (sessRows || []).find((s) => s.is_current);
      if (current) setStudentSessionId(current.id);
    } catch (err) {
      setErrorMsg('Failed to load departments/sessions: ' + err.message);
    } finally {
      setLoadingLookups(false);
    }
  }

  function toggleFacultyDept(deptId) {
    setFacultyDeptIds((prev) =>
      prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId]
    );
  }

  function resetForm() {
    setEmail('');
    setPassword('');
    setOrgUserId('');
    setFullName('');
    setPhone('');
    setRole('student');
    setStudentDeptId(null);
    setRollNo('');
    setTotalFees('0');
    setFeesPerSem('0');
    setEmployeeId('');
    setFacultyDeptIds([]);
  }

  async function callEdgeFunction(name, body, accessToken) {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `${name} failed`);
    }
    return result;
  }

  async function handleSubmit() {
    setErrorMsg(null);

    if (!email.trim() || !password || !orgUserId.trim() || !fullName.trim()) {
      setErrorMsg('Email, password, org user ID, and full name are all required.');
      return;
    }
    if (role === 'student' && (!studentDeptId || !studentSessionId || !rollNo.trim())) {
      setErrorMsg('Department, session, and roll number are required for a student account.');
      return;
    }
    if (role === 'faculty' && (!employeeId.trim() || facultyDeptIds.length === 0)) {
      setErrorMsg('Employee ID and at least one department are required for a faculty account.');
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const accessToken = session.access_token;

      // Step 1: identity + role, always.
      const created = await callEdgeFunction(
        'create-account',
        {
          email: email.trim(),
          password,
          org_user_id: orgUserId.trim(),
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          role,
        },
        accessToken
      );

      // Step 2: department/session assignment, only for the two roles
      // that actually need one.
      if (role === 'student') {
        await callEdgeFunction(
          'assign-student-department',
          {
            user_id: created.user_id,
            admission_session_id: studentSessionId,
            department_id: studentDeptId,
            roll_no: rollNo.trim(),
          },
          accessToken
        );

        // Update total_fees and fees_per_sem directly in the students table
        const { error: updateErr } = await supabase
          .from('students')
          .update({
            total_fees: parseFloat(totalFees || '0'),
            fees_per_sem: parseFloat(feesPerSem || '0'),
          })
          .eq('id', created.user_id);

        if (updateErr) throw updateErr;
      } else if (role === 'faculty') {
        await callEdgeFunction(
          'assign-faculty-departments',
          {
            user_id: created.user_id,
            employee_id: employeeId.trim(),
            department_ids: facultyDeptIds,
          },
          accessToken
        );
      }

      Alert.alert('Account created', `${orgUserId} (${role}) created successfully.`);
      resetForm();
    } catch (err) {
      setErrorMsg(err.message || 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingLookups) {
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
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
        <TouchableOpacity onPress={handleBack}>
          <Text style={styles.backLink}>{'< Back'}</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Create Account</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        <Text style={styles.label}>Role</Text>
        <View style={styles.pillRow}>
          {ROLES.map((r) => (
            <TouchableOpacity
              key={r}
              style={[styles.pill, role === r && styles.pillActive]}
              onPress={() => setRole(r)}
            >
              <Text style={[styles.pillText, role === r && styles.pillTextActive]}>{r}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Email (login)</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="student1@studenterp.internal"
          placeholderTextColor="#666"
        />

        <Text style={styles.label}>Temporary Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          placeholderTextColor="#666"
          secureTextEntry
        />

        <Text style={styles.label}>Org User ID</Text>
        <TextInput
          style={styles.input}
          value={orgUserId}
          onChangeText={setOrgUserId}
          placeholder="CSE2026002"
          placeholderTextColor="#666"
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Full Name</Text>
        <TextInput
          style={styles.input}
          value={fullName}
          onChangeText={setFullName}
          placeholder="Full name"
          placeholderTextColor="#666"
        />

        <Text style={styles.label}>Phone (optional)</Text>
        <TextInput
          style={styles.input}
          value={phone}
          onChangeText={setPhone}
          placeholder="Phone number"
          placeholderTextColor="#666"
          keyboardType="phone-pad"
        />

        {role === 'student' && (
          <>
            <Text style={styles.label}>Department</Text>
            <View style={styles.pillRow}>
              {departments.map((d) => (
                <TouchableOpacity
                  key={d.id}
                  style={[styles.pill, studentDeptId === d.id && styles.pillActive]}
                  onPress={() => setStudentDeptId(d.id)}
                >
                  <Text style={[styles.pillText, studentDeptId === d.id && styles.pillTextActive]}>
                    {d.code}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Session (admission)</Text>
            <View style={styles.pillRow}>
              {sessions.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.pill, studentSessionId === s.id && styles.pillActive]}
                  onPress={() => setStudentSessionId(s.id)}
                >
                  <Text
                    style={[styles.pillText, studentSessionId === s.id && styles.pillTextActive]}
                  >
                    {s.term} {s.year}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Roll No</Text>
            <TextInput
              style={styles.input}
              value={rollNo}
              onChangeText={setRollNo}
              placeholder="CSE2026002"
              placeholderTextColor="#666"
              autoCapitalize="characters"
            />

            <Text style={styles.label}>Total Course Fees (₹)</Text>
            <TextInput
              style={styles.input}
              value={totalFees}
              onChangeText={setTotalFees}
              placeholder="400000"
              placeholderTextColor="#666"
              keyboardType="numeric"
            />

            <Text style={styles.label}>Fees Per Semester (₹)</Text>
            <TextInput
              style={styles.input}
              value={feesPerSem}
              onChangeText={setFeesPerSem}
              placeholder="50000"
              placeholderTextColor="#666"
              keyboardType="numeric"
            />
          </>
        )}

        {role === 'faculty' && (
          <>
            <Text style={styles.label}>Employee ID</Text>
            <TextInput
              style={styles.input}
              value={employeeId}
              onChangeText={setEmployeeId}
              placeholder="FAC002"
              placeholderTextColor="#666"
              autoCapitalize="characters"
            />

            <Text style={styles.label}>Departments (tap to select, multiple allowed)</Text>
            <View style={styles.pillRow}>
              {departments.map((d) => (
                <TouchableOpacity
                  key={d.id}
                  style={[styles.pill, facultyDeptIds.includes(d.id) && styles.pillActive]}
                  onPress={() => toggleFacultyDept(d.id)}
                >
                  <Text
                    style={[
                      styles.pillText,
                      facultyDeptIds.includes(d.id) && styles.pillTextActive,
                    ]}
                  >
                    {d.code}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <TouchableOpacity
          style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>Create Account</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f1115',
  },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 16 },
  label: { color: '#888', fontSize: 12, marginTop: 14, marginBottom: 6 },
  input: {
    backgroundColor: '#1c1f26',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    backgroundColor: '#1c1f26',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
  },
  pillActive: { backgroundColor: '#3b82f6' },
  pillText: { color: '#aaa', fontSize: 13 },
  pillTextActive: { color: '#fff', fontWeight: '600' },
  submitButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 28,
  },
  submitButtonDisabled: { opacity: 0.6 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#ff6b6b', marginBottom: 12, fontSize: 14 },
});
