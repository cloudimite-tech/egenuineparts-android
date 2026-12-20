import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text, TextInput } from '../components/Themed';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing, themed } from '../theme/theme';
import { apiClient } from '../api/client';
import { Header } from '../components/Header';
import { EmptyState } from '../components/EmptyState';
import { toast } from '../store/toastStore';
import { errorMessage } from '../utils/useRequireAccount';
import { categoryLabel, SupportTicket, supportStatus } from '../utils/support';

type Props = NativeStackScreenProps<RootStackParamList, 'SupportTicket'>;

const POLL_MS = 15000;

function stamp(iso: string) {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function SupportTicketScreen({ route }: Props) {
  const { ticketId } = route.params;
  const insets = useSafeAreaInsets();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList>(null);

  const load = useCallback(() => {
    apiClient
      .get<SupportTicket>(`/support/tickets/${ticketId}`)
      .then(({ data }) => {
        setTicket(data);
        setError(null);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [ticketId]);

  // Refresh while the screen is open, so support replies show up without leaving.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') load();
      }, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  useEffect(() => {
    if (ticket?.messages.length) setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }, [ticket?.messages.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const { data } = await apiClient.post<SupportTicket>(`/support/tickets/${ticketId}/messages`, { body });
      setTicket(data);
      setDraft('');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const close = () =>
    Alert.alert('Close this request?', 'Do this once your problem is sorted. You can still reply later to reopen it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Close request',
        onPress: () =>
          apiClient
            .post<SupportTicket>(`/support/tickets/${ticketId}/close`)
            .then(({ data }) => {
              setTicket(data);
              toast.success('Request closed');
            })
            .catch((e) => toast.error(errorMessage(e))),
      },
    ]);

  const st = ticket ? supportStatus(ticket.status) : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Header
        title={ticket?.subject ?? 'Support request'}
        subtitle={ticket ? `${categoryLabel(ticket.category)} · AutoGuide support` : undefined}
        back
        right={
          ticket && ticket.status !== 'CLOSED' ? (
            <TouchableOpacity onPress={close} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="checkmark-done-outline" size={18} color={colors.white} />
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          ) : null
        }
      />
      {!ticket && !error ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      ) : !ticket ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load this request" message={error ?? undefined} actionLabel="Try again" onAction={load} />
      ) : (
        <FlatList
          ref={listRef}
          data={ticket.messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.lg }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={
            st ? (
              <View style={[styles.status, { backgroundColor: st.bg }]}>
                <Ionicons name={ticket.status === 'OPEN' ? 'time-outline' : ticket.status === 'ANSWERED' ? 'chatbubble-ellipses-outline' : 'checkmark-circle-outline'} size={16} color={st.fg} />
                <Text style={[styles.statusText, { color: st.fg }]}>
                  {ticket.status === 'OPEN'
                    ? 'We’ve got your message and will reply soon. We’ll email you when we do.'
                    : ticket.status === 'ANSWERED'
                      ? 'Support replied. Reply below if you need anything else.'
                      : 'This request is closed. Send a message to reopen it.'}
                </Text>
              </View>
            ) : null
          }
          renderItem={({ item }) => {
            const mine = !item.fromSupport;
            return (
              <View style={[styles.row, mine && { justifyContent: 'flex-end' }]}>
                {!mine ? (
                  <View style={styles.agent}>
                    <Ionicons name="headset" size={14} color={colors.white} />
                  </View>
                ) : null}
                <View style={{ maxWidth: '80%' }}>
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    <Text style={[styles.bubbleText, mine && { color: colors.white }]}>{item.body}</Text>
                  </View>
                  <Text style={[styles.meta, mine && { textAlign: 'right' }]}>
                    {mine ? 'You' : 'AutoGuide support'} · {stamp(item.createdAt)}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}
      {ticket ? (
        <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <TextInput
            style={styles.input}
            placeholder={ticket.status === 'CLOSED' ? 'Write to reopen this request…' : 'Write a message…'}
            placeholderTextColor={colors.textFaint}
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={4000}
          />
          <TouchableOpacity style={[styles.send, (!draft.trim() || sending) && { opacity: 0.4 }]} onPress={send} disabled={!draft.trim() || sending}>
            {sending ? <ActivityIndicator color={colors.white} size="small" /> : <Ionicons name="send" size={18} color={colors.white} />}
          </TouchableOpacity>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  closeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.12)' },
  closeText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  status: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: radius.md, padding: 12, marginBottom: spacing.md },
  statusText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 12 },
  agent: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  mine: { backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 15, lineHeight: 21, color: colors.text },
  meta: { fontSize: 11, color: colors.textFaint, marginTop: 4, paddingHorizontal: 4 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: spacing.sm + 4, paddingTop: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, backgroundColor: colors.bg, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15, maxHeight: 120, color: colors.text },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
}));
