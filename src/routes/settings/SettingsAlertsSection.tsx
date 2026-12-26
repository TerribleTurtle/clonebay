import React, { useState } from 'react';
import { toast } from '../../hooks/use-toast';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  getDesktopNotificationPermission,
  playAlertChime,
  requestDesktopNotificationPermission,
  sendTestDesktopNotification,
  type DesktopNotificationPermission,
} from '../../utils/alertNotifier';

export const SettingsAlertsSection: React.FC = () => {
  const audioAlertsEnabled = useSettingsStore((state) => state.audioAlertsEnabled);
  const desktopAlertsEnabled = useSettingsStore((state) => state.desktopAlertsEnabled);
  const setAudioAlertsEnabled = useSettingsStore((state) => state.setAudioAlertsEnabled);
  const setDesktopAlertsEnabled = useSettingsStore((state) => state.setDesktopAlertsEnabled);
  const [permission, setPermission] = useState<DesktopNotificationPermission>(
    getDesktopNotificationPermission
  );
  const [requestingPermission, setRequestingPermission] = useState(false);

  const handleAudioToggle = (nextChecked: boolean) => {
    setAudioAlertsEnabled(nextChecked);
    toast({
      type: nextChecked ? 'success' : 'default',
      title: nextChecked ? 'Audio Chime Enabled' : 'Audio Chime Disabled',
      description: nextChecked
        ? 'Clone Bay will play a chime when a pilot newly enters Red status.'
        : 'Clone Bay will stay silent when timers expire.',
    });
  };

  const handleDesktopToggle = async (nextChecked: boolean) => {
    if (requestingPermission) return;
    if (!nextChecked) {
      setDesktopAlertsEnabled(false);
      toast({
        type: 'default',
        title: 'Desktop Alerts Disabled',
        description: 'Clone Bay will no longer send desktop notifications.',
      });
      return;
    }
    const current = getDesktopNotificationPermission();
    if (current === 'unsupported') {
      setPermission('unsupported');
      toast({
        type: 'warning',
        title: 'Desktop Alerts Unavailable',
        description: 'This browser does not support desktop notifications.',
      });
      return;
    }
    if (current === 'granted') {
      setPermission('granted');
      setDesktopAlertsEnabled(true);
      toast({
        type: 'success',
        title: 'Desktop Alerts Enabled',
        description: 'You will be notified when a pilot newly enters Red status.',
      });
      return;
    }
    setRequestingPermission(true);
    try {
      const result = await requestDesktopNotificationPermission();
      setPermission(result);
      if (result === 'granted') {
        setDesktopAlertsEnabled(true);
        toast({
          type: 'success',
          title: 'Desktop Alerts Enabled',
          description: 'You will be notified when a pilot newly enters Red status.',
        });
      } else {
        setDesktopAlertsEnabled(false);
        toast({
          type: 'warning',
          title: 'Permission Blocked',
          description: 'Allow notifications in your browser site settings to enable desktop alerts.',
        });
      }
    } finally {
      setRequestingPermission(false);
    }
  };

  const handleTestSound = () => {
    const played = playAlertChime();
    if (!played) {
      toast({
        type: 'warning',
        title: 'Audio Unavailable',
        description: 'Your browser blocked or does not support Web Audio playback.',
      });
    }
  };

  const handleTestNotification = async () => {
    if (requestingPermission) return;
    let current = getDesktopNotificationPermission();
    if (current === 'unsupported') {
      setPermission('unsupported');
      toast({
        type: 'warning',
        title: 'Desktop Alerts Unavailable',
        description: 'This browser does not support desktop notifications.',
      });
      return;
    }
    if (current === 'default') {
      setRequestingPermission(true);
      try {
        current = await requestDesktopNotificationPermission();
        setPermission(current);
      } finally {
        setRequestingPermission(false);
      }
    }
    if (current !== 'granted') {
      setPermission(current);
      toast({
        type: 'warning',
        title: 'Permission Blocked',
        description: 'Allow notifications in your browser site settings to test desktop alerts.',
      });
      return;
    }
    const sent = sendTestDesktopNotification(() => {
      toast({
        type: 'warning',
        title: 'Notification Suppressed',
        description:
          'Your browser or OS blocked the popup. Check Windows Focus Assist / Do Not Disturb or site permissions.',
      });
    });
    if (!sent) {
      toast({
        type: 'warning',
        title: 'Notification Blocked',
        description: 'The browser prevented showing the test desktop notification.',
      });
      return;
    }
    toast({
      type: 'success',
      title: 'Test Notification Sent',
      description:
        'If no OS popup appeared, check Windows Focus Assist / Do Not Disturb or browser notification settings.',
    });
  };

  const desktopActive = desktopAlertsEnabled && permission === 'granted';
  const permissionNote =
    permission === 'unsupported'
      ? 'Not supported in this browser.'
      : permission === 'denied'
        ? 'Blocked in browser site settings.'
        : desktopActive
          ? 'Active: sends OS notifications when a pilot hits Red.'
          : permission === 'granted'
            ? 'Paused in Clone Bay (browser permission is still granted).'
            : 'Prompts for browser permission when enabled.';

  return (
    <section aria-labelledby="timer-alerts-heading" className="space-y-4 pt-8 border-t border-line/60">
      <div>
        <h2 id="timer-alerts-heading" className="text-base font-semibold text-ink-primary">
          Timer Alerts
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Notify you only when a live or demo pilot newly enters Red status. Preview mode stays silent.
        </p>
      </div>

      <div className="divide-y divide-line/50 border-t border-b border-line/60">
        <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-[220px]">
            <input
              id="settings-audio-alerts"
              type="checkbox"
              checked={audioAlertsEnabled}
              onChange={(event) => handleAudioToggle(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <label htmlFor="settings-audio-alerts" className="cursor-pointer">
              <span className="block text-sm font-medium text-ink-primary">
                Audio chime on Red alert
              </span>
              <span className="block text-xs text-ink-secondary mt-0.5">
                Plays a brief two-tone chime in this browser tab.
              </span>
            </label>
          </div>
          <button
            type="button"
            onClick={handleTestSound}
            className="h-8 px-3 rounded-sm border border-control bg-panel text-xs font-sans text-ink-secondary hover:text-ink-primary hover:border-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Test sound
          </button>
        </div>

        <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-[220px]">
            <input
              id="settings-desktop-alerts"
              type="checkbox"
              checked={desktopActive}
              disabled={permission === 'unsupported' || requestingPermission}
              onChange={(event) => {
                void handleDesktopToggle(event.target.checked);
              }}
              className="mt-0.5 h-4 w-4 accent-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
            />
            <label htmlFor="settings-desktop-alerts" className="cursor-pointer">
              <span className="block text-sm font-medium text-ink-primary">
                Desktop notification on Red alert
              </span>
              <span className="block text-xs text-ink-secondary mt-0.5">{permissionNote}</span>
            </label>
          </div>
          <button
            type="button"
            disabled={permission === 'unsupported' || requestingPermission}
            onClick={() => {
              void handleTestNotification();
            }}
            className="h-8 px-3 rounded-sm border border-control bg-panel text-xs font-sans text-ink-secondary hover:text-ink-primary hover:border-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            Test notification
          </button>
        </div>
      </div>
    </section>
  );
};
