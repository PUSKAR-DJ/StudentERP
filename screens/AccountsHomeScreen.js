// screens/AccountsHomeScreen.js
//
// Accounts role dashboard. Swaps between:
// - Manage Fees
// - Financial Reports
// - Fee Audit Logs
// - Receipt Generation

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, BackHandler } from 'react-native';
import GlassMenu from '../components/GlassMenu';

export default function AccountsHomeScreen({ route, navigation }) {
  const { userId, fullName } = route.params || {};
  const [menuVisible, setMenuVisible] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: 'Accounts Dashboard',
      headerLeft: () => null,
      headerRight: () => (
        <TouchableOpacity style={styles.avatarHeaderBtn} onPress={() => setMenuVisible(true)}>
          <Text style={styles.avatarMiniText}>{(fullName || 'A').charAt(0)}</Text>
        </TouchableOpacity>
      ),
    });

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => backHandler.remove();
  }, [navigation, fullName]);

  return (
    <>
      <View style={styles.container}>
        <Text style={styles.greeting}>Hi, {fullName}</Text>
        <Text style={styles.roleSub}>Finance & Accounts Officer</Text>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AccountsFees', { userId })}>
        <Text style={styles.actionEmoji}>💵</Text>
        <View>
          <Text style={styles.actionButtonText}>Manage Fees</Text>
          <Text style={styles.actionHint}>Search students and adjust due/paid fees</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AccountsReports')}>
        <Text style={styles.actionEmoji}>📊</Text>
        <View>
          <Text style={styles.actionButtonText}>Financial Reports</Text>
          <Text style={styles.actionHint}>Session billing and collection statistics</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('AccountsAudit')}>
        <Text style={styles.actionEmoji}>📜</Text>
        <View>
          <Text style={styles.actionButtonText}>Fee Audit Logs</Text>
          <Text style={styles.actionHint}>Trace corrections, reasons, and editors</Text>
        </View>
      </TouchableOpacity>

      </View>

      <GlassMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        userName={fullName}
        roleLabel="Accounts Officer"
      />
    </>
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
