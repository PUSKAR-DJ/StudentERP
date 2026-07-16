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
  BackHandler,
  Modal,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase, SUPABASE_URL } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

const ROLES = ['student', 'faculty', 'head', 'admin', 'exam_cell', 'accounts'];

export default function AdminAccountCreationScreen({ route, navigation }) {
  const [departments, setDepartments] = useState([]);
  const [menuVisible, setMenuVisible] = useState(false);

  // Hardware back returns to admin home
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

  const [sessions, setSessions] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgUserId, setOrgUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('student');
  const [orgUserIdTouched, setOrgUserIdTouched] = useState(false);
  const [showCoursePicker, setShowCoursePicker] = useState(false);

  // Student-specific
  const [studentSessionId, setStudentSessionId] = useState(null);
  const [rollNo, setRollNo] = useState('');
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState(null);

  // Faculty-specific
  const [employeeId, setEmployeeId] = useState('');
  const [facultyDeptIds, setFacultyDeptIds] = useState([]); // array, multi-select

  const [importMode, setImportMode] = useState('single'); // 'single' | 'bulk'
  const [csvText, setCsvText] = useState('');
  const [bulkProgress, setBulkProgress] = useState([]);
  const [importingBulk, setImportingBulk] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    if (orgUserIdTouched) return;
    if (role === 'student' && rollNo.trim()) {
      setOrgUserId(rollNo.trim());
      return;
    }
    if (role === 'faculty' && employeeId.trim()) {
      setOrgUserId(employeeId.trim());
    }
  }, [role, rollNo, employeeId, orgUserIdTouched]);

  async function loadLookups() {
    try {
      const deptRows = await safeQuery(supabase.from('departments').select('id, name, code'));
      const sessRows = await safeQuery(
        supabase.from('sessions').select('id, year, term, is_current').order('year', { ascending: false })
      );
      const courseRows = await safeQuery(
        supabase.from('courses').select('id, name, degree, department_id')
      );
      setDepartments(deptRows || []);
      setSessions(sessRows || []);
      setCourses(courseRows || []);

      const current = (sessRows || []).find((s) => s.is_current);
      if (current) setStudentSessionId(current.id);
      if (courseRows && courseRows.length > 0) setSelectedCourseId(courseRows[0].id);
    } catch (err) {
      setErrorMsg('Failed to load departments/sessions/courses: ' + err.message);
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
    setOrgUserIdTouched(false);
    setFullName('');
    setPhone('');
    setRole('student');
    setStudentSessionId(null);
    setRollNo('');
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

    const finalOrgUserId = orgUserId.trim() || (role === 'student' ? rollNo.trim() : role === 'faculty' ? employeeId.trim() : '');

    // 1. Mandatory presence check
    if (!email.trim() || !password || !finalOrgUserId || !fullName.trim()) {
      setErrorMsg('Email, password, org user ID, and full name are all required.');
      return;
    }

    // 2. Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    // 3. Password strength check
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    // 4. Phone number format validation (if supplied)
    if (phone.trim()) {
      const phoneRegex = /^[0-9+-\s]{8,15}$/;
      if (!phoneRegex.test(phone.trim())) {
        setErrorMsg('Please enter a valid phone number (digits and optional country codes).');
        return;
      }
    }

    // 5. Student-specific validations
    if (role === 'student') {
      if (!studentSessionId || !rollNo.trim()) {
        setErrorMsg('Session and roll number are required for a student account.');
        return;
      }

      const rollNoRegex = /^[A-Z0-9-]{3,30}$/i;
      if (!rollNoRegex.test(rollNo.trim())) {
        setErrorMsg('Roll number must be alphanumeric (3-30 characters).');
        return;
      }
    }

    // 6. Faculty-specific validations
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
          org_user_id: finalOrgUserId,
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          role,
        },
        accessToken
      );

      // Step 2: department/session assignment, only for the two roles
      // that actually need one.
      if (role === 'student') {
        const chosenCourse = courses.find((c) => c.id === selectedCourseId);
        const resolvedDeptId = chosenCourse?.department_id;

        if (!resolvedDeptId) {
          throw new Error('The selected course is not linked to a department. Please seed a department link first.');
        }

        await callEdgeFunction(
          'assign-student-department',
          {
            user_id: created.user_id,
            admission_session_id: studentSessionId,
            department_id: resolvedDeptId,
            roll_no: rollNo.trim(),
            course_id: selectedCourseId,
          },
          accessToken
        );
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

  async function handleBulkImport() {
    if (!csvText.trim()) {
      Alert.alert('Validation Error', 'Please enter some CSV content first.');
      return;
    }

    setImportingBulk(true);
    setBulkProgress([]);
    setErrorMsg(null);

    const lines = csvText.split('\n').map((line) => line.trim()).filter(Boolean);
    const progress = [];

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const accessToken = session.access_token;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Skip header if it contains 'email'
        if (i === 0 && line.toLowerCase().includes('email')) {
          continue;
        }

        const parts = line.split(',').map((p) => p.trim());
        if (parts.length < 5) {
          progress.push({
            line: i + 1,
            status: 'error',
            msg: `Skipped line ${i + 1}: Missing fields. Minimum columns: email,password,org_user_id,full_name,role`,
          });
          setBulkProgress([...progress]);
          continue;
        }

        const [emailVal, pwdVal, orgIdVal, nameVal, roleVal, phoneVal, rollNoVal] = parts;

        // Validation
        if (!emailVal || !pwdVal || !orgIdVal || !nameVal || !roleVal) {
          progress.push({
            line: i + 1,
            status: 'error',
            msg: `Skipped line ${i + 1}: Null values in required fields`,
          });
          setBulkProgress([...progress]);
          continue;
        }

        if (pwdVal.length < 8) {
          progress.push({
            line: i + 1,
            status: 'error',
            msg: `Line ${i + 1}: Password must be at least 8 characters long`,
          });
          setBulkProgress([...progress]);
          continue;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailVal)) {
          progress.push({
            line: i + 1,
            status: 'error',
            msg: `Line ${i + 1} (${emailVal}): Invalid email address`,
          });
          setBulkProgress([...progress]);
          continue;
        }

        try {
          const created = await callEdgeFunction(
            'create-account',
            {
              email: emailVal,
              password: pwdVal,
              org_user_id: orgIdVal,
              full_name: nameVal,
              phone: phoneVal || null,
              role: roleVal.toLowerCase(),
            },
            accessToken
          );

          if (roleVal.toLowerCase() === 'student') {
            const chosenCourse = courses.find((c) => c.id === selectedCourseId);
            const resolvedDeptId = chosenCourse?.department_id;
            const resolvedRollNo = (rollNoVal || orgIdVal).trim();

            if (!resolvedRollNo) {
              progress.push({
                line: i + 1,
                status: 'error',
                msg: `Line ${i + 1}: Missing student roll number. Add a seventh CSV column or reuse org_user_id as roll number.`,
              });
              setBulkProgress([...progress]);
              continue;
            }

            if (resolvedDeptId) {
              await callEdgeFunction(
                'assign-student-department',
                {
                  user_id: created.user_id,
                  admission_session_id: studentSessionId,
                  department_id: resolvedDeptId,
                  roll_no: resolvedRollNo,
                  course_id: selectedCourseId,
                },
                accessToken
              );
            }
          }

          progress.push({
            line: i + 1,
            status: 'success',
            msg: `Successfully onboarded ${nameVal} (${roleVal})`,
          });
        } catch (callErr) {
          progress.push({
            line: i + 1,
            status: 'error',
            msg: `Failed line ${i + 1} (${nameVal || emailVal}): ${callErr.message}`,
          });
        }
        setBulkProgress([...progress]);
      }

      Alert.alert('Import Complete', 'Processed all CSV entries.');
    } catch (err) {
      setErrorMsg(err.message || 'Bulk import failed.');
    } finally {
      setImportingBulk(false);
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
    <>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
          <Text style={styles.title}>Create Account</Text>

          {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {/* Mode Toggle Selector */}
        <View style={styles.modeToggleRow}>
          <TouchableOpacity
            style={[styles.modeToggleBtn, importMode === 'single' && styles.modeToggleActive]}
            onPress={() => setImportMode('single')}
          >
            <Text style={[styles.modeToggleText, importMode === 'single' && styles.modeToggleTextActive]}>
              Single Onboard
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeToggleBtn, importMode === 'bulk' && styles.modeToggleActive]}
            onPress={() => setImportMode('bulk')}
          >
            <Text style={[styles.modeToggleText, importMode === 'bulk' && styles.modeToggleTextActive]}>
              Bulk CSV Import
            </Text>
          </TouchableOpacity>
        </View>

        {importMode === 'single' ? (
          <>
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

                <Text style={styles.label}>Course Allocation</Text>
                {courses.length === 0 ? (
                  <Text style={styles.hintText}>No courses registered. Seed them first.</Text>
                ) : (
                  <>
                    <TouchableOpacity
                      style={[styles.input, styles.dropdownButton]}
                      onPress={() => setShowCoursePicker(true)}
                    >
                      <Text style={styles.dropdownButtonText}>
                        {courses.find((c) => c.id === selectedCourseId)
                          ? `${courses.find((c) => c.id === selectedCourseId).degree} (${courses.find((c) => c.id === selectedCourseId).name})`
                          : 'Choose a course allocation'}
                      </Text>
                    </TouchableOpacity>
                    <Text style={styles.hintText}>
                      Select the academic program that determines the student's department and curriculum.
                    </Text>
                  </>
                )}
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
          </>
        ) : (
          <>
            <Text style={styles.label}>CSV Input Data</Text>
            <Text style={styles.hintText}>
              Format: email, temporary_password, org_user_id, full_name, role, phone (optional), roll_no (optional)
              {"\n"}Note: Student roles will automatically assign to the currently selected Admission Session and Course Allocation below.
            </Text>

            <TextInput
              style={[styles.input, styles.textArea]}
              value={csvText}
              onChangeText={setCsvText}
              placeholder="e.g. amit@snu.in,Pass123,CSE001,Amit Kumar,student,+919999999999"
              placeholderTextColor="#666"
              multiline
              numberOfLines={8}
            />

            {/* Target Selectors for Student bulk mapping */}
            <Text style={styles.label}>Admission Session (For Student Imports)</Text>
            <View style={styles.pillRow}>
              {sessions.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.pill, studentSessionId === s.id && styles.pillActive]}
                  onPress={() => setStudentSessionId(s.id)}
                >
                  <Text style={[styles.pillText, studentSessionId === s.id && styles.pillTextActive]}>
                    {s.term} {s.year}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Course Allocation (For Student Imports)</Text>
            <View style={styles.pillRow}>
              {courses.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.pill, selectedCourseId === c.id && styles.pillActive]}
                  onPress={() => setSelectedCourseId(c.id)}
                >
                  <Text style={[styles.pillText, selectedCourseId === c.id && styles.pillTextActive]}>
                    {c.degree} ({c.name})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.submitButton, importingBulk && styles.submitButtonDisabled]}
              onPress={handleBulkImport}
              disabled={importingBulk}
            >
              {importingBulk ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitButtonText}>Onboard Bulk Accounts</Text>
              )}
            </TouchableOpacity>

            {bulkProgress.length > 0 && (
              <View style={styles.progressCard}>
                <Text style={styles.progressHeader}>Import Summary Logs</Text>
                {bulkProgress.map((prog, idx) => (
                  <View key={idx} style={styles.logRow}>
                    <Text
                      style={[
                        styles.logStatus,
                        prog.status === 'success' ? styles.logSuccess : styles.logError,
                      ]}
                    >
                      {prog.status.toUpperCase()}
                    </Text>
                    <Text style={styles.logText}>{prog.msg}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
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
  modeToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#1c1f26',
    borderRadius: 8,
    padding: 4,
    marginBottom: 16,
  },
  modeToggleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 6,
  },
  modeToggleActive: {
    backgroundColor: '#3b82f6',
  },
  modeToggleText: {
    color: '#888',
    fontSize: 13,
    fontWeight: '600',
  },
  modeToggleTextActive: {
    color: '#fff',
  },
  textArea: {
    minHeight: 120,
    textAlignVertical: 'top',
    marginTop: 6,
  },
  hintText: {
    color: '#888',
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 10,
  },
  progressCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  progressHeader: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 12,
  },
  logRow: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'center',
    gap: 8,
  },
  logStatus: {
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    minWidth: 65,
    textAlign: 'center',
  },
  logSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    color: '#10b981',
  },
  logError: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    color: '#ef4444',
  },
  logText: {
    color: '#ccc',
    fontSize: 12,
    flex: 1,
  },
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
