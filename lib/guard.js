import { redirect } from 'next/navigation';
import { getSessionUser } from './auth';

export async function adminUser() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/files');
  return user;
}

export async function anyUser() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return user;
}
