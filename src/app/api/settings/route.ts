import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import { requireAdmin } from '@/lib/auth';
import { getAllSettings, setSetting } from '@/lib/db';
import { LOGOS_DIR } from '@/lib/config';
import { csrfGuard, handleError, jsonFail, jsonOk } from '@/lib/api-helpers';
import { hexToRgbTriplet } from '@/lib/color';
import { assertRealImage, sniffImageMime } from '@/lib/image/pipeline';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    await requireAdmin();
    return jsonOk({ settings: getAllSettings() });
  } catch (err) {
    return handleError(err);
  }
}

const EDITABLE = new Set([
  'site_title',
  'site_tagline',
  'meta_description',
  'brand_color',
  'footer_text',
  'login_path',
  'allow_public_uploads',
  'crossing_presets',
]);

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const blocked = csrfGuard(req);
    if (blocked) return blocked;
    await requireAdmin();
    const body = (await req.json()) as Record<string, unknown>;

    for (const key of EDITABLE) {
      if (typeof body[key] !== 'string') continue;
      let value = (body[key] as string).trim();

      if (key === 'brand_color' && !hexToRgbTriplet(value)) {
        return jsonFail('Brand colour must be a hex value like #059669.', 400);
      }
      if (key === 'site_title' && !value) return jsonFail('Site title cannot be empty.', 400);
      if (key === 'login_path') {
        if (value && !/^\/[A-Za-z0-9\-_/]*$/.test(value)) {
          return jsonFail('Admin path must start with / and contain no spaces.', 400);
        }
      }
      if (key === 'allow_public_uploads') value = value === '1' ? '1' : '0';
      if (key === 'crossing_presets') {
        // One preset per line, capped, duplicates removed, "__custom__" reserved.
        const lines = value
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .filter((l) => l.toUpperCase() !== '__CUSTOM__')
          .slice(0, 40);
        value = [...new Set(lines)].join('\n');
      }

      setSetting(key, value);
    }

    if (typeof body.logo_data_url === 'string') {
      const payload = body.logo_data_url;
      if (payload) {
        const match = /^data:([\w/+.-]+);base64,(.*)$/s.exec(payload);
        if (!match) return jsonFail('Logo must be a base64 image data URL.', 400);

        const buffer = Buffer.from(match[2]!, 'base64');
        if (buffer.byteLength > 512 * 1024) return jsonFail('Logo must be under 512KB.', 400);

        // Sniff it rather than trusting the declared mime type.
        await assertRealImage(buffer);

        await fs.mkdir(LOGOS_DIR, { recursive: true });
        const mime = sniffImageMime(buffer);
        const ext =
          mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : mime === 'image/gif' ? 'gif' : 'png';
        const name = `logo-${Date.now()}.${ext}`;
        await fs.writeFile(path.join(LOGOS_DIR, name), buffer);
        setSetting('logo_path', name);
      } else {
        setSetting('logo_path', '');
      }
    }

    return jsonOk({ message: 'Settings saved.', settings: getAllSettings() });
  } catch (err) {
    return handleError(err);
  }
}
