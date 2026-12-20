import React, { useCallback, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/Themed';
import { Ionicons } from '@expo/vector-icons';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { colors, HEADER_TOP, radius, spacing, themed } from '../theme/theme';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { Copyright } from '../components/Copyright';
import { GradientHeader } from '../components/GradientHeader';
import { useAuthStore } from '../store/authStore';
import { ThemePreference, useThemeStore } from '../store/themeStore';
import { useChatStore } from '../store/chatStore';
import { useVehicleStore, vehicleLabel } from '../store/vehicleStore';
import { initials } from '../utils/format';
import { apiClient } from '../api/client';
import { resolveImageUrl } from '../api/config';
import { sellerStatusLabel, startSelling } from '../utils/selling';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Account'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function AccountScreen({ navigation }: Props) {
  const { isGuest, profile, user, logout, refreshProfile } = useAuthStore();
  const unread = useChatStore((s) => s.unread);
  const vehicle = useVehicleStore((s) => s.vehicle);

  const [supportUnread, setSupportUnread] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (isGuest) return;
      refreshProfile().catch(() => {});
      apiClient.get<{ unread: number }>('/support/unread').then((r) => setSupportUnread(r.data.unread)).catch(() => {});
    }, [isGuest]),
  );

  if (isGuest) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: spacing.xl }}>
        <GradientHeader style={styles.guestHero}>
          <Logo height={34} onDark />
          <Text style={styles.guestTitle}>Your garage, orders and chats in one place</Text>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <Button title="Sign in" onPress={() => navigation.navigate('Welcome')} />
            <Button title="Create an account" variant="onDark" onPress={() => navigation.navigate('Signup')} />
          </View>
        </GradientHeader>
        <View style={styles.perks}>
          <Perk icon="car-sport-outline" title="Save your vehicles" text="See instantly which parts fit." />
          <Perk icon="chatbubbles-outline" title="Chat with sellers" text="Ask about any part, privately in the app." />
          <Perk icon="cash-outline" title="Cash on delivery" text="Order island-wide and pay on arrival." />
        </View>
        <TouchableOpacity style={styles.sellLink} onPress={() => navigation.navigate('Signup', { sell: true })}>
          <Ionicons name="storefront-outline" size={16} color={colors.link} />
          <Text style={styles.sellLinkText}>Want to sell parts? Create a seller account</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.link} />
        </TouchableOpacity>
        <Copyright />
      </ScrollView>
    );
  }

  const confirmLogout = () =>
    Alert.alert('Sign out?', 'You can keep browsing as a guest.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => logout() },
    ]);

  const name = profile?.fullName ?? user?.fullName ?? '';
  const avatarUri = resolveImageUrl(profile?.avatarUrl);
  const memberSince = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: spacing.xl }}>
      <GradientHeader style={styles.hero}>
        <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} onPress={() => navigation.navigate('EditProfile')} activeOpacity={0.85}>
          <View>
            <View style={styles.avatar}>
              {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatarImg} /> : <Text style={styles.avatarText}>{initials(name)}</Text>}
            </View>
            <View style={styles.avatarEdit}>
              <Ionicons name="camera" size={12} color={colors.white} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.sub}>{memberSince ? `Member since ${memberSince}` : profile?.email}</Text>
          </View>
          <View style={styles.editBtn}>
            <Ionicons name="create-outline" size={16} color={colors.white} />
            <Text style={styles.editText}>Edit</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.stats}>
          <Stat value={profile?.counts.orders ?? 0} label="Orders" onPress={() => navigation.navigate('Orders')} />
          <Stat value={profile?.counts.wishlist ?? 0} label="Wishlist" onPress={() => navigation.navigate('Wishlist')} />
          <Stat value={profile?.counts.reviews ?? 0} label="Reviews" onPress={() => navigation.navigate('Orders')} />
        </View>
      </GradientHeader>

      {profile?.store?.status === 'APPROVED' ? (
        <TouchableOpacity style={[styles.sellCard, { backgroundColor: colors.navy }]} onPress={() => navigation.navigate('SellerDashboard')} activeOpacity={0.85}>
          <View style={styles.storeIcon}>
            <Ionicons name="storefront" size={22} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sellOverline}>SELLER CENTRE</Text>
            <Text style={styles.sellTitle}>{profile.store.name}</Text>
            <Text style={styles.sellSub}>Listings, services, orders and appointments</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.white} />
        </TouchableOpacity>
      ) : null}

      <View style={styles.menu}>
        <MenuItem
          icon="person-circle-outline"
          label="Edit profile & address"
          detail={profile?.city ? `${profile.city}${profile.district ? `, ${profile.district}` : ''}` : 'Add address'}
          onPress={() => navigation.navigate('EditProfile')}
        />
        <MenuItem icon="car-sport-outline" label="My garage" detail={vehicle ? vehicleLabel(vehicle) : undefined} onPress={() => navigation.navigate('Garage')} />
        <MenuItem icon="cube-outline" label="My orders" onPress={() => navigation.navigate('Orders')} />
        <MenuItem icon="calendar-outline" label="My appointments" detail="Garages & services" onPress={() => navigation.navigate('Appointments', { as: 'buyer' })} />
        <MenuItem icon="heart-outline" label="Wishlist" onPress={() => navigation.navigate('Wishlist')} />
        <MenuItem
          icon="chatbubbles-outline"
          label="Messages"
          badge={unread}
          onPress={() => navigation.navigate('Messages')}
          last
        />
      </View>

      <View style={styles.menu}>
        {profile?.store?.status !== 'APPROVED' ? (
          <MenuItem
            icon="storefront-outline"
            label="Become a seller"
            detail={sellerStatusLabel(profile?.store?.status) ?? 'Verified stores only'}
            onPress={() => startSelling(navigation)}
          />
        ) : null}
        <MenuItem icon="help-buoy-outline" label="Ask the assistant" detail="Find parts, track orders" onPress={() => navigation.navigate('Assistant')} />
        <MenuItem icon="shield-checkmark-outline" label="Buyer protection" detail="Chats & payments stay in-app" onPress={() => Alert.alert('Buyer protection', 'Keep conversations and payments inside AutoGuide. Sellers are verified, and contact details are blocked in chat so every order stays traceable.')} />
        <MenuItem icon="help-circle-outline" label="Help & support" detail="Chat with the AutoGuide team" badge={supportUnread} onPress={() => navigation.navigate('Support')} last />
      </View>

      <AppearanceCard />

      <View style={styles.menu}>
        <MenuItem icon="settings-outline" label="Settings & security" detail="Password, email, privacy" onPress={() => navigation.navigate('Settings')} last />
      </View>

      <TouchableOpacity style={styles.logout} onPress={confirmLogout}>
        <Ionicons name="log-out-outline" size={20} color={colors.accent} />
        <Text style={styles.logoutText}>Sign out</Text>
      </TouchableOpacity>
      <Text style={styles.email}>{profile?.email}</Text>
      <Copyright />
    </ScrollView>
  );
}

// Light / dark mode. "System" follows the phone's own setting.
function AppearanceCard() {
  const { preference, setPreference } = useThemeStore();
  const opts: { key: ThemePreference; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
    { key: 'light', label: 'Light', icon: 'sunny-outline' },
    { key: 'dark', label: 'Dark', icon: 'moon-outline' },
  ];
  return (
    <View style={styles.appearance}>
      <View style={styles.appearanceHead}>
        <Ionicons name="contrast-outline" size={22} color={colors.text} />
        <Text style={styles.menuLabel}>Appearance</Text>
      </View>
      <View style={styles.themeSeg}>
        {opts.map((o) => {
          const on = preference === o.key;
          return (
            <TouchableOpacity key={o.key} style={[styles.themeBtn, on && styles.themeBtnOn]} onPress={() => setPreference(o.key)} activeOpacity={0.85} accessibilityState={{ selected: on }}>
              <Ionicons name={o.icon} size={16} color={on ? colors.white : colors.textMuted} />
              <Text style={[styles.themeText, on && styles.themeTextOn]}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function Stat({ value, label, onPress }: { value: number; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.stat} onPress={onPress}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function MenuItem({
  icon,
  label,
  detail,
  badge,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail?: string;
  badge?: number;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <TouchableOpacity style={[styles.menuItem, !last && styles.menuBorder]} onPress={onPress}>
      <Ionicons name={icon} size={22} color={colors.text} />
      <Text style={styles.menuLabel}>{label}</Text>
      {detail ? <Text style={styles.menuDetail} numberOfLines={1}>{detail}</Text> : <View style={{ flex: 1 }} />}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </TouchableOpacity>
  );
}

function Perk({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) {
  return (
    <View style={styles.perk}>
      <View style={styles.perkIcon}>
        <Ionicons name={icon} size={22} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.perkTitle}>{title}</Text>
        <Text style={styles.perkText}>{text}</Text>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  appearance: { backgroundColor: colors.surface, borderRadius: radius.md, marginHorizontal: spacing.md, marginTop: spacing.md, padding: spacing.md },
  appearanceHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: spacing.md },
  themeSeg: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: radius.sm, padding: 4, gap: 4 },
  themeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 8 },
  themeBtnOn: { backgroundColor: colors.navy },
  themeText: { fontWeight: '700', fontSize: 13, color: colors.textMuted },
  themeTextOn: { color: colors.white },
  guestHero: {
    backgroundColor: colors.headerBg,
    paddingTop: HEADER_TOP + 8,
    padding: spacing.lg,
    borderBottomWidth: 3,
    borderBottomColor: colors.accent,
  },
  logo: { fontSize: 22, fontWeight: '900', fontStyle: 'italic' },
  guestTitle: { color: colors.white, fontSize: 26, fontWeight: '800', marginTop: spacing.md, lineHeight: 32, letterSpacing: -0.3 },
  perks: { backgroundColor: colors.surface, margin: spacing.md, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  perk: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  perkIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  perkTitle: { fontWeight: '800', fontSize: 15 },
  perkText: { color: colors.textMuted, fontSize: 13, marginTop: 1 },
  hero: {
    backgroundColor: colors.headerBg,
    paddingTop: HEADER_TOP + 8,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 3,
    borderBottomColor: colors.accent,
  },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarText: { color: colors.accent, fontWeight: '900', fontSize: 22 },
  avatarImg: { width: 64, height: 64, borderRadius: 32 },
  avatarEdit: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.headerBg, alignItems: 'center', justifyContent: 'center' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  editText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  name: { color: colors.white, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  sub: { color: '#A1A1AA', marginTop: 2 },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  stat: { flex: 1, backgroundColor: colors.headerElevated, borderRadius: radius.md, padding: 14 },
  statValue: { color: colors.white, fontSize: 24, fontWeight: '900' },
  statLabel: { color: '#A1A1AA', fontSize: 13, marginTop: 2 },
  sellCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  storeIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  sellOverline: { color: '#A1A1AA', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  sellTitle: { color: colors.white, fontWeight: '900', fontSize: 16 },
  sellSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 },
  sellLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: spacing.md },
  sellLinkText: { color: colors.link, fontWeight: '700', fontSize: 13 },
  menu: { backgroundColor: colors.surface, borderRadius: radius.md, marginHorizontal: spacing.md, marginTop: spacing.md, paddingHorizontal: spacing.md },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15 },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  menuLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  menuDetail: { flex: 1, textAlign: 'right', color: colors.textMuted, fontSize: 13 },
  badge: { marginLeft: 'auto', backgroundColor: colors.accent, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: spacing.lg, padding: spacing.md },
  logoutText: { color: colors.accent, fontWeight: '800', fontSize: 16 },
  email: { textAlign: 'center', color: colors.textFaint, fontSize: 12 },
}));
