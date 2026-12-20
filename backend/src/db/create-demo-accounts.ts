// Creates two ready-to-use demo accounts (e.g. for Google Play's reviewers):
//   - a buyer
//   - a seller with an APPROVED store ("AutoGuide Demo Store")
// Both are email-verified, so they can sign in straight away. Re-running
// resets their passwords. The emails use example.com (reserved, never
// delivered), so no real inbox is needed.
//
//   npm run demo:create -- '<password>'
// Against production:  DATABASE_URL="<neon url>" npm run demo:create -- '<password>'
import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db, queryClient } from './client';
import { stores, users } from './schema';

const BUYER = { email: 'reviewer.buyer@example.com', fullName: 'Demo Buyer', phone: '+94700000001' };
const SELLER = { email: 'reviewer.seller@example.com', fullName: 'Demo Seller', phone: '+94700000002' };
const ADDRESS = { addressLine1: '12 Main Street', city: 'Boralesgamuwa', district: 'Colombo', postalCode: '10290' };

async function upsertUser(u: typeof BUYER, role: 'BUYER' | 'SELLER', passwordHash: string) {
  const now = new Date();
  const existing = await db.query.users.findFirst({ where: eq(users.email, u.email) });
  if (existing) {
    await db.update(users).set({ passwordHash, role, emailVerifiedAt: existing.emailVerifiedAt ?? now, termsAcceptedAt: existing.termsAcceptedAt ?? now, bannedAt: null, deletedAt: null }).where(eq(users.id, existing.id));
    return existing.id;
  }
  const clash = await db.query.users.findFirst({ where: eq(users.phone, u.phone) });
  const [row] = await db
    .insert(users)
    .values({ ...u, phone: clash ? null : u.phone, role, passwordHash, ...ADDRESS, emailVerifiedAt: now, termsAcceptedAt: now })
    .returning({ id: users.id });
  return row.id;
}

async function main() {
  const password = process.argv[2];
  if (!password || password.length < 8) {
    console.error("Usage: npm run demo:create -- '<password (8+ characters)>'");
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 10);
  await upsertUser(BUYER, 'BUYER', hash);
  const sellerId = await upsertUser(SELLER, 'SELLER', hash);

  const store = await db.query.stores.findFirst({ where: eq(stores.ownerId, sellerId) });
  const storeValues = {
    name: 'AutoGuide Demo Store', businessName: 'AutoGuide Demo Store', brNumber: 'DEMO-0001',
    bio: 'Demo store for testing AutoGuide.', shipsFrom: 'Boralesgamuwa', returnsPolicy: '7-day returns on unused parts.',
    status: 'APPROVED' as const, verified: true, contactPhone: SELLER.phone,
    addressLine1: ADDRESS.addressLine1, city: ADDRESS.city, district: ADDRESS.district,
    latitude: 6.8406, longitude: 79.9017, submittedAt: new Date(), reviewedAt: new Date(), reviewNote: 'Demo store',
  };
  if (store) await db.update(stores).set(storeValues).where(eq(stores.id, store.id));
  else await db.insert(stores).values({ ...storeValues, ownerId: sellerId, slug: 'autoguide-demo-store' });

  console.log('Demo accounts ready (password as given):');
  console.log(`  Buyer   ${BUYER.email}`);
  console.log(`  Seller  ${SELLER.email}   store: AutoGuide Demo Store (approved)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => queryClient.end());
