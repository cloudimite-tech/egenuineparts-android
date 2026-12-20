import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/Themed';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing, themed } from '../theme/theme';
import { Header } from '../components/Header';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { DistrictSelect } from '../components/DistrictSelect';
import { useAuthStore } from '../store/authStore';
import { errorMessage } from '../utils/useRequireAccount';
import { isValidSlPhone, normalizePhone } from '../utils/phone';
import { openPrivacy, openTerms } from '../components/TermsGate';

type Props = NativeStackScreenProps<RootStackParamList, 'Signup'>;

function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length >= 12) s++;
  return s;
}
const STRENGTH = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'];

export function SignupScreen({ route, navigation }: Props) {
  const register = useAuthStore((s) => s.register);
  const [isSeller, setIsSeller] = useState(!!route.params?.sell);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const pwScore = strength(password);

  const onCreate = async () => {
    const e: Record<string, string> = {};
    if (fullName.trim().length < 2) e.fullName = 'Enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Enter a valid email.';
    if (!isValidSlPhone(phone)) e.phone = 'Enter a valid Sri Lankan mobile number.';
    if (password.length < 8) e.password = 'Use at least 8 characters.';
    if (!confirmPassword) e.confirmPassword = 'Re-enter your password.';
    else if (confirmPassword !== password) e.confirmPassword = 'Passwords don’t match.';
    if (addressLine1.trim().length < 3) e.addressLine1 = 'Enter your house number and street.';
    if (city.trim().length < 2) e.city = 'Enter your city.';
    if (!district) e.district = 'Choose your district.';
    if (!/^\d{5}$/.test(postalCode)) e.postalCode = 'Enter your 5-digit postal code.';
    if (!agreed) e.terms = 'Please accept the Terms of Use and Privacy Policy.';
    setErrors(e);
    setServerError(null);
    if (Object.keys(e).length) return;

    setLoading(true);
    try {
      const { email: sentTo } = await register({
        acceptTerms: true,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizePhone(phone),
        password,
        role: isSeller ? 'SELLER' : 'BUYER',
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim(),
        city: city.trim(),
        district,
        postalCode,
      });
      // Next: confirm the email with the 6-digit code we just sent.
      navigation.replace('VerifyEmail', { email: sentTo, sent: true });
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Create your account" subtitle="Save your cars, track orders and ask sellers questions." back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>I want to</Text>
        <View style={styles.segment}>
          <Choice icon="bag-handle-outline" title="Buy parts" sub="Shop & order" active={!isSeller} onPress={() => setIsSeller(false)} />
          <Choice icon="storefront-outline" title="Sell parts" sub="Open a store" active={isSeller} onPress={() => setIsSeller(true)} />
        </View>
        {isSeller ? (
          <View style={styles.note}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.link} />
            <Text style={styles.noteText}>
              Seller accounts are verified. After sign-up you’ll add your NIC, Business Registration (BR) certificate, shop location and a selfie at your shop, and our team will approve your store.
            </Text>
          </View>
        ) : null}

        <Text style={styles.section}>Your details</Text>
        <TextField label="Full name" placeholder="Kasun Perera" value={fullName} onChangeText={setFullName} error={errors.fullName} autoComplete="name" />
        <TextField label="Email" placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} error={errors.email} autoComplete="email" />
        <TextField label="Mobile number" prefix="+94" placeholder="77 123 4567" keyboardType="phone-pad" value={phone} onChangeText={setPhone} error={errors.phone} hint="For delivery updates. Never shown to other users in chat." />
        <TextField label="Password" placeholder="At least 8 characters" secureTextEntry autoComplete="password-new" value={password} onChangeText={setPassword} error={errors.password} />
        {password ? (
          <View style={{ marginTop: -8, marginBottom: spacing.md }}>
            <View style={styles.meter}>
              {[1, 2, 3, 4].map((i) => (
                <View key={i} style={[styles.meterBar, pwScore >= i && { backgroundColor: pwScore >= 3 ? colors.success : pwScore === 2 ? colors.star : colors.accent }]} />
              ))}
            </View>
            <Text style={styles.meterText}>Strength: {STRENGTH[pwScore]}</Text>
          </View>
        ) : null}
        <TextField
          label="Confirm password"
          placeholder="Type your password again"
          secureTextEntry
          autoComplete="password-new"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          error={confirmPassword && confirmPassword === password ? undefined : confirmPassword && !password.startsWith(confirmPassword) ? 'Passwords don’t match.' : errors.confirmPassword}
        />

        <Text style={styles.section}>{isSeller ? 'Your address' : 'Delivery address'}</Text>
        <TextField label="Address" required placeholder="House no. and street" value={addressLine1} onChangeText={setAddressLine1} error={errors.addressLine1} autoComplete="street-address" />
        <TextField label="Apartment, lane or landmark" optional placeholder="Near the temple, 2nd lane…" value={addressLine2} onChangeText={setAddressLine2} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TextField label="City" required placeholder="Nugegoda" value={city} onChangeText={setCity} error={errors.city} />
          </View>
          <View style={{ flex: 1 }}>
            <DistrictSelect required value={district} onChange={setDistrict} error={errors.district} />
          </View>
        </View>
        <TextField label="Postal code" required placeholder="10250" keyboardType="number-pad" maxLength={5} value={postalCode} onChangeText={(t) => setPostalCode(t.replace(/\D/g, '').slice(0, 5))} error={errors.postalCode} />

        <TouchableOpacity style={styles.agree} onPress={() => setAgreed((a) => !a)} activeOpacity={0.8}>
          <Ionicons name={agreed ? 'checkbox' : 'square-outline'} size={22} color={agreed ? colors.accent : errors.terms ? colors.accent : colors.textMuted} />
          <Text style={styles.agreeText}>
            I agree to the <Text style={styles.agreeLink} onPress={openTerms}>Terms of Use</Text> and{' '}
            <Text style={styles.agreeLink} onPress={openPrivacy}>Privacy Policy</Text>, including the rules for chats, listings and reviews.
          </Text>
        </TouchableOpacity>
        {errors.terms ? <Text style={styles.termsErr}>{errors.terms}</Text> : null}

        {serverError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.accent} />
            <Text style={styles.errorText}>{serverError}</Text>
          </View>
        ) : null}

        <Button title={isSeller ? 'Create seller account' : 'Create account'} onPress={onCreate} loading={loading} />

        <TouchableOpacity style={{ alignItems: 'center', marginTop: spacing.lg }} onPress={() => navigation.replace('Welcome')}>
          <Text style={{ color: colors.textMuted }}>
            Already have an account? <Text style={{ color: colors.accent, fontWeight: '800' }}>Sign in</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Choice({ icon, title, sub, active, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.choice, active && styles.choiceActive]} onPress={onPress}>
      <Ionicons name={icon} size={22} color={active ? colors.accent : colors.textMuted} />
      <Text style={[styles.choiceText, active && { color: colors.accent }]}>{title}</Text>
      <Text style={styles.choiceSub}>{sub}</Text>
    </TouchableOpacity>
  );
}

const styles = themed(() => StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  section: { fontSize: 12, fontWeight: '900', color: colors.textMuted, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: spacing.sm, marginTop: spacing.xs },
  segment: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  choice: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, padding: 14, alignItems: 'center', gap: 4 },
  choiceActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  choiceText: { fontWeight: '800', color: colors.textMuted },
  choiceSub: { fontSize: 11, color: colors.textFaint },
  note: { flexDirection: 'row', gap: 10, backgroundColor: colors.navySoft, borderRadius: radius.sm, padding: 12, marginBottom: spacing.md },
  noteText: { flex: 1, color: colors.link, fontSize: 13, lineHeight: 18 },
  meter: { flexDirection: 'row', gap: 6 },
  meterBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.divider },
  meterText: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  agree: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: spacing.sm, marginTop: spacing.xs },
  agreeText: { flex: 1, color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  agreeLink: { color: colors.link, fontWeight: '800', textDecorationLine: 'underline' },
  termsErr: { color: colors.accent, fontSize: 12, marginBottom: spacing.md },
  errorBox: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.accentSoft, borderRadius: radius.sm, padding: 12, marginBottom: spacing.md },
  errorText: { color: colors.accentDark, fontWeight: '600', flex: 1 },
}));
