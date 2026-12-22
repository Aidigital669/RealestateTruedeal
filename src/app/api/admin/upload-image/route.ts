import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { saveImageIfBase64Async, persistUploadedFile } from '@/lib/image-storage';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ALLOWED_MEDIA_EXTS: Record<string, { ext: string; mime: string; kind: 'IMAGE' | 'VIDEO' | 'DOCUMENT' }> = {
  '.jpg': { ext: '.jpg', mime: 'image/jpeg', kind: 'IMAGE' },
  '.jpeg': { ext: '.jpg', mime: 'image/jpeg', kind: 'IMAGE' },
  '.png': { ext: '.png', mime: 'image/png', kind: 'IMAGE' },
  '.webp': { ext: '.webp', mime: 'image/webp', kind: 'IMAGE' },
  '.gif': { ext: '.gif', mime: 'image/gif', kind: 'IMAGE' },
  '.svg': { ext: '.svg', mime: 'image/svg+xml', kind: 'IMAGE' },
  '.mp4': { ext: '.mp4', mime: 'video/mp4', kind: 'VIDEO' },
  '.mov': { ext: '.mov', mime: 'video/quicktime', kind: 'VIDEO' },
  '.m4v': { ext: '.m4v', mime: 'video/x-m4v', kind: 'VIDEO' },
  '.webm': { ext: '.webm', mime: 'video/webm', kind: 'VIDEO' },
  '.3gp': { ext: '.3gp', mime: 'video/3gpp', kind: 'VIDEO' },
  '.pdf': { ext: '.pdf', mime: 'application/pdf', kind: 'DOCUMENT' }
};

function resolveMediaMeta(file: File): { ext: string; mime: string; kind: 'IMAGE' | 'VIDEO' | 'DOCUMENT' } {
  const originalExt = path.extname(file.name || '').toLowerCase();
  if (originalExt && ALLOWED_MEDIA_EXTS[originalExt]) {
    const entry = ALLOWED_MEDIA_EXTS[originalExt];
    return { ext: entry.ext, mime: file.type || entry.mime, kind: entry.kind };
  }
  const t = (file.type || '').toLowerCase();
  if (t.startsWith('video/')) {
    const sub = t.split('/')[1]?.split(';')[0] || 'mp4';
    const ext = sub === 'quicktime' ? '.mov' : sub === 'webm' ? '.webm' : '.mp4';
    return { ext, mime: t, kind: 'VIDEO' };
  }
  if (t === 'application/pdf') {
    return { ext: '.pdf', mime: 'application/pdf', kind: 'DOCUMENT' };
  }
  if (t === 'image/png') return { ext: '.png', mime: 'image/png', kind: 'IMAGE' };
  if (t === 'image/webp') return { ext: '.webp', mime: 'image/webp', kind: 'IMAGE' };
  if (t === 'image/gif') return { ext: '.gif', mime: 'image/gif', kind: 'IMAGE' };
  return { ext: '.jpg', mime: t || 'image/jpeg', kind: 'IMAGE' };
}

const TARGET_DIR = path.join(process.cwd(), 'public', 'uploads', 'properties');
const ANV_TARGET_DIR = path.resolve('d:/AiDigitals_Projects/AnvReality/public/uploads/properties');

function ensureDirectories() {
  if (!fs.existsSync(TARGET_DIR)) {
    fs.mkdirSync(TARGET_DIR, { recursive: true });
  }
  try {
    if (fs.existsSync(path.resolve('d:/AiDigitals_Projects/AnvReality')) && !fs.existsSync(ANV_TARGET_DIR)) {
      fs.mkdirSync(ANV_TARGET_DIR, { recursive: true });
    }
  } catch {
    // ignore
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';

    // Handle JSON payload with base64 data URL
    if (contentType.includes('application/json')) {
      const body = await req.json();
      const base64Str = body.image || body.dataUrl || body.file;
      const propertyId = body.propertyId || 'admin';
      const index = body.index || 1;

      if (!base64Str) {
        return NextResponse.json({ success: false, error: 'No image data provided' }, { status: 400 });
      }

      const fileUrl = await saveImageIfBase64Async(base64Str, propertyId, index);
      return NextResponse.json({ success: true, url: fileUrl });
    }

    // Handle Multipart FormData
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const propertyId = (formData.get('propertyId') as string) || 'admin';

      if (!file) {
        return NextResponse.json({ success: false, error: 'No file uploaded' }, { status: 400 });
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      ensureDirectories();
      const { ext: cleanExt, mime: mimeType, kind: mediaType } = resolveMediaMeta(file);
      const safePropId = String(propertyId).replace(/[^a-zA-Z0-9_-]/g, '');
      const kindPrefix = mediaType === 'VIDEO' ? 'vid' : mediaType === 'DOCUMENT' ? 'doc' : 'img';
      const filename = `prop_${safePropId}_${kindPrefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}${cleanExt}`;
      const filePath = path.join(TARGET_DIR, filename);

      fs.writeFileSync(filePath, buffer);

      try {
        if (fs.existsSync(path.resolve('d:/AiDigitals_Projects/AnvReality'))) {
          fs.writeFileSync(path.join(ANV_TARGET_DIR, filename), buffer);
        }
      } catch {
        // ignore
      }

      const fileUrl = `/uploads/properties/${filename}`;

      // Persist to Postgres database
      await persistUploadedFile(fileUrl, filename, mimeType, buffer.toString('base64'), buffer.length);

      return NextResponse.json({
        success: true,
        url: fileUrl,
        mimeType,
        mediaType,
        sizeBytes: buffer.length
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported Content-Type' }, { status: 400 });
  } catch (err: any) {
    console.error('Upload image error:', err);
    return NextResponse.json({ success: false, error: err.message || 'Image upload failed' }, { status: 500 });
  }
}
