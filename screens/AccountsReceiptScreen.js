// screens/AccountsReceiptScreen.js
//
// Accounts role: Printable-style digital payment receipt screen.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Share,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function AccountsReceiptScreen({ route, navigation, feeId: propFeeId, onBack }) {
  const feeId = propFeeId || route?.params?.feeId;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [receiptData, setReceiptData] = useState(null);

  function handleBack() {
    if (typeof onBack === 'function') {
      onBack();
    } else if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  }

  useEffect(() => {
    loadReceiptDetails();
  }, [feeId]);

  async function loadReceiptDetails() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Fetch fee record with session details
      const fee = await safeQuery(
        supabase
          .from('fees')
          .select('id, student_id, session_id, amount_due, amount_paid, status, updated_at, sessions(year, term)')
          .eq('id', feeId)
          .single()
      );

      // 2. Fetch student name, roll number and total fees/per sem fee configuration
      const [profile, studentSession, studentFees] = await Promise.all([
        safeQuery(supabase.from('profiles').select('full_name, org_user_id').eq('id', fee.student_id).single()),
        safeQuery(
          supabase
            .from('student_sessions')
            .select('roll_no, departments(name)')
            .eq('student_id', fee.student_id)
            .eq('session_id', fee.session_id)
            .maybeSingle()
        ),
        safeQuery(supabase.from('students').select('courses(total_fees, fees_per_sem)').eq('id', fee.student_id).single()),
      ]);

      setReceiptData({
        receiptNo: `REC-2026-${100000 + parseInt(fee.id)}`,
        studentName: profile.full_name,
        rollNo: studentSession?.roll_no || profile.org_user_id || 'N/A',
        department: studentSession?.departments?.name || 'N/A',
        session: `${fee.sessions.term} ${fee.sessions.year}`,
        amountDue: parseFloat(fee.amount_due).toFixed(2),
        amountPaid: parseFloat(fee.amount_paid).toFixed(2),
        balance: (parseFloat(fee.amount_due) - parseFloat(fee.amount_paid)).toFixed(2),
        totalFees: parseFloat(studentFees?.courses?.total_fees || 0).toFixed(2),
        feesPerSem: parseFloat(studentFees?.courses?.fees_per_sem || 0).toFixed(2),
        status: fee.status,
        date: new Date(fee.updated_at).toLocaleString(),
      });
    } catch (err) {
      setErrorMsg(err.message || 'Failed to generate receipt.');
    } finally {
      setLoading(false);
    }
  }

  async function handleShareReceipt() {
    if (!receiptData) return;
    try {
      await Share.share({
        message: `Student ERP Fee Receipt\n-----------------------\nReceipt No: ${receiptData.receiptNo}\nStudent: ${receiptData.studentName} (${receiptData.rollNo})\nSession: ${receiptData.session}\nTotal Course Fee Set: ₹${receiptData.totalFees}\nSemester Fee Set: ₹${receiptData.feesPerSem}\nAmount Paid: ₹${receiptData.amountPaid}\nOutstanding Balance: ₹${receiptData.balance}\nStatus: ${receiptData.status.toUpperCase()}\nDate: ${receiptData.date}`,
      });
    } catch (error) {
      console.log('Share error:', error.message);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (errorMsg) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{errorMsg}</Text>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <Text style={styles.backText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={handleBack}>
        <Text style={styles.backLink}>{'< Back'}</Text>
      </TouchableOpacity>

      <Text style={styles.title}>Payment Receipt</Text>

      {/* Invoice Card Container */}
      <View style={styles.receiptContainer}>
        {/* Invoice Header */}
        <View style={styles.receiptHeader}>
          <Text style={styles.orgName}>STUDENT ERP SERVICES</Text>
          <Text style={styles.receiptLabel}>OFFICIAL PAYMENT RECEIPT</Text>
        </View>

        {/* Receipt Details Block */}
        <View style={styles.detailsBlock}>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Receipt No:</Text>
            <Text style={[styles.val, { fontWeight: '700' }]}>{receiptData.receiptNo}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Date/Time:</Text>
            <Text style={styles.val}>{receiptData.date}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Student Name:</Text>
            <Text style={styles.val}>{receiptData.studentName}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Roll Number / ID:</Text>
            <Text style={styles.val}>{receiptData.rollNo}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Department:</Text>
            <Text style={styles.val}>{receiptData.department}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Academic Session:</Text>
            <Text style={styles.val}>{receiptData.session}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Total Course Fee:</Text>
            <Text style={[styles.val, { color: '#3b82f6' }]}>₹{parseFloat(receiptData.totalFees).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.lbl}>Semester Fee Set:</Text>
            <Text style={[styles.val, { color: '#3b82f6' }]}>₹{parseFloat(receiptData.feesPerSem).toLocaleString('en-IN')}</Text>
          </View>
        </View>

        {/* Table representation */}
        <View style={styles.tableHeader}>
          <Text style={styles.thCol}>Description</Text>
          <Text style={[styles.thCol, { textAlign: 'right' }]}>Amount</Text>
        </View>

        <View style={styles.tableRow}>
          <Text style={styles.tdCol}>Tuition / Academic Fees (Current Sem)</Text>
          <Text style={[styles.tdCol, { textAlign: 'right' }]}>₹{receiptData.amountDue}</Text>
        </View>

        <View style={styles.totalsBlock}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalLbl}>Total Paid:</Text>
            <Text style={[styles.totalVal, { color: '#4ade80' }]}>₹{receiptData.amountPaid}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalLbl}>Outstanding Balance:</Text>
            <Text style={[styles.totalVal, { color: '#ff6b6b' }]}>₹{receiptData.balance}</Text>
          </View>
          <View style={styles.totalsRow}>
            <Text style={styles.totalLbl}>Payment Status:</Text>
            <Text style={[styles.totalVal, { fontWeight: '700' }]}>{receiptData.status.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.footerNote}>
          <Text style={styles.footerText}>This is a system generated document. No signature required.</Text>
        </View>
      </View>

      {/* Share / PDF trigger buttons */}
      <TouchableOpacity style={styles.shareButton} onPress={handleShareReceipt}>
        <Text style={styles.shareText}>📤 Share Receipt</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  backLink: { color: '#3b82f6', fontSize: 14, marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  receiptContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  receiptHeader: {
    borderBottomWidth: 2,
    borderBottomColor: '#2b2d42',
    paddingBottom: 14,
    marginBottom: 16,
    alignItems: 'center',
  },
  orgName: { color: '#2b2d42', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  receiptLabel: { color: '#8d99ae', fontSize: 11, fontWeight: '700', marginTop: 4 },
  detailsBlock: {
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  lbl: { color: '#8d99ae', fontSize: 12, fontWeight: '500' },
  val: { color: '#2b2d42', fontSize: 12, fontWeight: '600' },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#edf2f7',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
  },
  thCol: { color: '#2b2d42', fontSize: 11, fontWeight: '700', flex: 1 },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#edf2f7',
  },
  tdCol: { color: '#2b2d42', fontSize: 12, flex: 1 },
  totalsBlock: {
    marginTop: 14,
    borderTopWidth: 2,
    borderTopColor: '#edf2f7',
    paddingTop: 10,
    alignItems: 'flex-end',
    width: '100%',
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '60%',
    paddingVertical: 3,
  },
  totalLbl: { color: '#8d99ae', fontSize: 11, fontWeight: '600' },
  totalVal: { color: '#2b2d42', fontSize: 12, fontWeight: '700' },
  footerNote: {
    marginTop: 24,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#edf2f7',
    paddingTop: 10,
  },
  footerText: { color: '#8d99ae', fontSize: 9, textAlign: 'center' },
  shareButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  shareText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  error: { color: '#ff6b6b', textAlign: 'center', marginBottom: 12 },
  backButton: { backgroundColor: '#3b3f4a', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 20 },
  backText: { color: '#fff' },
});
