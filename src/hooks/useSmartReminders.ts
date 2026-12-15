import { useCallback, useEffect, useRef, useState } from 'react';
import { getLocalEpochDay } from '../domain/nutrition';
import { Language, ReminderSettings } from '../domain/types';

export interface ActiveReminderAlert {
  type: 'water' | 'workout';
  triggeredAt: number;
}

interface UseSmartRemindersParams {
  lang: Language;
  settings: ReminderSettings;
  todayWaterMl: number;
  dailyWaterGoalMl: number;
  hasCompletedWorkoutToday: boolean;
  onUpdateSettings: (patch: Partial<ReminderSettings>) => void;
}

let sharedReminderAudioCtx: AudioContext | null = null;

function getSharedReminderAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedReminderAudioCtx && sharedReminderAudioCtx.state !== 'closed') {
    return sharedReminderAudioCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  sharedReminderAudioCtx = new AudioCtx();
  return sharedReminderAudioCtx;
}

function playReminderChime() {
  try {
    const ctx = getSharedReminderAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    [0, 0.18].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 660 : 880, ctx.currentTime + offset);
      gain.gain.setValueAtTime(0.11, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.17);
    });
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

function parseMinutesOfDay(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr ?? '18', 10);
  const m = parseInt(mStr ?? '0', 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 18 * 60;
  return Math.min(23, Math.max(0, h)) * 60 + Math.min(59, Math.max(0, m));
}

export function useSmartReminders({
  lang,
  settings,
  todayWaterMl,
  dailyWaterGoalMl,
  hasCompletedWorkoutToday,
  onUpdateSettings,
}: UseSmartRemindersParams) {
  const [activeAlert, setActiveAlert] = useState<ActiveReminderAlert | null>(null);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission | 'unsupported'>(() => {
      try {
        return typeof Notification !== 'undefined'
          ? Notification.permission
          : 'unsupported';
      } catch {
        return 'unsupported';
      }
    });

  const dispatchNotification = useCallback(
    (type: 'water' | 'workout') => {
      const title =
        type === 'water'
          ? lang === 'ar'
            ? 'تذكير شرب الماء'
            : 'Hydration Reminder'
          : lang === 'ar'
          ? 'موعد التمرين اليومي'
          : 'Workout Time';

      const body =
        type === 'water'
          ? lang === 'ar'
            ? `اشرب كوب ماء الآن (${todayWaterMl} / ${dailyWaterGoalMl} مل اليوم).`
            : `Time for a glass of water (${todayWaterMl} / ${dailyWaterGoalMl} ml today).`
          : lang === 'ar'
          ? 'حان وقت بدء تمرينك المجدول — استعد لجلسة قوية!'
          : 'Your scheduled workout time is here — let’s get moving!';

      playReminderChime();
      setActiveAlert({ type, triggeredAt: Date.now() });

      const androidBridge =
        typeof window !== 'undefined'
          ? (
              window as unknown as {
                AzmFitAndroid?: {
                  notifyTimerComplete?: (t: string, b: string) => void;
                };
              }
            ).AzmFitAndroid
          : undefined;

      if (androidBridge && typeof androidBridge.notifyTimerComplete === 'function') {
        try {
          androidBridge.notifyTimerComplete(title, body);
        } catch {
          // Ignore Android bridge errors
        }
      }

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([120, 70, 120]);
        } catch {
          // Ignore vibration errors
        }
      }

      let canNotify = false;
      try {
        canNotify =
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted';
      } catch {
        canNotify = false;
      }

      if (canNotify) {
        try {
          new Notification(title, {
            body,
            icon: '/pwa-192x192.png',
            tag: `strength-fitness-reminder-${type}`,
          });
        } catch {
          // Ignore if browser/iframe blocks direct Notification constructor
        }
      }
    },
    [dailyWaterGoalMl, lang, todayWaterMl]
  );

  const dispatchRef = useRef(dispatchNotification);
  dispatchRef.current = dispatchNotification;

  const liveParamsRef = useRef({
    settings,
    todayWaterMl,
    dailyWaterGoalMl,
    hasCompletedWorkoutToday,
    onUpdateSettings,
  });
  liveParamsRef.current = {
    settings,
    todayWaterMl,
    dailyWaterGoalMl,
    hasCompletedWorkoutToday,
    onUpdateSettings,
  };

  const checkDueReminders = useCallback(() => {
    const {
      settings: s,
      todayWaterMl: waterMl,
      dailyWaterGoalMl: waterGoalMl,
      hasCompletedWorkoutToday: completedToday,
      onUpdateSettings: updateSettings,
    } = liveParamsRef.current;

    const now = new Date();
    const nowMs = now.getTime();
    const currentHour = now.getHours();
    const currentMinutes = currentHour * 60 + now.getMinutes();
    const todayEpoch = getLocalEpochDay(now);

    const patch: Partial<ReminderSettings> = {};
    let waterDue = false;
    let workoutDue = false;

    if (
      s.waterEnabled &&
      waterMl < waterGoalMl &&
      currentHour >= s.waterStartHour &&
      currentHour < s.waterEndHour
    ) {
      const intervalMs = s.waterIntervalMinutes * 60_000;
      const lastWater = s.lastWaterNotifiedAt ?? 0;
      if (nowMs - lastWater >= intervalMs) {
        patch.lastWaterNotifiedAt = nowMs;
        waterDue = true;
      }
    }

    if (
      s.workoutEnabled &&
      !completedToday &&
      s.workoutDays.includes(now.getDay()) &&
      s.lastWorkoutNotifiedDay !== todayEpoch
    ) {
      const scheduledMinutes = parseMinutesOfDay(s.workoutTime);
      if (currentMinutes >= scheduledMinutes) {
        patch.lastWorkoutNotifiedDay = todayEpoch;
        workoutDue = true;
      }
    }

    if (waterDue || workoutDue) {
      updateSettings(patch);
      if (waterDue) {
        dispatchRef.current('water');
      }
      if (workoutDue) {
        dispatchRef.current('workout');
      }
    }
  }, []);

  const remindersEnabled = settings.waterEnabled || settings.workoutEnabled;

  useEffect(() => {
    if (!remindersEnabled) return;
    checkDueReminders();
    const timer = window.setInterval(checkDueReminders, 30_000);
    const onFocusOrVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDueReminders();
      }
    };
    window.addEventListener('focus', onFocusOrVisibility);
    document.addEventListener('visibilitychange', onFocusOrVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisibility);
      document.removeEventListener('visibilitychange', onFocusOrVisibility);
    };
  }, [checkDueReminders, remindersEnabled]);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotificationPermission(res);
    } catch {
      // Ignore permission prompt errors
    }
  }, []);

  const testReminder = useCallback(
    (type: 'water' | 'workout') => {
      dispatchNotification(type);
    },
    [dispatchNotification]
  );

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  return {
    activeAlert,
    notificationPermission,
    requestNotificationPermission,
    testReminder,
    dismissAlert,
  };
}
