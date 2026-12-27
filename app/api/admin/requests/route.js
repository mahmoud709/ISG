import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/auth';
import {
  createNotifications,
  getAccessRequest,
  getFolder,
  getUser,
  logActivity,
  setPermission,
  updateAccessRequest,
} from '../../../../lib/repo';

const LEVELS = new Set(['view', 'download', 'upload', 'edit', 'manage']);

export async function POST(req) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url), 303);
  }

  const form = await req.formData();
  const requestId = String(form.get('requestId') || '');
  const decision = String(form.get('decision') || '');
  const level = String(form.get('level') || 'view');
  const note = String(form.get('note') || '').trim().slice(0, 500);
  const item = await getAccessRequest(requestId);
  const redirect = (result) => {
    const url = new URL('/admin/requests', req.url);
    url.searchParams.set('status', 'pending');
    url.searchParams.set('result', result);
    return NextResponse.redirect(url, 303);
  };

  if (!item || !['approve', 'reject'].includes(decision) || (decision === 'approve' && !LEVELS.has(level))) return redirect('invalid');
  if (item.status === 'approved') return redirect('already-final');
  if (!['pending', 'rejected'].includes(item.status)) return redirect('invalid');

  const [folder, employee] = await Promise.all([getFolder(item.folderId), getUser(item.userId)]);
  if (!employee || employee.active === false) return redirect('user-inactive');
  if (!folder) return redirect('folder-missing');

  const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
  if (decision === 'approve') {
    await setPermission(folder._id, employee._id, level, employee.name || employee.username || employee.email);
  }
  const changed = await updateAccessRequest(item._id, {
    status: nextStatus,
    decisionBy: admin._id,
    decisionByName: admin.name || admin.username || admin.email,
    decidedAt: new Date(),
    decisionNote: note,
    ...(decision === 'approve' ? { grantedLevel: level } : {}),
  });
  if (!changed) return redirect('already-updated');

  const actorName = admin.name || admin.username || admin.email;
  await logActivity({
    folderId: folder._id,
    actor: admin,
    action: decision === 'approve' ? 'access_request_approve' : 'access_request_reject',
    detail: `${employee.name || employee.email} — ${folder.name}`,
    meta: { requestId: item._id, level: decision === 'approve' ? level : null, note },
  });
  await createNotifications([{
    userId: employee._id,
    type: 'request_result',
    title: decision === 'approve' ? 'Access request approved' : 'Access request declined',
    body: decision === 'approve'
      ? `${actorName} approved your request for “${folder.name}” with ${level} access.${note ? ` Note: ${note}` : ''}`
      : `${actorName} declined your request for “${folder.name}”.${note ? ` Note: ${note}` : ''}`,
    link: decision === 'approve' ? `/files?folder=${folder._id}` : '/files',
    actorName,
  }]);

  return redirect(nextStatus);
}
