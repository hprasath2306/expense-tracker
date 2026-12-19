import { Capacitor, registerPlugin } from '@capacitor/core';
export const frequencies = {
  daily: 'Daily',
  three: 'Every 3 days',
  weekly: 'Weekly',
  monthly: 'Monthly',
  manual: 'Manual only',
};
export type Schedule = {
  mode: keyof typeof frequencies;
  time: string;
  smart: boolean;
};
export type DriveFile = { id: string; date: string };
type Status = Schedule & {
  connected: boolean;
  scheduled: boolean;
  email: string;
  last: number;
  error: string;
  revision: string;
  uploaded: string;
  paused: boolean;
  hasCount: boolean;
  cleanupError: boolean;
};
interface DrivePlugin {
  verifyDevice(): Promise<void>;
  pendingBackup(): Promise<{ contents: string }>;
  verifyMigration(options: { encrypted: string; count: number }): Promise<void>;
  saveFile(options: { name: string; contents: string }): Promise<void>;
  connect(): Promise<Status>;
  status(): Promise<Status>;
  configure(options: Schedule): Promise<Status>;
  history(): Promise<{ files: DriveFile[] }>;
  download(options: { id: string }): Promise<{ contents: string }>;
  protectRestore(): Promise<void>;
  stage(options: {
    encrypted?: string;
    revision: string;
    now: boolean;
    count: number;
    resume: boolean;
  }): Promise<void>;
  disconnect(): Promise<void>;
}
export const android = Capacitor.getPlatform() === 'android';
export const drive = registerPlugin<DrivePlugin>('SpendWiseDrive');
