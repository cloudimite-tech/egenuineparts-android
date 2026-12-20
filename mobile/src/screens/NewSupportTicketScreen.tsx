import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/Themed';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing, themed } from '../theme/theme';
import { apiClient } from '../api/client';
import { Header } from '../components/Header';
import { TextField } from '../components/TextField';
import { Button } from '../components/Button';
import { toast } from '../store/toastStore';
import { errorMessage } from '../utils/useRequireAccount';
import { SUPPORT_CATEGORIES, SupportCategory, SupportTicket } from '../utils/support';

type Props = NativeStackScreenProps<RootStackParamList, 'NewSupportTicket'>;

export function NewSupportTicketScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<SupportCategory | null>(route.params?.category ?? null);
  const [subject, setSubject] = useState(route.params?.subject ?? '');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!category) e.category = 'Choose what your request is about.';
    if (subject.trim().length < 3) e.subject = 'Add a short subject.';
    if (message.trim().length < 5) e.message = 'Tell us a little more so we can help.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSending(true);
    try {
      const { data } = await apiClient.post<SupportTicket>('/support/tickets', { category, subject: subject.trim(), message: message.trim() });
      toast.success('Request sent. We’ll reply here soon.');
      navigation.replace('SupportTicket', { ticketId: data.id });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="New support request" back />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>What is it about?</Text>
        <View style={styles.grid}>
          {SUPPORT_CATEGORIES.map((c) => {
            const on = c.key === category;
            return (
              <TouchableOpacity key={c.key} style={[styles.cat, on && styles.catOn]} onPress={() => setCategory(c.key)} activeOpacity={0.85}>
                <Ionicons name={c.icon} size={22} color={on ? colors.accent : colors.textMuted} />
                <Text style={[styles.catTitle, on && { color: colors.accent }]}>{c.label}</Text>
                <Text style={styles.catHint} numberOfLines={2}>{c.hint}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {errors.category ? <Text style={styles.err}>{errors.category}</Text> : null}

        <View style={styles.card}>
          <TextField label="Subject" placeholder="e.g. I can’t change my phone number" value={subject} onChangeText={setSubject} maxLength={150} error={errors.subject} />
          <TextField
            label="Message"
            placeholder="Tell us what happened. Include an order number if it’s about an order."
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={4000}
            style={{ minHeight: 140, textAlignVertical: 'top' }}
            error={errors.message}
          />
          <View style={styles.note}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.textMuted} />
            <Text style={styles.noteText}>Never share your password or verification codes. AutoGuide staff will never ask for them.</Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: spacing.sm + insets.bottom }]}>
        <Button title="Send request" icon="send" onPress={submit} loading={sending} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  label: { fontSize: 15, fontWeight: '800', marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cat: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, borderWidth: 1.5, borderColor: colors.surface, gap: 4 },
  catOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  catTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 2 },
  catHint: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  err: { color: colors.accent, fontSize: 12.5, marginTop: 6 },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  noteText: { flex: 1, fontSize: 12.5, lineHeight: 17, color: colors.textMuted },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
}));
