import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { stores, supportMessages, supportTickets, users } from '../db/schema';
import { MailService } from '../mail/mail.service';
import { audit } from '../admin/audit';

export const SUPPORT_CATEGORIES = ['ACCOUNT', 'ORDER', 'SELLER', 'APPOINTMENT', 'TECHNICAL', 'OTHER'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export type SupportStatus = 'OPEN' | 'ANSWERED' | 'CLOSED';

const MAX_OPEN_TICKETS = 5;

@Injectable()
export class SupportService {
  constructor(private readonly mail: MailService) {}

  // ---------------------------------------------------------------- users

  async myTickets(userId: string) {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.updatedAt));
    return Promise.all(rows.map((t) => this.summary(t, 'user')));
  }

  /** Tickets with a support reply the user hasn't seen (for the Account badge). */
  async unreadForUser(userId: string) {
    const [r] = await db
      .select({ n: count() })
      .from(supportTickets)
      .where(
        and(
          eq(supportTickets.userId, userId),
          sql`exists (select 1 from ${supportMessages} m where m.ticket_id = ${supportTickets.id} and m.from_support = true
                and (${supportTickets.userLastReadAt} is null or m.created_at > ${supportTickets.userLastReadAt}))`,
        ),
      );
    return { unread: Number(r.n) };
  }

  async create(userId: string, dto: { category: SupportCategory; subject: string; message: string }) {
    const [open] = await db
      .select({ n: count() })
      .from(supportTickets)
      .where(and(eq(supportTickets.userId, userId), inArray(supportTickets.status, ['OPEN', 'ANSWERED'])));
    if (Number(open.n) >= MAX_OPEN_TICKETS) {
      throw new BadRequestException('You already have several open requests. Please continue in one of those, or close one first.');
    }
    const now = new Date();
    const [ticket] = await db
      .insert(supportTickets)
      .values({ userId, category: dto.category, subject: dto.subject.trim(), status: 'OPEN', userLastReadAt: now, createdAt: now, updatedAt: now })
      .returning();
    await db.insert(supportMessages).values({ ticketId: ticket.id, senderId: userId, body: dto.message.trim(), createdAt: now });
    return this.thread(ticket.id, userId);
  }

  async thread(ticketId: string, userId: string) {
    const ticket = await this.ownTicket(ticketId, userId);
    await db.update(supportTickets).set({ userLastReadAt: new Date() }).where(eq(supportTickets.id, ticket.id));
    return this.withMessages(ticket);
  }

  async userReply(ticketId: string, userId: string, body: string) {
    const ticket = await this.ownTicket(ticketId, userId);
    const now = new Date();
    await db.insert(supportMessages).values({ ticketId, senderId: userId, body: body.trim(), createdAt: now });
    // A new message from the user (re)opens the ticket for the support team.
    await db.update(supportTickets).set({ status: 'OPEN', updatedAt: now, userLastReadAt: now }).where(eq(supportTickets.id, ticket.id));
    return this.thread(ticketId, userId);
  }

  async userClose(ticketId: string, userId: string) {
    await this.ownTicket(ticketId, userId);
    await db.update(supportTickets).set({ status: 'CLOSED', updatedAt: new Date() }).where(eq(supportTickets.id, ticketId));
    return this.thread(ticketId, userId);
  }

  // ---------------------------------------------------------------- admins

  async adminList(status?: SupportStatus) {
    const rows = await db
      .select({ t: supportTickets, name: users.fullName, email: users.email, role: users.role, storeName: stores.name })
      .from(supportTickets)
      .innerJoin(users, eq(users.id, supportTickets.userId))
      .leftJoin(stores, eq(stores.ownerId, users.id))
      .where(status ? eq(supportTickets.status, status) : undefined)
      // Oldest waiting first for open tickets, newest activity first otherwise.
      .orderBy(status === 'OPEN' ? asc(supportTickets.updatedAt) : desc(supportTickets.updatedAt))
      .limit(200);
    return Promise.all(
      rows.map(async (r) => ({
        ...(await this.summary(r.t, 'admin')),
        user: { id: r.t.userId, name: r.name, email: r.email, role: r.role, storeName: r.storeName },
      })),
    );
  }

  async adminCounts() {
    const rows = await db.select({ status: supportTickets.status, n: count() }).from(supportTickets).groupBy(supportTickets.status);
    const out: Record<SupportStatus, number> = { OPEN: 0, ANSWERED: 0, CLOSED: 0 };
    for (const r of rows) out[r.status] = Number(r.n);
    return out;
  }

  async adminThread(ticketId: string, adminId: string) {
    const ticket = await db.query.supportTickets.findFirst({ where: eq(supportTickets.id, ticketId) });
    if (!ticket) throw new NotFoundException('Support request not found.');
    await db.update(supportTickets).set({ adminLastReadAt: new Date() }).where(eq(supportTickets.id, ticketId));
    const user = await db.query.users.findFirst({
      where: eq(users.id, ticket.userId),
      columns: { id: true, fullName: true, email: true, phone: true, role: true, city: true, district: true, createdAt: true, bannedAt: true, deletedAt: true, avatarUrl: true },
    });
    const store = await db.query.stores.findFirst({ where: eq(stores.ownerId, ticket.userId), columns: { id: true, name: true, status: true } });
    await audit(adminId, 'support.view', 'SUPPORT', ticketId);
    return { ...(await this.withMessages(ticket)), user, store: store ?? null };
  }

  async adminReply(ticketId: string, adminId: string, body: string, close = false) {
    const ticket = await db.query.supportTickets.findFirst({ where: eq(supportTickets.id, ticketId) });
    if (!ticket) throw new NotFoundException('Support request not found.');
    const now = new Date();
    await db.insert(supportMessages).values({ ticketId, senderId: adminId, fromSupport: true, body: body.trim(), createdAt: now });
    await db
      .update(supportTickets)
      .set({ status: close ? 'CLOSED' : 'ANSWERED', updatedAt: now, adminLastReadAt: now })
      .where(eq(supportTickets.id, ticketId));
    await audit(adminId, 'support.reply', 'SUPPORT', ticketId);
    const user = await db.query.users.findFirst({ where: eq(users.id, ticket.userId), columns: { email: true, deletedAt: true } });
    if (user && !user.deletedAt) {
      this.mail
        .sendInfo(
          user.email,
          'AutoGuide support replied',
          `We replied to your support request "${ticket.subject}". Open the AutoGuide app and go to Account > Help & support to read it and reply.`,
        )
        .catch(() => {});
    }
    return this.adminThread(ticketId, adminId);
  }

  async adminSetStatus(ticketId: string, adminId: string, status: SupportStatus) {
    const ticket = await db.query.supportTickets.findFirst({ where: eq(supportTickets.id, ticketId) });
    if (!ticket) throw new NotFoundException('Support request not found.');
    await db.update(supportTickets).set({ status, updatedAt: new Date() }).where(eq(supportTickets.id, ticketId));
    await audit(adminId, `support.${status.toLowerCase()}`, 'SUPPORT', ticketId);
    return this.adminThread(ticketId, adminId);
  }

  // ---------------------------------------------------------------- helpers

  private async ownTicket(ticketId: string, userId: string) {
    const ticket = await db.query.supportTickets.findFirst({ where: eq(supportTickets.id, ticketId) });
    if (!ticket) throw new NotFoundException('Support request not found.');
    if (ticket.userId !== userId) throw new ForbiddenException('This isn’t your support request.');
    return ticket;
  }

  private async withMessages(ticket: typeof supportTickets.$inferSelect) {
    const msgs = await db
      .select({ id: supportMessages.id, body: supportMessages.body, fromSupport: supportMessages.fromSupport, createdAt: supportMessages.createdAt })
      .from(supportMessages)
      .where(eq(supportMessages.ticketId, ticket.id))
      .orderBy(asc(supportMessages.createdAt));
    return { ...ticket, messages: msgs };
  }

  private async summary(t: typeof supportTickets.$inferSelect, side: 'user' | 'admin') {
    const last = await db
      .select({ body: supportMessages.body, fromSupport: supportMessages.fromSupport, createdAt: supportMessages.createdAt })
      .from(supportMessages)
      .where(eq(supportMessages.ticketId, t.id))
      .orderBy(desc(supportMessages.createdAt))
      .limit(1);
    const readAt = side === 'user' ? t.userLastReadAt : t.adminLastReadAt;
    const [unread] = await db
      .select({ n: count() })
      .from(supportMessages)
      .where(
        and(
          eq(supportMessages.ticketId, t.id),
          eq(supportMessages.fromSupport, side === 'user'),
          readAt ? gt(supportMessages.createdAt, readAt) : undefined,
        ),
      );
    return {
      id: t.id,
      category: t.category,
      subject: t.subject,
      status: t.status,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      lastMessage: last[0] ?? null,
      unread: Number(unread.n),
    };
  }
}
