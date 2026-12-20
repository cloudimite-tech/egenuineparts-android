import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/theme';

export type SupportCategory = 'ACCOUNT' | 'ORDER' | 'SELLER' | 'APPOINTMENT' | 'TECHNICAL' | 'OTHER';
export type SupportStatus = 'OPEN' | 'ANSWERED' | 'CLOSED';

export interface SupportMessage {
  id: string;
  body: string;
  fromSupport: boolean;
  createdAt: string;
}
export interface SupportTicketSummary {
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  lastMessage: { body: string; fromSupport: boolean; createdAt: string } | null;
  unread: number;
}
export interface SupportTicket {
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  messages: SupportMessage[];
}

type IconName = keyof typeof Ionicons.glyphMap;

export const SUPPORT_CATEGORIES: { key: SupportCategory; label: string; icon: IconName; hint: string }[] = [
  { key: 'ACCOUNT', label: 'My account', icon: 'person-circle-outline', hint: 'Sign-in, email, phone or account details' },
  { key: 'ORDER', label: 'An order', icon: 'cube-outline', hint: 'Delivery, a wrong part or a cancellation' },
  { key: 'APPOINTMENT', label: 'A service booking', icon: 'calendar-outline', hint: 'Garage or service appointments' },
  { key: 'SELLER', label: 'Selling on AutoGuide', icon: 'storefront-outline', hint: 'Seller application, store or listings' },
  { key: 'TECHNICAL', label: 'App problem', icon: 'bug-outline', hint: 'Something isn’t working as it should' },
  { key: 'OTHER', label: 'Something else', icon: 'help-circle-outline', hint: 'Questions, ideas or feedback' },
];

export const categoryLabel = (c: SupportCategory) => SUPPORT_CATEGORIES.find((x) => x.key === c)?.label ?? 'Other';
export const categoryIcon = (c: SupportCategory): IconName => SUPPORT_CATEGORIES.find((x) => x.key === c)?.icon ?? 'help-circle-outline';

export function supportStatus(s: SupportStatus) {
  switch (s) {
    case 'OPEN':
      return { label: 'Waiting for support', fg: colors.warning, bg: colors.warningSoft };
    case 'ANSWERED':
      return { label: 'Support replied', fg: colors.info, bg: colors.infoSoft };
    default:
      return { label: 'Closed', fg: colors.textMuted, bg: colors.muted };
  }
}
