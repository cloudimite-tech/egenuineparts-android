// Adds sample products and services (with photos) to the demo seller's store
// ("AutoGuide Demo Store", created by `npm run demo:create`), so Play
// reviewers and testers see a working catalog.
//
// Photos are read from backend/demo-images/<file> (JPEG/PNG/WebP, any size).
// A listing whose photo is missing is skipped. Re-running updates the same
// listings instead of duplicating them.
//
//   npm run demo:listings
// Against production (both values from Vercel > Settings > Environment Variables):
//   export DATABASE_URL='...'  BLOB_READ_WRITE_TOKEN='...'
//   npm run demo:listings
//   unset DATABASE_URL BLOB_READ_WRITE_TOKEN
import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { put } from '@vercel/blob';
import { and, eq } from 'drizzle-orm';
import { db, queryClient } from './client';
import { categories, productFitments, productImages, products, serviceImages, services, serviceTypes, stores, users } from './schema';
import { processProductImage } from '../uploads/image-processing';

const SELLER_EMAIL = 'reviewer.seller@example.com';
const IMAGES_DIR = join(__dirname, '..', '..', 'demo-images');
const LOCAL_UPLOADS = join(process.cwd(), 'uploads');

type Fit = [make: string, model: string, from: number, to: number];
const PRODUCTS: {
  key: string; image: string; category: string; brand: string; title: string; partNumber: string;
  price: string; compareAtPrice?: string; stock: number; warrantyMonths?: number; description: string; fits: Fit[];
}[] = [
  { key: 'DEMO-OILF', image: 'oil-filter.jpg', category: 'oil-filters', brand: 'Toyota', title: 'Toyota Genuine Oil Filter 90915-YZZE1', partNumber: '90915-YZZE1', price: '1850', stock: 40,
    description: 'Genuine Toyota spin-on oil filter. Replace at every oil change for best engine protection.', fits: [['Toyota', 'Axio', 2012, 2020], ['Toyota', 'Vitz', 2010, 2020], ['Toyota', 'Premio', 2008, 2020]] },
  { key: 'DEMO-BRKP', image: 'brake-pads.jpg', category: 'brake-pad', brand: 'Akebono', title: 'Front Brake Pad Set (Ceramic)', partNumber: 'AN-747WK', price: '8500', compareAtPrice: '9800', stock: 15, warrantyMonths: 6,
    description: 'Low-dust ceramic front brake pads with anti-squeal shims. Sold as a set of 4.', fits: [['Toyota', 'Axio', 2012, 2019], ['Toyota', 'Allion', 2008, 2020]] },
  { key: 'DEMO-BATT', image: 'battery.jpg', category: 'electric-parts', brand: 'Amaron', title: 'Amaron 55B24L Car Battery (45Ah)', partNumber: '55B24L', price: '28500', stock: 8, warrantyMonths: 18,
    description: 'Maintenance-free 45Ah battery for most Japanese hatchbacks and sedans. Free fitting in store.', fits: [['Toyota', 'Axio', 2012, 2020], ['Honda', 'Fit', 2013, 2020], ['Suzuki', 'Swift', 2011, 2022]] },
  { key: 'DEMO-SPRK', image: 'spark-plug.jpg', category: 'spark-plug', brand: 'NGK', title: 'NGK Laser Iridium Spark Plug', partNumber: 'ILKAR7B11', price: '2400', stock: 60, warrantyMonths: 12,
    description: 'Long-life iridium spark plug for smoother starts and better fuel economy. Price is per plug.', fits: [['Toyota', 'Aqua', 2012, 2021], ['Toyota', 'Prius', 2010, 2015]] },
  { key: 'DEMO-OIL0', image: 'engine-oil.jpg', category: 'engine-oil', brand: 'Mobil 1', title: 'Mobil 1 0W-20 Fully Synthetic Engine Oil 4L', partNumber: 'M1-0W20-4L', price: '16500', compareAtPrice: '18200', stock: 25,
    description: 'Fully synthetic 0W-20 engine oil for petrol and hybrid engines. 4 litre pack.', fits: [] },
  { key: 'DEMO-WIPR', image: 'wiper-blades.jpg', category: 'wiper-blades', brand: 'Bosch', title: 'Bosch Aerotwin Wiper Blade Set 26"/16"', partNumber: 'A297S', price: '6900', stock: 20, warrantyMonths: 6,
    description: 'Flat-blade wipers for a quiet, streak-free wipe. Driver and passenger pair.', fits: [['Honda', 'Vezel', 2014, 2021], ['Toyota', 'CHR', 2017, 2023]] },
  { key: 'DEMO-AIRF', image: 'air-filter.jpg', category: 'air-filters', brand: 'Honda', title: 'Honda Genuine Air Filter 17220-5R0-008', partNumber: '17220-5R0-008', price: '3200', stock: 18,
    description: 'Genuine Honda engine air filter. Replace every 20,000 km or once a year.', fits: [['Honda', 'Vezel', 2014, 2021], ['Honda', 'Fit', 2013, 2020]] },
];

const SERVICES: { image: string; type: string; title: string; description: string; priceFrom: string; priceTo?: string; durationMinutes: number }[] = [
  { image: 'service-garage.jpg', type: 'Garages', title: 'Full vehicle service and inspection', priceFrom: '8500', priceTo: '18000', durationMinutes: 120,
    description: 'Engine oil and filter change, air filter check, brake inspection, fluid top-ups and a 25-point safety check.' },
  { image: 'service-ac.jpg', type: 'Auto AC Service', title: 'A/C gas refill and leak test', priceFrom: '6500', durationMinutes: 60,
    description: 'A/C gas refill, UV leak test and cabin filter check. Cold air guaranteed.' },
];

async function uploadImage(file: string, name: string): Promise<string | null> {
  const path = join(IMAGES_DIR, file);
  if (!existsSync(path)) { console.warn(`  ! missing photo demo-images/${file} - skipped`); return null; }
  const clean = await processProductImage(readFileSync(path));
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`products/${name}.jpg`, clean, {
      access: 'public', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    return `${blob.url}?v=${Date.now()}`;
  }
  mkdirSync(LOCAL_UPLOADS, { recursive: true });
  writeFileSync(join(LOCAL_UPLOADS, `${name}.jpg`), clean);
  return `/uploads/${name}.jpg`;
}

async function main() {
  if (process.env.DATABASE_URL?.includes('neon.tech') && !process.env.BLOB_READ_WRITE_TOKEN) {
    console.error('Set BLOB_READ_WRITE_TOKEN too when writing to the live database, so photos go to Vercel Blob.');
    process.exit(1);
  }
  const seller = await db.query.users.findFirst({ where: eq(users.email, SELLER_EMAIL) });
  const store = seller && (await db.query.stores.findFirst({ where: eq(stores.ownerId, seller.id) }));
  if (!store) { console.error('Demo store not found. Run `npm run demo:create -- <password>` first.'); process.exit(1); }

  for (const p of PRODUCTS) {
    const cat = await db.query.categories.findFirst({ where: eq(categories.slug, p.category) });
    if (!cat) console.warn(`  ! category "${p.category}" not found - listing without a category`);
    const url = await uploadImage(p.image, p.key.toLowerCase());
    if (!url) continue;
    const values = {
      storeId: store.id, categoryId: cat?.id ?? null, brand: p.brand, title: p.title, partNumber: p.partNumber,
      description: p.description, currency: 'LKR' as const, price: p.price, compareAtPrice: p.compareAtPrice ?? null,
      stock: p.stock, condition: 'NEW' as const, warrantyMonths: p.warrantyMonths ?? null, isActive: true,
    };
    let row = await db.query.products.findFirst({ where: and(eq(products.storeId, store.id), eq(products.partNumber, p.partNumber)) });
    if (row) await db.update(products).set(values).where(eq(products.id, row.id));
    else [row] = await db.insert(products).values(values).returning();
    await db.delete(productImages).where(eq(productImages.productId, row!.id));
    await db.insert(productImages).values({ productId: row!.id, url, position: 0 });
    await db.delete(productFitments).where(eq(productFitments.productId, row!.id));
    if (p.fits.length)
      await db.insert(productFitments).values(p.fits.map(([make, model, yearFrom, yearTo]) => ({ productId: row!.id, make, model, yearFrom, yearTo })));
    console.log(`  + product  ${p.title}`);
  }

  for (const s of SERVICES) {
    const type = await db.query.serviceTypes.findFirst({ where: eq(serviceTypes.name, s.type) });
    if (!type) { console.warn(`  ! service type "${s.type}" not found - skipped`); continue; }
    const url = await uploadImage(s.image, `demo-svc-${type.slug}`);
    if (!url) continue;
    const values = { storeId: store.id, typeId: type.id, title: s.title, description: s.description, priceFrom: s.priceFrom, priceTo: s.priceTo ?? null, durationMinutes: s.durationMinutes, isActive: true, updatedAt: new Date() };
    let row = await db.query.services.findFirst({ where: and(eq(services.storeId, store.id), eq(services.title, s.title)) });
    if (row) await db.update(services).set(values).where(eq(services.id, row.id));
    else [row] = await db.insert(services).values(values).returning();
    await db.delete(serviceImages).where(eq(serviceImages.serviceId, row!.id));
    await db.insert(serviceImages).values({ serviceId: row!.id, url, position: 0 });
    console.log(`  + service  ${s.title}`);
  }
  console.log('Demo listings ready in AutoGuide Demo Store.');
}

main()
  .catch((err) => { console.error(err); process.exit(1); })
  .finally(async () => { await queryClient.end(); });
