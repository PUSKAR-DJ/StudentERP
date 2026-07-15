// screens/AdminAnnouncementsScreen.js
//
// Admin dashboard to publish new announcements and delete existing ones.
// Roles can be targeted as: All, Students, or Faculty.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  BackHandler,
} from 'react-native';
import ActivityIndicator from '../lib/SafeIndicator';
import { supabase } from '../lib/supabaseClient';
import { safeQuery } from '../lib/db';
import GlassMenu from '../components/GlassMenu';

export default function AdminAnnouncementsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [menuVisible, setMenuVisible] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetRole, setTargetRole] = useState('all'); // 'all' | 'student' | 'faculty'

  // Hardware back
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

  useEffect(() => {
    loadAnnouncements();
  }, []);

  async function loadAnnouncements() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeQuery(
        supabase
          .from('announcements')
          .select('id, title, content, target_role, created_at')
          .order('created_at', { ascending: false })
      );
      setAnnouncements(data || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load announcements.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePublish() {
    if (!title.trim() || !content.trim()) {
      Alert.alert('Validation Error', 'Title and Content are required.');
      return;
    }

    setPublishing(true);
    setErrorMsg(null);
    try {
      const { data: { user }, error: authErr } = await supabase.auth.getUser();
      if (authErr) throw authErr;

      const { error } = await supabase
        .from('announcements')
        .insert({
          title: title.trim(),
          content: content.trim(),
          target_role: targetRole,
          created_by: user.id,
        });

      if (error) throw error;

      Alert.alert('Success', 'Announcement published successfully.');
      setTitle('');
      setContent('');
      setTargetRole('all');
      loadAnnouncements();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to publish announcement.');
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete(id) {
    Alert.alert(
      'Confirm Delete',
      'Are you sure you want to delete this announcement permanently?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('announcements')
                .delete()
                .eq('id', id);
              if (error) throw error;
              loadAnnouncements();
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to delete announcement.');
            }
          },
        },
      ]
    );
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
      <Text style={styles.title}>Publish Announcement</Text>
      {errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

      {/* Composition Card */}
      <View style={styles.formCard}>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Announcement Title (e.g. End Semester Schedule)"
          placeholderTextColor="#666"
        />

        <TextInput
          style={[styles.input, styles.textArea]}
          value={content}
          onChangeText={setContent}
          placeholder="Write announcement details..."
          placeholderTextColor="#666"
          multiline
          numberOfLines={4}
        />

        <Text style={styles.label}>Target Audience</Text>
        <View style={styles.pillRow}>
          {['all', 'student', 'faculty'].map((role) => (
            <TouchableOpacity
              key={role}
              style={[styles.pill, targetRole === role && styles.pillActive]}
              onPress={() => setTargetRole(role)}
            >
              <Text style={[styles.pillText, targetRole === role && styles.pillTextActive]}>
                {role.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.publishBtn, publishing && styles.btnDisabled]}
          onPress={handlePublish}
          disabled={publishing}
        >
          <Text style={styles.publishBtnText}>
            {publishing ? 'Publishing...' : 'Publish Announcement 📢'}
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionHeader}>Active Announcements</Text>
      <FlatList
        data={announcements}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No announcements published yet.</Text>
        }
        renderItem={({ item }) => {
          const dateStr = new Date(item.created_at).toLocaleDateString('en-IN');
          return (
            <View style={styles.announcementCard}>
              <View style={styles.cardHeader}>
                <View style={styles.badgeRow}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <View style={styles.audienceBadge}>
                    <Text style={styles.audienceBadgeText}>{item.target_role.toUpperCase()}</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => handleDelete(item.id)}>
                  <Text style={styles.deleteEmoji}>🗑️</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.cardContent}>{item.content}</Text>
              <Text style={styles.cardDate}>{dateStr}</Text>
            </View>
          );
        }}
      />
      </View>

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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f1115' },
  title: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  sectionHeader: { fontSize: 16, fontWeight: '700', color: '#fff', marginTop: 24, marginBottom: 12 },
  error: { color: '#ff6b6b', marginBottom: 12, fontSize: 13 },
  formCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  input: {
    backgroundColor: '#0f1115',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  label: { color: '#888', fontSize: 12, marginBottom: 8, textTransform: 'uppercase' },
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  pill: {
    backgroundColor: '#0f1115',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  pillActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  pillText: { color: '#888', fontSize: 11, fontWeight: '600' },
  pillTextActive: { color: '#fff' },
  publishBtn: {
    backgroundColor: '#3b82f6',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  publishBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  emptyText: { color: '#888', textAlign: 'center', marginTop: 20 },
  announcementCard: {
    backgroundColor: '#1c1f26',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#2a2d35',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  cardTitle: { color: '#fff', fontSize: 14, fontWeight: '700', flexShrink: 1 },
  audienceBadge: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  audienceBadgeText: { color: '#3b82f6', fontSize: 9, fontWeight: '700' },
  deleteEmoji: { fontSize: 16, padding: 4 },
  cardContent: { color: '#ccc', fontSize: 13, lineHeight: 18, marginBottom: 8 },
  cardDate: { color: '#666', fontSize: 11, alignSelf: 'flex-end' },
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
