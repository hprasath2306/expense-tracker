import { Capacitor, registerPlugin } from '@capacitor/core';
type Status = {
  connected: boolean;
  email: string;
  last: number;
  error: string;
  revision: string;
  uploaded: string;
};
interface DrivePlugin {
  saveFile(options: { name: string; contents: string }): Promise<void>;
  connect(): Promise<Status>;
  status(): Promise<Status>;
  stage(options: { encrypted?: string; revision: string; now: boolean }): Promise<void>;
  disconnect(): Promise<void>;
}
export const android = Capacitor.getPlatform() === 'android';
export const drive = registerPlugin<DrivePlugin>('SpendWiseDrive');
