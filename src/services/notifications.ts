import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/** The one reminder the game sends: energy is full again. */
const ENERGY_FULL_ID = 7101;

export interface NotificationService {
  /** Asks the system for permission once; resolves true when notifications may be shown. */
  requestPermission(): Promise<boolean>;
  /** Replaces any pending energy reminder with one at `at` (ms). */
  scheduleEnergyFull(at: number, title: string, body: string): Promise<void>;
  cancelEnergyFull(): Promise<void>;
}

/** Local notifications on phones; nothing on the web. */
export class LocalNotificationService implements NotificationService {
  private readonly native = Capacitor.isNativePlatform();

  async requestPermission(): Promise<boolean> {
    if (!this.native) return false;
    try {
      const now = await LocalNotifications.checkPermissions();
      if (now.display === 'granted') return true;
      if (now.display === 'denied') return false;
      return (await LocalNotifications.requestPermissions()).display === 'granted';
    } catch {
      return false;
    }
  }

  async scheduleEnergyFull(at: number, title: string, body: string): Promise<void> {
    if (!this.native) return;
    try {
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
      await LocalNotifications.cancel({ notifications: [{ id: ENERGY_FULL_ID }] });
      await LocalNotifications.schedule({
        notifications: [
          { id: ENERGY_FULL_ID, title, body, schedule: { at: new Date(at) }, smallIcon: 'ic_stat_tile' },
        ],
      });
    } catch {
      // A reminder is a nicety; the game never depends on it.
    }
  }

  async cancelEnergyFull(): Promise<void> {
    if (!this.native) return;
    try {
      await LocalNotifications.cancel({ notifications: [{ id: ENERGY_FULL_ID }] });
    } catch {
      // Nothing was pending.
    }
  }
}
