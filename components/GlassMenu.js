// components/GlassMenu.js
//
// Translucent, iPhone-style frosted glass settings menu modal.
// Provides Sign Out, diagnostics, and app info in a premium layout.

import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native';
import { supabase } from '../lib/supabaseClient';

export default function GlassMenu({ visible, onClose, userName, roleLabel = 'Student Account' }) {
  async function handleSignOut() {
    onClose();
    await supabase.auth.signOut();
  }

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.glassCard}>
              <Text style={styles.greeting}>Hi, {userName || 'User'}</Text>
              <Text style={styles.roleLabel}>{roleLabel}</Text>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>🛡️ Security Status</Text>
                <Text style={styles.infoVal}>15m Auto-Timeout</Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>📱 App Version</Text>
                <Text style={styles.infoVal}>v1.0.5 (SNU ERP)</Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>☁️ Connection</Text>
                <Text style={styles.infoVal}>Secure TLS (SSL)</Text>
              </View>

              <View style={styles.divider} />

              <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
                <Text style={styles.signOutText}>Sign Out 🚪</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <Text style={styles.closeBtnText}>Close Menu</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(9, 10, 13, 0.75)', // Dark translucent background overlay
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  glassCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: 'rgba(28, 31, 38, 0.85)', // Glassmorphism container backing
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)', // Frosted glass border highlights
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 8,
    alignItems: 'center',
  },
  greeting: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 2,
  },
  roleLabel: {
    color: '#3b82f6',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    width: '100%',
    marginVertical: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: 8,
  },
  infoKey: {
    color: '#888',
    fontSize: 13,
  },
  infoVal: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  signOutBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 12,
    paddingVertical: 12,
    alignSelf: 'stretch',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    marginTop: 8,
  },
  signOutText: {
    color: '#ef4444',
    fontWeight: '700',
    fontSize: 14,
  },
  closeBtn: {
    paddingVertical: 12,
    marginTop: 8,
  },
  closeBtnText: {
    color: '#888',
    fontSize: 13,
    fontWeight: '600',
  },
});
