import { BadRequestException, Injectable } from '@nestjs/common';
import { SQL, sql } from 'drizzle-orm';
import { db } from '../db/client';

const rowsOf = (r: any): any[] => (Array.isArray(r) ? r : r?.rows ?? []);
const num = (v: any) => Number(v ?? 0);
const money = (v: any) => Math.round(num(v) * 100) / 100;
// Raw queries get dates as ISO text (timestamps are stored in UTC, without a zone).
const ts = (d: Date) => sql`${d.toISOString()}::timestamp`;
const iso = (v: any) => (v == null ? null : v instanceof Date ? v.toISOString() : `${String(v).replace(' ', 'T')}Z`);

// Sri Lanka is UTC+05:30 all year; timestamps are stored in UTC.
const LOCAL_DAY = (col: SQL) => sql`((${col}) + interval '5 hours 30 minutes')::date`;
// What the buyer paid for a line, in LKR.
const LINE_LKR = sql`(coalesce(oi.unit_price_lkr, oi.unit_price * oi.exchange_rate) * oi.quantity)`;

/**
 * Marketplace reports for the admin panel. Every figure covers the chosen
 * period (default 30 days); with a store selected, sales figures are limited
 * to that seller. Cancelled order lines never count as sales.
 */
@Injectable()
export class AnalyticsService {
  async report(daysIn?: number, storeId?: string) {
    const days = Math.min(Math.max(Math.round(daysIn || 30), 1), 730);
    const now = new Date();
    const from = new Date(now.getTime() - days * 86400000);
    const prevFrom = new Date(from.getTime() - days * 86400000);
    if (storeId && !/^[A-Za-z0-9_-]{8,64}$/.test(storeId)) throw new BadRequestException('Unknown store.');
    const store = storeId ? sql`and oi.store_id = ${storeId}` : sql``;
    const pStore = storeId ? sql`and p.store_id = ${storeId}` : sql``;

    const period = async (a: Date, b: Date) => {
      const [s] = rowsOf(
        await db.execute(sql`
          select count(distinct o.id) filter (where oi.fulfillment_status <> 'CANCELLED') as orders,
                 coalesce(sum(${LINE_LKR}) filter (where oi.fulfillment_status <> 'CANCELLED'), 0) as revenue,
                 coalesce(sum(oi.quantity) filter (where oi.fulfillment_status <> 'CANCELLED'), 0) as items,
                 count(*) filter (where oi.fulfillment_status = 'CANCELLED') as cancelled_lines,
                 count(*) as lines,
                 count(distinct o.buyer_id) as buyers
          from order_items oi join orders o on o.id = oi.order_id
          where o.created_at >= ${ts(a)} and o.created_at < ${ts(b)} ${store}`),
      );
      const [u] = rowsOf(
        await db.execute(sql`
          select count(*) filter (where role = 'BUYER') as buyers, count(*) filter (where role = 'SELLER') as sellers
          from users where created_at >= ${ts(a)} and created_at < ${ts(b)} and deleted_at is null`),
      );
      const [ap] = rowsOf(
        await db.execute(sql`
          select count(*) as total, count(*) filter (where status = 'COMPLETED') as completed
          from appointments a where a.created_at >= ${ts(a)} and a.created_at < ${ts(b)} ${storeId ? sql`and a.store_id = ${storeId}` : sql``}`),
      );
      const [se] = rowsOf(await db.execute(sql`select count(*) as n from search_logs where created_at >= ${ts(a)} and created_at < ${ts(b)}`));
      const orders = num(s.orders);
      const revenue = money(s.revenue);
      return {
        orders,
        revenue,
        itemsSold: num(s.items),
        avgOrderValue: orders ? money(revenue / orders) : 0,
        cancelRate: num(s.lines) ? Math.round((num(s.cancelled_lines) / num(s.lines)) * 1000) / 10 : 0,
        buyers: num(s.buyers),
        newBuyers: num(u.buyers),
        newSellers: num(u.sellers),
        appointments: num(ap.total),
        appointmentsCompleted: num(ap.completed),
        searches: num(se.n),
      };
    };

    const [current, previous] = await Promise.all([period(from, now), period(prevFrom, from)]);

    const salesByDay = rowsOf(
      await db.execute(sql`
        select ${LOCAL_DAY(sql`o.created_at`)} as day, count(distinct o.id) filter (where oi.fulfillment_status <> 'CANCELLED') as orders,
               coalesce(sum(${LINE_LKR}) filter (where oi.fulfillment_status <> 'CANCELLED'), 0) as revenue
        from order_items oi join orders o on o.id = oi.order_id
        where o.created_at >= ${ts(from)} ${store}
        group by 1 order by 1`),
    ).map((r) => ({ day: String(r.day instanceof Date ? r.day.toISOString() : r.day).slice(0, 10), orders: num(r.orders), revenue: money(r.revenue) }));

    const statusBreakdown = rowsOf(
      await db.execute(sql`
        select oi.fulfillment_status as status, count(*) as n
        from order_items oi join orders o on o.id = oi.order_id
        where o.created_at >= ${ts(from)} ${store} group by 1`),
    ).map((r) => ({ status: r.status, count: num(r.n) }));

    const topProducts = rowsOf(
      await db.execute(sql`
        select p.id, p.title, p.brand, s.name as store_name, s.id as store_id,
               sum(oi.quantity) as qty, sum(${LINE_LKR}) as revenue, count(distinct oi.order_id) as orders
        from order_items oi join orders o on o.id = oi.order_id
          join products p on p.id = oi.product_id join stores s on s.id = oi.store_id
        where o.created_at >= ${ts(from)} and oi.fulfillment_status <> 'CANCELLED' ${store}
        group by p.id, p.title, p.brand, s.name, s.id
        order by qty desc, revenue desc limit 10`),
    ).map((r) => ({ id: r.id, title: r.title, brand: r.brand, storeId: r.store_id, storeName: r.store_name, qty: num(r.qty), revenue: money(r.revenue), orders: num(r.orders) }));

    const topSellers = storeId
      ? []
      : rowsOf(
          await db.execute(sql`
            select s.id, s.name, s.district, sum(oi.quantity) as qty, sum(${LINE_LKR}) as revenue, count(distinct oi.order_id) as orders
            from order_items oi join orders o on o.id = oi.order_id join stores s on s.id = oi.store_id
            where o.created_at >= ${ts(from)} and oi.fulfillment_status <> 'CANCELLED'
            group by s.id, s.name, s.district order by revenue desc limit 10`),
        ).map((r) => ({ id: r.id, name: r.name, district: r.district, qty: num(r.qty), revenue: money(r.revenue), orders: num(r.orders) }));

    // Sales per main category (sub-categories roll up into their parent).
    const topCategories = rowsOf(
      await db.execute(sql`
        select coalesce(parent.name, c.name, 'Uncategorised') as name, sum(oi.quantity) as qty, sum(${LINE_LKR}) as revenue
        from order_items oi join orders o on o.id = oi.order_id join products p on p.id = oi.product_id
          left join categories c on c.id = p.category_id left join categories parent on parent.id = c.parent_id
        where o.created_at >= ${ts(from)} and oi.fulfillment_status <> 'CANCELLED' ${store}
        group by 1 order by revenue desc limit 10`),
    ).map((r) => ({ name: r.name, qty: num(r.qty), revenue: money(r.revenue) }));

    const ordersByDistrict = rowsOf(
      await db.execute(sql`
        select coalesce(nullif(o.district, ''), o.city, 'Unknown') as district, count(distinct o.id) as orders, sum(${LINE_LKR}) as revenue
        from order_items oi join orders o on o.id = oi.order_id
        where o.created_at >= ${ts(from)} and oi.fulfillment_status <> 'CANCELLED' ${store}
        group by 1 order by orders desc limit 10`),
    ).map((r) => ({ district: r.district, orders: num(r.orders), revenue: money(r.revenue) }));

    const topSearches = rowsOf(
      await db.execute(sql`
        select query, count(*) as n, round(avg(result_count)) as avg_results, max(created_at) as last_at
        from search_logs where created_at >= ${ts(from)} group by query order by n desc, last_at desc limit 15`),
    ).map((r) => ({ query: r.query, count: num(r.n), avgResults: num(r.avg_results), lastAt: iso(r.last_at) }));

    // Demand nobody is meeting yet: searches that found nothing.
    const zeroResultSearches = rowsOf(
      await db.execute(sql`
        select query, count(*) as n, max(created_at) as last_at
        from search_logs where created_at >= ${ts(from)} and result_count = 0
        group by query order by n desc, last_at desc limit 10`),
    ).map((r) => ({ query: r.query, count: num(r.n), lastAt: iso(r.last_at) }));

    const topWishlisted = rowsOf(
      await db.execute(sql`
        select p.id, p.title, s.name as store_name, count(*) as n
        from wishlist_items w join products p on p.id = w.product_id join stores s on s.id = p.store_id
        where p.is_active = true ${pStore} group by p.id, p.title, s.name order by n desc limit 10`),
    ).map((r) => ({ id: r.id, title: r.title, storeName: r.store_name, count: num(r.n) }));

    const topServices = rowsOf(
      await db.execute(sql`
        select sv.id, sv.title, s.name as store_name, t.name as type_name, count(*) as n,
               count(*) filter (where a.status = 'COMPLETED') as completed
        from appointments a join services sv on sv.id = a.service_id join stores s on s.id = a.store_id
          join service_types t on t.id = sv.type_id
        where a.created_at >= ${ts(from)} ${storeId ? sql`and a.store_id = ${storeId}` : sql``}
        group by sv.id, sv.title, s.name, t.name order by n desc limit 10`),
    ).map((r) => ({ id: r.id, title: r.title, storeName: r.store_name, type: r.type_name, count: num(r.n), completed: num(r.completed) }));

    const topRated = rowsOf(
      await db.execute(sql`
        select p.id, p.title, s.name as store_name, round(avg(r.rating)::numeric, 1) as rating, count(*) as n
        from reviews r join products p on p.id = r.product_id join stores s on s.id = p.store_id
        where p.is_active = true ${pStore}
        group by p.id, p.title, s.name having count(*) >= 1 order by rating desc, n desc limit 10`),
    ).map((r) => ({ id: r.id, title: r.title, storeName: r.store_name, rating: num(r.rating), reviews: num(r.n) }));

    const lowStock = rowsOf(
      await db.execute(sql`
        select p.id, p.title, p.stock, s.name as store_name
        from products p join stores s on s.id = p.store_id
        where p.is_active = true and s.status = 'APPROVED' and p.stock <= 3 ${pStore}
        order by p.stock asc, p.title limit 15`),
    ).map((r) => ({ id: r.id, title: r.title, stock: num(r.stock), storeName: r.store_name }));

    const stores = rowsOf(
      await db.execute(sql`select id, name from stores where status in ('APPROVED', 'SUSPENDED') order by name`),
    ).map((r) => ({ id: r.id, name: r.name }));

    return {
      days,
      from,
      to: now,
      storeId: storeId ?? null,
      current,
      previous,
      salesByDay,
      statusBreakdown,
      topProducts,
      topSellers,
      topCategories,
      ordersByDistrict,
      topSearches,
      zeroResultSearches,
      topWishlisted,
      topServices,
      topRated,
      lowStock,
      stores,
    };
  }
}
