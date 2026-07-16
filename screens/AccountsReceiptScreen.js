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
  Linking,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase, SUPABASE_URL } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';

export default function AccountsReceiptScreen({ route, feeId: propFeeId, receiptId: propReceiptId }) {
  const feeId = propFeeId || route?.params?.feeId;
  const receiptId = propReceiptId || route?.params?.receiptId;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [receiptData, setReceiptData] = useState(null);

  useEffect(() => {
    loadReceiptDetails();
  }, [feeId, receiptId]);

  async function loadReceiptDetails() {
    setLoading(true);
    setErrorMsg(null);
    try {
      // If a receiptId provided, load that receipt. Otherwise, load latest receipt for the feeId
      let receiptRow = null;
      if (receiptId) {
        receiptRow = await safeQuery(
          supabase.from('fee_receipts').select('id, fee_id, receipt_no, amount_paid, payment_mode, notes, created_by, created_at').eq('id', receiptId).single()
        );
      } else if (feeId) {
        const rows = await safeQuery(
          supabase.from('fee_receipts').select('id, fee_id, receipt_no, amount_paid, payment_mode, notes, created_by, created_at').eq('fee_id', feeId).order('created_at', { ascending: false }).limit(1)
        );
        receiptRow = (rows || [])[0] || null;
      }

      if (!receiptRow) throw new Error('Receipt not found.');

      // Fetch fee record
      const fee = await safeQuery(
        supabase
          .from('fees')
          .select('id, student_id, session_id, amount_due, amount_paid, status, updated_at, sessions(year, term)')
          .eq('id', receiptRow.fee_id)
          .single()
      );

      // Fetch student name, roll number and total fees/per sem fee configuration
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
        receiptNo: receiptRow.receipt_no,
        studentName: profile.full_name,
        rollNo: studentSession?.roll_no || profile.org_user_id || 'N/A',
        department: studentSession?.departments?.name || 'N/A',
        session: `${fee.sessions.term} ${fee.sessions.year}`,
        amountDue: parseFloat(fee.amount_due).toFixed(2),
        amountPaid: parseFloat(receiptRow.amount_paid).toFixed(2),
        balance: (parseFloat(fee.amount_due) - parseFloat(fee.amount_paid)).toFixed(2),
        totalFees: parseFloat(studentFees?.courses?.total_fees || 0).toFixed(2),
        feesPerSem: parseFloat(studentFees?.courses?.fees_per_sem || 0).toFixed(2),
        status: fee.status,
        date: new Date(receiptRow.created_at).toLocaleString(),
        paymentMode: receiptRow.payment_mode,
        notes: receiptRow.notes,
        receiptId: receiptRow.id,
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
        message: `Student ERP Fee Receipt\n-----------------------\nReceipt No: ${receiptData.receiptNo}\nStudent: ${receiptData.studentName} (${receiptData.rollNo})\nSession: ${receiptData.session}\nAmount Paid: ₹${receiptData.amountPaid}\nOutstanding Balance: ₹${receiptData.balance}\nStatus: ${receiptData.status.toUpperCase()}\nPayment Mode: ${receiptData.paymentMode || 'N/A'}\nNotes: ${receiptData.notes || ''}\nDate: ${receiptData.date}\nReceipt ID: ${receiptData.receiptId}`,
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
      </View>
    );
  }

  return (
    <View style={styles.container}>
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

      <TouchableOpacity
        style={[styles.shareButton, { backgroundColor: '#10b981', marginTop: 12 }]}
        onPress={() => {
          // Open the server-rendered printable HTML receipt. Requires the server function 'create-receipt-html' to be deployed.
          const url = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/create-receipt-html?receipt_id=${receiptData.receiptId}`;
          Linking.openURL(url).catch((e) => console.log('Failed to open receipt URL', e));
        }}
      >
        <Text style={styles.shareText}>🖨️ Open Printable Receipt</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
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
});
