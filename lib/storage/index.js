import { getSettings } from '../repo';
import { localAdapter } from './local';
import { driveAdapter } from './drive';

export async function driverName() {
  const settings = await getSettings();
  return settings.storageDriver || process.env.STORAGE_DRIVER || 'local';
}

export async function getStorage() {
  return (await driverName()) === 'drive' ? driveAdapter : localAdapter;
}

export async function driverLabel() {
  return (await getStorage()).label;
}
