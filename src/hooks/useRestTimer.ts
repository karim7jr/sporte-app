import { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../domain/types';

const TIMER_STORAGE_KEY = 'strength_fitness_rest_timer_v1';
const LEGACY_TIMER_STORAGE_KEY = 'qowafit_rest_timer_v1';

interface PersistedTimerState {
  durationSec: number;
  endTimeMs: number | null;
  pausedRemainingSec: number | null;
}

function loadTimer(): PersistedTimerState {
  try {
    const raw =
      localStorage.getItem(TIMER_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_TIMER_STORAGE_KEY);
    if (!raw) return { durationSec: 90, endTimeMs: null, pausedRemainingSec: null };
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    const durationSec =
      typeof parsed.durationSec === 'number' && Number.isFinite(parsed.durationSec)
        ? Math.min(600, Math.max(15, Math.round(parsed.durationSec)))
        : 90;
    const rawEndTimeMs =
      typeof parsed.endTimeMs === 'number' && Number.isFinite(parsed.endTimeMs)
        ? parsed.endTimeMs
        : null;
    const endTimeMs =
      rawEndTimeMs !== null && rawEndTimeMs > Date.now() ? rawEndTimeMs : null;
    const pausedRemainingSec =
      typeof parsed.pausedRemainingSec === 'number' &&
      Number.isFinite(parsed.pausedRemainingSec) &&
      parsed.pausedRemainingSec > 0
        ? Math.min(600, Math.round(parsed.pausedRemainingSec))
        : null;
    return { durationSec, endTimeMs, pausedRemainingSec };
  } catch {
    return { durationSec: 90, endTimeMs: null, pausedRemainingSec: null };
  }
}

function saveTimer(state: PersistedTimerState) {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

let sharedRestAudioCtx: AudioContext | null = null;

function getSharedRestAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedRestAudioCtx && sharedRestAudioCtx.state !== 'closed') {
    return sharedRestAudioCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  sharedRestAudioCtx = new AudioCtx();
  return sharedRestAudioCtx;
}

function playBeep() {
  try {
    const ctx = getSharedRestAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    [0, 0.22].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime + offset);
      gain.gain.setValueAtTime(0.14, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.19);
    });
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function useRestTimer(lang: Language) {
  const initial = useRef(loadTimer());
  const [durationSec, setDurationSec] = useState<number>(initial.current.durationSec);
  const [endTimeMs, setEndTimeMs] = useState<number | null>(initial.current.endTimeMs);
  const [pausedRemainingSec, setPausedRemainingSec] = useState<number | null>(
    initial.current.pausedRemainingSec
  );
  const [remainingSec, setRemainingSec] = useState<number>(() => {
    if (initial.current.endTimeMs) {
      return Math.max(0, Math.ceil((initial.current.endTimeMs - Date.now()) / 1000));
    }
    return initial.current.pausedRemainingSec ?? initial.current.durationSec;
  });
  const [justFinished, setJustFinished] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(() => {
    try {
      return typeof Notification !== 'undefined' ? Notification.permission : 'denied';
    } catch {
      return 'denied';
    }
  });

  const isRunning = endTimeMs !== null;

  const notifyFinish = useCallback(() => {
    playBeep();
    const title = lang === 'ar' ? 'انتهى وقت الراحة' : 'Rest Timer Complete';
    const body = lang === 'ar' ? 'حان وقت المجموعة التالية' : 'Time for your next working set.';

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
        // Ignore bridge errors
      }
    }

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([180, 90, 180]);
      } catch {
        // Ignore
      }
    }
    let canNotify = false;
    try {
      canNotify =
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        document.visibilityState === 'hidden';
    } catch {
      canNotify = false;
    }
    if (canNotify) {
      try {
        new Notification(title, { body });
      } catch {
        // Ignore notification errors in restricted iframes
      }
    }
  }, [lang]);

  const syncRemaining = useCallback(() => {
    if (endTimeMs === null) return;
    const left = Math.ceil((endTimeMs - Date.now()) / 1000);
    if (left <= 0) {
      setRemainingSec(0);
      setEndTimeMs(null);
      setPausedRemainingSec(null);
      setJustFinished(true);
      saveTimer({ durationSec, endTimeMs: null, pausedRemainingSec: null });
      notifyFinish();
    } else {
      setRemainingSec(left);
    }
  }, [durationSec, endTimeMs, notifyFinish]);

  useEffect(() => {
    if (endTimeMs === null) return;
    syncRemaining();
    const id = window.setInterval(syncRemaining, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [endTimeMs, syncRemaining]);

  const start = useCallback(
    (seconds?: number) => {
      const targetDur = seconds ?? (pausedRemainingSec ?? durationSec);
      const nextDur = seconds ?? durationSec;
      const targetEnd = Date.now() + targetDur * 1000;
      setDurationSec(nextDur);
      setEndTimeMs(targetEnd);
      setPausedRemainingSec(null);
      setRemainingSec(targetDur);
      setJustFinished(false);
      saveTimer({ durationSec: nextDur, endTimeMs: targetEnd, pausedRemainingSec: null });
    },
    [durationSec, pausedRemainingSec]
  );

  const pause = useCallback(() => {
    if (endTimeMs === null) return;
    const left = Math.max(1, Math.ceil((endTimeMs - Date.now()) / 1000));
    setEndTimeMs(null);
    setPausedRemainingSec(left);
    setRemainingSec(left);
    saveTimer({ durationSec, endTimeMs: null, pausedRemainingSec: left });
  }, [durationSec, endTimeMs]);

  const reset = useCallback(
    (seconds?: number) => {
      const next = seconds ?? durationSec;
      setDurationSec(next);
      setEndTimeMs(null);
      setPausedRemainingSec(null);
      setRemainingSec(next);
      setJustFinished(false);
      saveTimer({ durationSec: next, endTimeMs: null, pausedRemainingSec: null });
    },
    [durationSec]
  );

  const adjust = useCallback(
    (deltaSec: number) => {
      if (endTimeMs !== null) {
        const now = Date.now();
        const nextEnd = Math.min(
          now + 600_000,
          Math.max(now + 1000, endTimeMs + deltaSec * 1000)
        );
        const left = Math.ceil((nextEnd - now) / 1000);
        const nextDur = Math.min(600, Math.max(durationSec, left));
        setDurationSec(nextDur);
        setEndTimeMs(nextEnd);
        setRemainingSec(left);
        saveTimer({ durationSec: nextDur, endTimeMs: nextEnd, pausedRemainingSec: null });
      } else if (pausedRemainingSec !== null) {
        const nextPaused = Math.max(5, Math.min(600, pausedRemainingSec + deltaSec));
        const nextDur = Math.max(durationSec, nextPaused);
        setDurationSec(nextDur);
        setPausedRemainingSec(nextPaused);
        setRemainingSec(nextPaused);
        setJustFinished(false);
        saveTimer({ durationSec: nextDur, endTimeMs: null, pausedRemainingSec: nextPaused });
      } else {
        const next = Math.max(15, Math.min(600, remainingSec + deltaSec));
        setDurationSec(next);
        setPausedRemainingSec(null);
        setRemainingSec(next);
        setJustFinished(false);
        saveTimer({ durationSec: next, endTimeMs: null, pausedRemainingSec: null });
      }
    },
    [durationSec, endTimeMs, pausedRemainingSec, remainingSec]
  );

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      // Ignore
    }
  }, []);

  return {
    durationSec,
    remainingSec,
    isRunning,
    isPaused: !isRunning && pausedRemainingSec !== null,
    justFinished,
    notificationPermission,
    start,
    pause,
    reset,
    adjust,
    requestNotificationPermission,
  };
}
