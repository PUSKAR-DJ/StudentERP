// screens/StudentFeesScreen.js
//
// Student view of fee status, balances, and history. Filtered by student_id = auth.uid()
// under RLS (fees_select_scoped).

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

export default function StudentFeesScreen({ route, navigation }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [feeStats, setFeeStats] = useState({ totalDue: 0, totalPaid: 0, pending: 0 });
  const [feeRecords, setFeeRecords] = useState([]);
  const [admissionFees, setAdmissionFees] = useState({ totalFees: 0, feesPerSem: 0 });
  const [menuVisible, setMenuVisible] = useState(false);
  const [userName, setUserName] = useState('');

  // Hardware back: goBack (sub-screen navigated from Home)
  useEffect(() => {
    const backAction = () => { navigation.goBack(); return true; };
    const sub = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    loadFees();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        supabase.from('profiles').select('full_name').eq('id', user.id).single()
          .then(({ data }) => { if (data) setUserName(data.full_name || ''); });
      }
    });
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: 'My Fee Status',
      headerRight: () => (
        <TouchableOpacity
          style={styles.avatarHeaderBtn}
          onPress={() => setMenuVisible(true)}
        >
          <Text style={styles.avatarMiniText}>{(userName || 'U').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, userName]);

  async function loadFees() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Fetch student admission fees
      const { data: userData } = await supabase.auth.getUser();
      const currentUserId = userData?.user?.id;
      if (currentUserId) {
        const studentFees = await safeQuery(
          supabase.from('students').select('courses(total_fees, fees_per_sem)').eq('id', currentUserId).single()
        );
        if (studentFees) {
          setAdmissionFees({
            totalFees: parseFloat(studentFees.courses?.total_fees || 0).toFixed(2),
            feesPerSem: parseFloat(studentFees.courses?.fees_per_sem || 0).toFixed(2),
          });
        }
      }

      // 2. Fetch fee session records (scoped by RLS to the student)
      const rows = await safeQuery(
        supabase
          .from('fees')
          .select('id, amount_due, amount_paid, status, session_id, sessions(year, term)')
      );

      if (!rows || rows.length === 0) {
        setFeeRecords([]);
        setFeeStats({ totalDue: 0, totalPaid: 0, pending: 0 });
        setLoading(false);
        return;
      }

      // 3. Fetch receipts for these fee rows so we can show last payment and receipt links
      const feeIds = rows.map((r) => r.id);
      const { data: receipts } = await supabase
        .from('fee_receipts')
        .select('id, fee_id, amount_paid, receipt_no, created_at')
        .in('fee_id', feeIds)
        .order('created_at', { ascending: false });

      const lastReceiptByFee = {};
      if (receipts && receipts.length) {
        for (const rc of receipts) {
          if (!lastReceiptByFee[rc.fee_id]) lastReceiptByFee[rc.fee_id] = rc;
        }
      }

      // Compute statistics and determine blocking for future sessions
      let totalDue = 0;
      let totalPaid = 0;

      // Define term order for sorting
      const termOrder = { Autumn: 0, Spring: 1 };

      // Prepare enriched records
      const enriched = rows.map((r) => {
        const due = parseFloat(r.amount_due) || 0;
        const paid = parseFloat(r.amount_paid) || 0;
        totalDue += due;
        totalPaid += paid;

        return {
          id: r.id,
          amount_due: due.toFixed(2),
          amount_paid: paid.toFixed(2),
          balance: (due - paid).toFixed(2),
          status: r.status,
          sessionId: r.session_id,
          sessionYear: r.sessions?.year,
          sessionTerm: r.sessions?.term,
          sessionName: `${r.sessions?.term} ${r.sessions?.year}`,
          lastReceipt: lastReceiptByFee[r.id] || null,
        };
      });

      // Sort by session chronological order (year, term)
      enriched.sort((a, b) => {
        if (a.sessionYear !== b.sessionYear) return a.sessionYear - b.sessionYear;
        return (termOrder[a.sessionTerm] || 0) - (termOrder[b.sessionTerm] || 0);
      });

      // Find first unpaid session index (status !== 'paid')
      const firstUnpaidIndex = enriched.findIndex((r) => r.status !== 'paid');

      // Mark blocked: any session after the first unpaid one is blocked from paying
      const formattedRecords = enriched.map((r, idx) => ({
        ...r,
        blockedFromPaying: firstUnpaidIndex >= 0 ? idx > firstUnpaidIndex : false,
      }));

      setFeeRecords(formattedRecords);
      setFeeStats({
        totalDue: totalDue.toFixed(2),
        totalPaid: totalPaid.toFixed(2),
        pending: (totalDue - totalPaid).toFixed(2),
      });
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load fee information.');
    } finally {
      setLoading(false);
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
    <>
      <View style={styles.container}>
        <Text style={styles.title}>My Fee Status</Text>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        {/* Admission Course Fee Layout Info */}
        <View style={styles.admissionsBox}>
          <View style={styles.admColumn}>
            <Text style={styles.admLbl}>Total Course Fee</Text>
            <Text style={styles.admVal}>₹{parseFloat(admissionFees.totalFees).toLocaleString('en-IN')}</Text>
          </View>
          <View style={[styles.admColumn, { borderLeftWidth: 1, borderColor: '#2a2d35' }]}>
            <Text style={styles.admLbl}>Semester Fee Set</Text>
            <Text style={styles.admVal}>₹{parseFloat(admissionFees.feesPerSem).toLocaleString('en-IN')}</Text>
          </View>
        </View>

        {feeRecords.length === 0 ? (
          <Text style={styles.emptyText}>No fee records found.</Text>
        ) : (
          <>
            {/* Summary Dashboard Card */}
            <View style={styles.summaryCard}>
              <View style={styles.statColumn}>
                <Text style={styles.statLabel}>Total Due</Text>
                <Text style={styles.statValue}>₹{parseFloat(feeStats.totalDue).toLocaleString('en-IN')}</Text>
              </View>
              <View style={[styles.statColumn, styles.borderLeftRight]}>
                <Text style={styles.statLabel}>Total Paid</Text>
                <Text style={[styles.statValue, { color: '#4ade80' }]}>₹{parseFloat(feeStats.totalPaid).toLocaleString('en-IN')}</Text>
              </View>
              <View style={styles.statColumn}>
                <Text style={styles.statLabel}>Outstanding</Text>
                <Text style={[styles.statValue, { color: '#ff6b6b' }]}>₹{parseFloat(feeStats.pending).toLocaleString('en-IN')}</Text>
              </View>
            </View>

            {/* Fee Records List */}
            <Text style={styles.sectionHeader}>Session Breakdown</Text>
            <FlatList
              data={feeRecords}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingBottom: 40 }}
              renderItem={({ item }) => (
                <View style={styles.feeCard}>
                  <View style={styles.feeCardHeader}>
                    <Text style={styles.sessionTitle}>{item.sessionName}</Text>
                    <View style={[styles.statusBadge, styles[`status_${item.status}`]]}>
                      <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
                    </View>
                  </View>

                  <View style={styles.feeDetailsRow}>
                    <View>
                      <Text style={styles.detailLabel}>Amount Due</Text>
                      <Text style={styles.detailValue}>₹{parseFloat(item.amount_due).toLocaleString('en-IN')}</Text>
                    </View>
                    <View>
                      <Text style={styles.detailLabel}>Paid</Text>
                      <Text style={[styles.detailValue, { color: '#4ade80' }]}>₹{parseFloat(item.amount_paid).toLocaleString('en-IN')}</Text>
                    </View>
                    <View>
                      <Text style={styles.detailLabel}>Balance</Text>
                      <Text style={[styles.detailValue, { color: '#ff6b6b' }]}>₹{parseFloat(item.balance).toLocaleString('en-IN')}</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
                    {item.lastReceipt ? (
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#374151', marginRight: 8 }]}
                        onPress={() => navigation.navigate('AccountsReceipt', { receiptId: item.lastReceipt.id })}
                      >
                        <Text style={styles.actionText}>View Receipt</Text>
                      </TouchableOpacity>
                    ) : null}

                    {item.status !== 'paid' ? (
                      item.blockedFromPaying ? (
                        <View style={[styles.actionBtn, { backgroundColor: '#6b7280', paddingVertical: 10 }]}> 
                          <Text style={[styles.actionText, { opacity: 0.9 }]}>Locked — Clear earlier dues</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: '#3b82f6' }]}
                          onPress={() => navigation.navigate('AccountsFees', { prefillFeeId: item.id })}
                        >
                          <Text style={styles.actionText}>Pay Now</Text>
                        </TouchableOpacity>
                      )
                    ) : null}
                  </View>
                </View>
              )}
            />
          </>
        )}
      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={userName}
        roleLabel="Student Account"
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  admissionsBox: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  admColumn: { alignItems: 'center', flex: 1 },
  admLbl: { color: '#888', fontSize: 10, marginBottom: 4 },
  admVal: { color: '#3b82f6', fontSize: 14, fontWeight: '700' },
  summaryCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 24,
  },
  statColumn: { alignItems: 'center', flex: 1 },
  borderLeftRight: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#2a2d35',
  },
  statLabel: { color: '#888', fontSize: 11, marginBottom: 4 },
  statValue: { color: '#fff', fontSize: 15, fontWeight: '700' },
  sectionHeader: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 12 },
  feeCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  feeCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#2a2d35',
    paddingBottom: 10,
    marginBottom: 10,
  },
  sessionTitle: { color: '#fff', fontWeight: '700', fontSize: 14 },
  statusBadge: {
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  status_paid: { backgroundColor: '#1d3d2b' },
  status_partial: { backgroundColor: '#3f3a1f' },
  status_due: { backgroundColor: '#4a3f1f' },
  status_overdue: { backgroundColor: '#4a1f1f' },
  statusText: { color: '#fff', fontWeight: '700', fontSize: 10 },
  feeDetailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: { color: '#888', fontSize: 11, marginBottom: 2 },
  detailValue: { color: '#ddd', fontSize: 13, fontWeight: '600' },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 40 },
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
  actionBtn: {
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  actionText: { color: '#fff', fontWeight: '700' },
});
