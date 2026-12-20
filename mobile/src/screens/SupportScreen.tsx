import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, RefreshControl, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/Themed';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing, themed } from '../theme/theme';
import { apiClient } from '../api/client';
import { Header } from '../components/Header';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { errorMessage } from '../utils/useRequireAccount';
import { categoryIcon, categoryLabel, SupportTicketSummary, supportStatus } from '../utils/support';

type Props = NativeStackScreenProps<RootStackParamList, 'Support'>;

const SUPPORT_EMAIL = 'support@monolythcode.com';

function shortAgo(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// Account → Help & support: the user's conversations with the AutoGuide team.
export function SupportScreen({ navigation }: Props) {
  const [tickets, setTickets] = useState<SupportTicketSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    apiClient
      .get<SupportTicketSummary[]>('/support/tickets')
      .then(({ data }) => {
        setTickets(data);
        setError(null);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setRefreshing(false));
  }, []);
  useFocusEffect(load);

  const header = (
    <View>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="chatbubbles" size={26} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>How can we help?</Text>
          <Text style={styles.heroText}>Message the AutoGuide team about your account, an order, a booking or selling. We usually reply within a day.</Text>
        </View>
      </View>
      <Button title="New support request" icon="add-circle-outline" onPress={() => navigation.navigate('NewSupportTicket')} />
      <TouchableOpacity style={styles.emailRow} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})}>
        <Ionicons name="mail-outline" size={16} color={colors.textMuted} />
        <Text style={styles.emailText}>Prefer email? {SUPPORT_EMAIL}</Text>
      </TouchableOpacity>
      {tickets && tickets.length ? <Text style={styles.section}>Your requests</Text> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Help & support" back />
      {tickets === null && !error ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : (
        <FlatList
          data={tickets ?? []}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl }}
          ListHeaderComponent={header}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.accent} />}
          ListEmptyComponent={
            error ? (
              <EmptyState icon="cloud-offline-outline" title="Couldn’t load your requests" message={error} actionLabel="Try again" onAction={load} />
            ) : (
              <EmptyState icon="help-buoy-outline" title="No requests yet" message="When you contact support, the conversation appears here." />
            )
          }
          renderItem={({ item }) => {
            const st = supportStatus(item.status);
            return (
              <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => navigation.navigate('SupportTicket', { ticketId: item.id })}>
                <View style={styles.cardIcon}>
                  <Ionicons name={categoryIcon(item.category)} size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.cardTop}>
                    <Text style={[styles.subject, item.unread > 0 && { fontWeight: '800' }]} numberOfLines={1}>
                      {item.subject}
                    </Text>
                    <Text style={styles.time}>{shortAgo(item.updatedAt)}</Text>
                  </View>
                  <Text style={styles.preview} numberOfLines={1}>
                    {item.lastMessage ? `${item.lastMessage.fromSupport ? 'Support: ' : 'You: '}${item.lastMessage.body}` : categoryLabel(item.category)}
                  </Text>
                  <View style={styles.cardBottom}>
                    <View style={[styles.pill, { backgroundColor: st.bg }]}>
                      <Text style={[styles.pillText, { color: st.fg }]}>{st.label}</Text>
                    </View>
                    {item.unread > 0 ? (
                      <View style={styles.unread}>
                        <Text style={styles.unreadText}>{item.unread} new</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  hero: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, alignItems: 'center' },
  heroIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  heroText: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  emailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing.md },
  emailText: { fontSize: 13, color: colors.textMuted },
  section: { fontSize: 13, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.5, textTransform: 'uppercase', marginTop: spacing.sm, marginBottom: spacing.sm },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, marginBottom: 10 },
  cardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subject: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  time: { fontSize: 12, color: colors.textFaint },
  preview: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontSize: 11.5, fontWeight: '700' },
  unread: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  unreadText: { color: colors.white, fontSize: 11, fontWeight: '800' },
}));
