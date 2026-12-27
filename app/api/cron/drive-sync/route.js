import { NextResponse } from 'next/server';
import { syncDriveFiles } from '../../../../lib/storage/drive-sync';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const result = await syncDriveFiles();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error('scheduled Drive sync failed', error);
    return NextResponse.json(
      { error: String(error?.message || error) },
      { status: 502 },
    );
  }
}
