import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, ne } from 'drizzle-orm';
import { db } from '../db/client';
import { orders, reviews, stores, userBlocks, users, wishlistItems } from '../db/schema';
import { sellerStatusFor } from '../common/seller-access';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { processProductImage } from '../uploads/image-processing';
import { removeImage, storeImage } from '../uploads/store-image';

@Injectable()
export class UsersService {
  async me(userId: string) {
    const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
    if (!user) throw new NotFoundException('User not found.');
    const store = await db.query.stores.findFirst({
      where: eq(stores.ownerId, userId),
      columns: { id: true, name: true, slug: true, verified: true, status: true, reviewNote: true },
    });
    const [[o], [w], [r]] = await Promise.all([
      db.select({ n: count() }).from(orders).where(eq(orders.buyerId, userId)),
      db.select({ n: count() }).from(wishlistItems).where(eq(wishlistItems.userId, userId)),
      db.select({ n: count() }).from(reviews).where(eq(reviews.userId, userId)),
    ]);
    const { passwordHash, totpSecret, totpPendingSecret, tokenVersion, ...safeUser } = user;
    return {
      ...safeUser,
      emailVerified: !!user.emailVerifiedAt,
      // false → the app asks the user to accept the Terms of Use (Google Play UGC rule).
      termsAccepted: !!user.termsAcceptedAt,
      sellerStatus: await sellerStatusFor(userId, user.role),
      store: store ?? null,
      counts: { orders: Number(o.n), wishlist: Number(w.n), reviews: Number(r.n) },
    };
  }

  async update(userId: string, dto: UpdateProfileDto) {
    if (dto.phone) {
      const taken = await db.query.users.findFirst({ where: and(eq(users.phone, dto.phone), ne(users.id, userId)) });
      if (taken) throw new ConflictException('This mobile number is already used by another account.');
    }
    const patch: Partial<typeof users.$inferInsert> = {};
    if (dto.fullName !== undefined) patch.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) patch.phone = dto.phone;
    if (dto.addressLine1 !== undefined) patch.addressLine1 = dto.addressLine1.trim();
    if (dto.addressLine2 !== undefined) patch.addressLine2 = dto.addressLine2.trim() || null;
    if (dto.city !== undefined) patch.city = dto.city.trim();
    if (dto.district !== undefined) patch.district = dto.district;
    if (dto.postalCode !== undefined) patch.postalCode = dto.postalCode.trim();
    if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, userId));
    return this.me(userId);
  }

  async setAvatar(userId: string, input: Buffer) {
    const user = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { avatarUrl: true } });
    const jpeg = await processProductImage(input, { square: 512 });
    const url = await storeImage('avatars', jpeg);
    await db.update(users).set({ avatarUrl: url }).where(eq(users.id, userId));
    await removeImage(user?.avatarUrl);
    return this.me(userId);
  }

  async removeAvatar(userId: string) {
    const user = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { avatarUrl: true } });
    await db.update(users).set({ avatarUrl: null }).where(eq(users.id, userId));
    await removeImage(user?.avatarUrl);
    return this.me(userId);
  }

  async acceptTerms(userId: string) {
    await db.update(users).set({ termsAcceptedAt: new Date() }).where(eq(users.id, userId));
    return { accepted: true };
  }

  async blocks(userId: string) {
    const rows = await db
      .select({ userId: userBlocks.blockedId, name: users.fullName, createdAt: userBlocks.createdAt, storeName: stores.name })
      .from(userBlocks)
      .innerJoin(users, eq(userBlocks.blockedId, users.id))
      .leftJoin(stores, eq(stores.ownerId, users.id))
      .where(eq(userBlocks.blockerId, userId));
    // Display names only - never contact details.
    return rows.map((r) => ({ userId: r.userId, name: r.storeName ?? r.name.split(' ')[0], createdAt: r.createdAt }));
  }

  async unblock(userId: string, blockedId: string) {
    await db.delete(userBlocks).where(and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, blockedId)));
    return { unblocked: true };
  }
}
