// screens/AccountsHomeScreen.js
//
// Accounts role dashboard. Swaps between:
// - Manage Fees
// - Financial Reports
// - Fee Audit Logs
// - Receipt Generation

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabaseClient';
import AccountsFeesScreen from './AccountsFeesScreen';
import AccountsReportsScreen from './AccountsReportsScreen';
import AccountsAuditScreen from './AccountsAuditScreen';
import AccountsReceiptScreen from './AccountsReceiptScreen';

export default function AccountsHomeScreen({ userId, fullName }) {
  const [activeScreen, setActiveScreen] = useState(null); // null | 'fees' | 'reports' | 'audit' | 'receipt'
  const [receiptFeeId, setReceiptFeeId] = useState(null);

  function goBack() {
    setActiveScreen(null);
  }

  function handleOpenReceipt(feeId) {
    setReceiptFeeId(feeId);
    setActiveScreen('receipt');
  }

  if (activeScreen === 'fees') {
    return (
      <AccountsFeesScreen
        userId={userId}
        onViewReceipt={handleOpenReceipt}
        onBack={goBack}
      />
    );
  }
  if (activeScreen === 'reports') {
    return <AccountsReportsScreen onBack={goBack} />;
  }
  if (activeScreen === 'audit') {
    return <AccountsAuditScreen onBack={goBack} />;
  }
  if (activeScreen === 'receipt' && receiptFeeId) {
    return <AccountsReceiptScreen feeId={receiptFeeId} onBack={() => setActiveScreen('fees')} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Hi, {fullName}</Text>
      <Text style={styles.roleSub}>Finance & Accounts Officer</Text>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('fees')}>
        <Text style={styles.actionEmoji}>💵</Text>
        <View>
          <Text style={styles.actionButtonText}>Manage Fees</Text>
          <Text style={styles.actionHint}>Search students and adjust due/paid fees</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('reports')}>
        <Text style={styles.actionEmoji}>📊</Text>
        <View>
          <Text style={styles.actionButtonText}>Financial Reports</Text>
          <Text style={styles.actionHint}>Session billing and collection statistics</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => setActiveScreen('audit')}>
        <Text style={styles.actionEmoji}>📜</Text>
        <View>
          <Text style={styles.actionButtonText}>Fee Audit Logs</Text>
          <Text style={styles.actionHint}>Trace corrections, reasons, and editors</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.signOutButton} onPress={() => supabase.auth.signOut()}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', padding: 20 },
  greeting: { fontSize: 22, fontWeight: '700', color: '#fff' },
  roleSub: { color: '#3b82f6', fontSize: 13, fontWeight: '600', marginBottom: 24 },
  actionButton: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  actionEmoji: { fontSize: 24 },
  actionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  actionHint: { color: '#888', fontSize: 12, marginTop: 2 },
  signOutButton: {
    marginTop: 'auto',
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  signOutText: { color: '#888', fontSize: 13 },
});
