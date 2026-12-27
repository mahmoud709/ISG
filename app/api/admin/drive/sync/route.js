import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../lib/auth';
import { syncDriveFiles } from '../../../../../lib/storage/drive-sync';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const target = new URL('/admin/google', req.url);
  try {
    const result = await syncDriveFiles();
    const summary = `Drive sync complete: ${result.filesCreated} new, ${result.filesUpdated} updated, ${result.foldersCreated} folders imported. Marked ${result.filesMissing} files and ${result.foldersMissing} folders missing from App Files; records kept. Skipped ${result.skippedRootFiles} files at the App Files root and ${result.skippedGoogleFiles} Google-native files or shortcuts.`;
    target.searchParams.set('sync', summary);
  } catch (error) {
    target.searchParams.set('syncError', String(error?.message || error));
  }
  return NextResponse.redirect(target, 303);
}
