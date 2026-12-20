import React, { useState } from 'react';
import { goBackOr } from '../navigation/goBackOr';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Text } from '../components/Themed';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing, themed } from '../theme/theme';
import { apiClient } from '../api/client';
import { resolveImageUrl } from '../api/config';
import { postForm } from '../api/postForm';
import { initials } from '../utils/format';
import { Header } from '../components/Header';
import { TextField } from '../components/TextField';
import { DistrictSelect } from '../components/DistrictSelect';
import { Button } from '../components/Button';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/toastStore';
import { errorMessage } from '../utils/useRequireAccount';
import { isValidSlPhone, localPart, normalizePhone } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'EditProfile'>;

export function EditProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { profile, refreshProfile } = useAuthStore();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(localPart(profile?.phone));
  const [addressLine1, setAddressLine1] = useState(profile?.addressLine1 ?? '');
  const [addressLine2, setAddressLine2] = useState(profile?.addressLine2 ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [district, setDistrict] = useState(profile?.district ?? '');
  const [postalCode, setPostalCode] = useState(profile?.postalCode ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const avatarUri = resolveImageUrl(profile?.avatarUrl);

  const uploadPhoto = async (uri: string, mimeType?: string | null) => {
    setPhotoBusy(true);
    try {
      const form = new FormData();
      form.append('file', { uri, name: 'avatar.jpg', type: mimeType || 'image/jpeg' } as any);
      const res = await postForm('/users/me/avatar', form);
      if (!res.ok) throw new Error(res.status === 413 ? 'That photo is too large.' : res.data?.message || 'Couldn’t update your photo.');
      await refreshProfile();
      toast.success('Profile photo updated');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPhotoBusy(false);
    }
  };

  const pick = async (fromCamera: boolean) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Camera access needed', 'Allow camera access in Settings to take a photo.');
    } else if (Platform.OS === 'ios') {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Photo access needed', 'Allow photo access in Settings to choose a picture.');
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    const r = fromCamera
      ? await ImagePicker.launchCameraAsync({ ...opts, cameraType: ImagePicker.CameraType.front })
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.[0]) return;
    await uploadPhoto(r.assets[0].uri, r.assets[0].mimeType);
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    try {
      await apiClient.delete('/users/me/avatar');
      await refreshProfile();
      toast.success('Profile photo removed');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPhotoBusy(false);
    }
  };

  const changePhoto = () =>
    Alert.alert('Profile photo', undefined, [
      { text: 'Take a photo', onPress: () => pick(true) },
      { text: 'Choose from gallery', onPress: () => pick(false) },
      ...(avatarUri ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: removePhoto }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (fullName.trim().length < 2) e.fullName = 'Enter your name.';
    if (!isValidSlPhone(phone)) e.phone = 'Enter a valid Sri Lankan mobile number.';
    if (addressLine1.trim().length < 3) e.addressLine1 = 'Enter your house number and street.';
    if (city.trim().length < 2) e.city = 'Enter your city.';
    if (!district) e.district = 'Choose your district.';
    if (!/^\d{5}$/.test(postalCode)) e.postalCode = 'Enter your 5-digit postal code.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await apiClient.patch('/users/me', {
        fullName: fullName.trim(),
        phone: normalizePhone(phone),
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim(),
        city: city.trim(),
        district,
        postalCode,
      });
      await refreshProfile();
      toast.success('Details saved');
      goBackOr(navigation);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Edit profile" subtitle="Your photo, details and delivery address." back />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, styles.photoCard]}>
          <TouchableOpacity onPress={changePhoto} disabled={photoBusy} activeOpacity={0.85}>
            <View style={styles.avatar}>
              {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatarImg} /> : <Text style={styles.avatarText}>{initials(fullName || profile?.fullName || '')}</Text>}
              {photoBusy ? (
                <View style={styles.avatarBusy}>
                  <ActivityIndicator color={colors.white} />
                </View>
              ) : null}
            </View>
            <View style={styles.camBadge}>
              <Ionicons name="camera" size={15} color={colors.white} />
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={changePhoto} disabled={photoBusy} hitSlop={8}>
            <Text style={styles.photoLink}>{avatarUri ? 'Change photo' : 'Add a profile photo'}</Text>
          </TouchableOpacity>
          <Text style={styles.photoHint}>Shown on your account. Square photos look best.</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>Your details</Text>
          <TextField label="Full name" value={fullName} onChangeText={setFullName} error={errors.fullName} />
          <TextField label="Mobile number" prefix="+94" keyboardType="phone-pad" value={phone} onChangeText={setPhone} error={errors.phone} />
          <Text style={styles.email}>Email: {profile?.email}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.title}>Delivery address</Text>
          <TextField label="Address" required placeholder="House no. and street" value={addressLine1} onChangeText={setAddressLine1} error={errors.addressLine1} />
          <TextField label="Apartment, lane or landmark" optional value={addressLine2} onChangeText={setAddressLine2} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <TextField label="City" required value={city} onChangeText={setCity} error={errors.city} />
            </View>
            <View style={{ flex: 1 }}>
              <DistrictSelect required value={district} onChange={setDistrict} error={errors.district} />
            </View>
          </View>
          <TextField label="Postal code" required placeholder="10250" keyboardType="number-pad" maxLength={5} value={postalCode} onChangeText={(t) => setPostalCode(t.replace(/\D/g, '').slice(0, 5))} error={errors.postalCode} />
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: spacing.sm + insets.bottom }]}>
        <Button title="Save" onPress={save} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  title: { fontSize: 17, fontWeight: '800', marginBottom: spacing.md },
  email: { color: colors.textMuted, fontSize: 13 },
  photoCard: { alignItems: 'center', paddingVertical: spacing.lg },
  avatar: { width: 104, height: 104, borderRadius: 52, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 104, height: 104 },
  avatarText: { color: colors.accent, fontWeight: '900', fontSize: 34 },
  avatarBusy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  camBadge: { position: 'absolute', right: 2, bottom: 2, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  photoLink: { color: colors.accent, fontWeight: '800', fontSize: 15, marginTop: spacing.md },
  photoHint: { color: colors.textMuted, fontSize: 12.5, marginTop: 4 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
}));
