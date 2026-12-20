import { put, del } from '@vercel/blob';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { createId } from '../common/id';

const UPLOADS_DIR = join(process.cwd(), 'uploads');

/**
 * Saves an already-processed JPEG and returns its public URL: Vercel Blob in
 * production (serverless has no disk), the local uploads/ folder otherwise.
 * The file name is always server-chosen.
 */
export async function storeImage(folder: 'products' | 'avatars', jpeg: Buffer): Promise<string> {
  const name = `${createId()}.jpg`;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`${folder}/${name}`, jpeg, {
      access: 'public',
      contentType: 'image/jpeg',
      addRandomSuffix: false,
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    return blob.url;
  }
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(join(UPLOADS_DIR, name), jpeg);
  return `/uploads/${name}`;
}

/** Best-effort removal of an image this app stored earlier. */
export async function removeImage(url: string | null | undefined) {
  if (!url) return;
  try {
    if (url.startsWith('/uploads/')) await unlink(join(UPLOADS_DIR, url.slice('/uploads/'.length).replace(/[\\/]/g, '')));
    else if (process.env.BLOB_READ_WRITE_TOKEN && url.includes('.blob.vercel-storage.com/')) await del(url);
  } catch {
    /* already gone */
  }
}
