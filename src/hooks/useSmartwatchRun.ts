import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildSavedRunSession,
  estimateRunCalories,
  haversineDistanceMeters,
} from '../domain/runTracking';
import { RunTrackPoint, SavedRunSession } from '../domain/types';

export interface SmartwatchState {
  supported: boolean;
  isIos: boolean;
  isEmbeddedIframe: boolean;
  bluetoothAvailable: boolean;
  connecting: boolean;
  connected: boolean;
  hasLiveTelemetry: boolean;
  deviceName: string | null;
  batteryPct: number | null;
  liveHeartRateBpm: number | null;
  liveCadenceSpm: number | null;
  liveWatchSpeedKmh: number | null;
  errorKey:
    | 'unsupported'
    | 'cancelled'
    | 'iframe_blocked'
    | 'permission_denied'
    | 'security_blocked'
    | 'adapter_unavailable'
    | 'failed'
    | null;
}

export interface LiveRunState {
  status: 'idle' | 'running' | 'paused';
  startedAt: number | null;
  elapsedSec: number;
  distanceKm: number;
  currentSpeedKmh: number;
  gpsStatus: 'idle' | 'locating' | 'locked' | 'denied' | 'unavailable';
  gpsAccuracyMeters: number | null;
  routePoints: RunTrackPoint[];
  hrSamples: number[];
  cadenceSamples: number[];
}

interface BleCharacteristicLike extends EventTarget {
  value?: DataView | null;
  startNotifications: () => Promise<BleCharacteristicLike>;
  stopNotifications?: () => Promise<BleCharacteristicLike>;
  readValue?: () => Promise<DataView>;
}

interface BleServiceLike {
  getCharacteristic: (uuid: string | number) => Promise<BleCharacteristicLike>;
}

interface BleServerLike {
  connected: boolean;
  connect: () => Promise<BleServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: string | number) => Promise<BleServiceLike>;
}

interface BleDeviceLike extends EventTarget {
  name?: string;
  gatt?: BleServerLike;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    getAvailability?: () => Promise<boolean>;
    requestDevice: (options: {
      filters?: Array<{ services?: Array<string | number>; namePrefix?: string }>;
      acceptAllDevices?: boolean;
      optionalServices?: Array<string | number>;
    }) => Promise<BleDeviceLike>;
  };
}

interface DocumentWithPolicy extends Document {
  permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  featurePolicy?: { allowsFeature?: (feature: string) => boolean };
}

const STANDARD_WATCH_FILTERS: Array<{ services: string[] }> = [
  { services: ['heart_rate'] },
  { services: ['running_speed_and_cadence'] },
];

const OPTIONAL_WATCH_SERVICES: Array<string | number> = [
  'heart_rate',
  'running_speed_and_cadence',
  'battery_service',
  'fitness_machine',
  'cycling_speed_and_cadence',
  'device_information',
  'generic_access',
];

function parseHeartRateMeasurement(dataView: DataView): number | null {
  if (dataView.byteLength < 2) return null;
  const flags = dataView.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  const bpm = is16Bit
    ? dataView.byteLength >= 3
      ? dataView.getUint16(1, true)
      : null
    : dataView.getUint8(1);
  if (bpm === null || bpm < 30 || bpm > 240) return null;
  return bpm;
}

function parseRscMeasurement(dataView: DataView): {
  speedKmh: number;
  cadenceSpm: number;
} | null {
  if (dataView.byteLength < 4) return null;
  const rawSpeed = dataView.getUint16(1, true); // 1/256 m/s
  const speedMs = rawSpeed / 256;
  const cadenceSpm = dataView.getUint8(3);
  return {
    speedKmh: Number((speedMs * 3.6).toFixed(1)),
    cadenceSpm,
  };
}

function detectIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const hasClassicIosUa =
    /iPad|iPhone|iPod/i.test(ua) &&
    !(typeof window !== 'undefined' && (window as Window & { MSStream?: unknown }).MSStream);
  const isIpadOsDesktopUa =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return hasClassicIosUa || isIpadOsDesktopUa;
}

function detectEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function isBluetoothAllowedByPolicy(): boolean {
  if (typeof document === 'undefined') return true;
  const doc = document as DocumentWithPolicy;
  try {
    if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
      return doc.permissionsPolicy.allowsFeature('bluetooth');
    }
    if (typeof doc.featurePolicy?.allowsFeature === 'function') {
      return doc.featurePolicy.allowsFeature('bluetooth');
    }
  } catch {
    // Ignore unsupported policy API checks
  }
  return true;
}

async function connectGattWithRetry(gatt: BleServerLike): Promise<BleServerLike> {
  if (gatt.connected) return gatt;
  try {
    return await gatt.connect();
  } catch (firstErr) {
    const errName = firstErr instanceof Error ? firstErr.name : '';
    if (errName === 'SecurityError' || errName === 'NotAllowedError') {
      throw firstErr;
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    return await gatt.connect();
  }
}

export function useSmartwatchRun(bodyWeightKg: number = 72) {
  const isIosDevice = detectIosDevice();
  const isEmbeddedIframe = detectEmbeddedIframe();
  const bleSupported =
    !isIosDevice &&
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithBluetooth).bluetooth);

  const [watch, setWatch] = useState<SmartwatchState>({
    supported: bleSupported,
    isIos: isIosDevice,
    isEmbeddedIframe,
    bluetoothAvailable: bleSupported,
    connecting: false,
    connected: false,
    hasLiveTelemetry: false,
    deviceName: null,
    batteryPct: null,
    liveHeartRateBpm: null,
    liveCadenceSpm: null,
    liveWatchSpeedKmh: null,
    errorKey: null,
  });

  const [run, setRun] = useState<LiveRunState>({
    status: 'idle',
    startedAt: null,
    elapsedSec: 0,
    distanceKm: 0,
    currentSpeedKmh: 0,
    gpsStatus: 'idle',
    gpsAccuracyMeters: null,
    routePoints: [],
    hrSamples: [],
    cadenceSamples: [],
  });

  const bleDeviceRef = useRef<BleDeviceLike | null>(null);
  const hrCharRef = useRef<BleCharacteristicLike | null>(null);
  const rscCharRef = useRef<BleCharacteristicLike | null>(null);
  const disconnectedHandlerRef = useRef<(() => void) | null>(null);
  const hrChangedHandlerRef = useRef<((ev: Event) => void) | null>(null);
  const rscChangedHandlerRef = useRef<((ev: Event) => void) | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const accumulatedSecRef = useRef(0);
  const segmentStartMsRef = useRef<number | null>(null);
  const runStatusRef = useRef<LiveRunState['status']>('idle');
  runStatusRef.current = run.status;

  useEffect(() => {
    if (!bleSupported) return;
    const nav = navigator as NavigatorWithBluetooth;
    let active = true;
    if (typeof nav.bluetooth?.getAvailability === 'function') {
      void nav.bluetooth
        .getAvailability()
        .then((available) => {
          if (!active) return;
          setWatch((prev) => ({
            ...prev,
            bluetoothAvailable: available,
          }));
        })
        .catch(() => {
          // Keep default true if browser blocks getAvailability
        });
    }
    return () => {
      active = false;
    };
  }, [bleSupported]);

  const stopGpsWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const cleanupBleSession = useCallback(() => {
    if (hrCharRef.current && hrChangedHandlerRef.current) {
      hrCharRef.current.removeEventListener(
        'characteristicvaluechanged',
        hrChangedHandlerRef.current
      );
      void hrCharRef.current.stopNotifications?.().catch(() => undefined);
    }
    if (rscCharRef.current && rscChangedHandlerRef.current) {
      rscCharRef.current.removeEventListener(
        'characteristicvaluechanged',
        rscChangedHandlerRef.current
      );
      void rscCharRef.current.stopNotifications?.().catch(() => undefined);
    }
    if (bleDeviceRef.current && disconnectedHandlerRef.current) {
      bleDeviceRef.current.removeEventListener(
        'gattserverdisconnected',
        disconnectedHandlerRef.current
      );
    }
    const dev = bleDeviceRef.current;
    if (dev?.gatt?.connected) {
      try {
        dev.gatt.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    bleDeviceRef.current = null;
    hrCharRef.current = null;
    rscCharRef.current = null;
    disconnectedHandlerRef.current = null;
    hrChangedHandlerRef.current = null;
    rscChangedHandlerRef.current = null;
  }, []);

  const disconnectWatch = useCallback(() => {
    cleanupBleSession();
    setWatch((prev) => ({
      ...prev,
      connecting: false,
      connected: false,
      hasLiveTelemetry: false,
      deviceName: null,
      batteryPct: null,
      liveHeartRateBpm: null,
      liveCadenceSpm: null,
      liveWatchSpeedKmh: null,
      errorKey: null,
    }));
  }, [cleanupBleSession]);

  useEffect(() => {
    return () => {
      stopGpsWatch();
      cleanupBleSession();
    };
  }, [stopGpsWatch, cleanupBleSession]);

  // Timestamp-accurate 1s ticker while run is active
  useEffect(() => {
    if (run.status !== 'running') return;
    const id = window.setInterval(() => {
      if (segmentStartMsRef.current === null) return;
      const segSec = Math.floor((Date.now() - segmentStartMsRef.current) / 1000);
      setRun((prev) => ({
        ...prev,
        elapsedSec: accumulatedSecRef.current + Math.max(0, segSec),
      }));
    }, 500);
    return () => window.clearInterval(id);
  }, [run.status]);

  const connectSmartwatch = useCallback(
    async (options?: { scanAllDevices?: boolean }) => {
      const nav = navigator as NavigatorWithBluetooth;
      if (isIosDevice || !nav.bluetooth) {
        setWatch((prev) => ({ ...prev, errorKey: 'unsupported' }));
        return false;
      }

      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setWatch((prev) => ({ ...prev, errorKey: 'security_blocked' }));
        return false;
      }

      if (!isBluetoothAllowedByPolicy()) {
        setWatch((prev) => ({
          ...prev,
          errorKey: isEmbeddedIframe ? 'iframe_blocked' : 'security_blocked',
        }));
        return false;
      }

      cleanupBleSession();
      setWatch((prev) => ({
        ...prev,
        connecting: true,
        hasLiveTelemetry: false,
        errorKey: null,
      }));

      try {
        const device = await nav.bluetooth.requestDevice(
          options?.scanAllDevices
            ? {
                acceptAllDevices: true,
                optionalServices: OPTIONAL_WATCH_SERVICES,
              }
            : {
                filters: STANDARD_WATCH_FILTERS,
                optionalServices: OPTIONAL_WATCH_SERVICES,
              }
        );

        const onDisconnected = () => {
          setWatch((prev) => ({
            ...prev,
            connecting: false,
            connected: false,
            hasLiveTelemetry: false,
            liveHeartRateBpm: null,
            liveCadenceSpm: null,
            liveWatchSpeedKmh: null,
          }));
        };
        disconnectedHandlerRef.current = onDisconnected;
        device.addEventListener('gattserverdisconnected', onDisconnected);
        bleDeviceRef.current = device;

        if (!device.gatt) {
          throw new Error('GATT unavailable');
        }
        const server = await connectGattWithRetry(device.gatt);

        let hrSubscribed = false;
        let rscSubscribed = false;
        let initialBpm: number | null = null;

        // Heart Rate Service (0x180D)
        try {
          const hrService = await server.getPrimaryService('heart_rate');
          const hrChar = await hrService.getCharacteristic(
            'heart_rate_measurement'
          );
          const onHrChanged = (ev: Event) => {
            const target = ev.target as BleCharacteristicLike;
            if (!target.value) return;
            const bpm = parseHeartRateMeasurement(target.value);
            if (bpm === null) return;
            setWatch((prev) => ({
              ...prev,
              liveHeartRateBpm: bpm,
              hasLiveTelemetry: true,
            }));
            if (runStatusRef.current === 'running') {
              setRun((prev) => ({
                ...prev,
                hrSamples: [...prev.hrSamples.slice(-600), bpm],
              }));
            }
          };
          hrChangedHandlerRef.current = onHrChanged;
          hrChar.addEventListener('characteristicvaluechanged', onHrChanged);
          await hrChar.startNotifications();
          hrCharRef.current = hrChar;
          hrSubscribed = true;
          if (typeof hrChar.readValue === 'function') {
            try {
              const firstHrVal = await hrChar.readValue();
              initialBpm = parseHeartRateMeasurement(firstHrVal);
            } catch {
              // Notify-only heart rate characteristic is normal
            }
          }
        } catch {
          // Watch may expose RSC without HR or require HR Broadcast mode
        }

        // Running Speed and Cadence Service (0x1814)
        try {
          const rscService = await server.getPrimaryService(
            'running_speed_and_cadence'
          );
          const rscChar = await rscService.getCharacteristic('rsc_measurement');
          const onRscChanged = (ev: Event) => {
            const target = ev.target as BleCharacteristicLike;
            if (!target.value) return;
            const parsed = parseRscMeasurement(target.value);
            if (!parsed) return;
            setWatch((prev) => ({
              ...prev,
              liveCadenceSpm: parsed.cadenceSpm,
              liveWatchSpeedKmh: parsed.speedKmh,
              hasLiveTelemetry: true,
            }));
            if (runStatusRef.current === 'running') {
              setRun((prev) => ({
                ...prev,
                cadenceSamples: [
                  ...prev.cadenceSamples.slice(-600),
                  parsed.cadenceSpm,
                ],
              }));
            }
          };
          rscChangedHandlerRef.current = onRscChanged;
          rscChar.addEventListener('characteristicvaluechanged', onRscChanged);
          await rscChar.startNotifications();
          rscCharRef.current = rscChar;
          rscSubscribed = true;
        } catch {
          // Optional service
        }

        // Battery Service (0x180F)
        let batteryPct: number | null = null;
        try {
          const battService = await server.getPrimaryService('battery_service');
          const battChar = await battService.getCharacteristic('battery_level');
          const val = battChar.readValue ? await battChar.readValue() : null;
          if (val && val.byteLength >= 1) {
            batteryPct = Math.min(100, Math.max(0, val.getUint8(0)));
          }
        } catch {
          // Battery service optional
        }

        setWatch((prev) => ({
          ...prev,
          supported: true,
          isIos: false,
          isEmbeddedIframe,
          connecting: false,
          connected: Boolean(server.connected),
          hasLiveTelemetry: hrSubscribed || rscSubscribed,
          deviceName: device.name || 'Smartwatch',
          batteryPct,
          liveHeartRateBpm: initialBpm,
          liveCadenceSpm: null,
          liveWatchSpeedKmh: null,
          errorKey: null,
        }));
        return true;
      } catch (err) {
        cleanupBleSession();
        const name = err instanceof Error ? err.name : '';
        const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
        let errorKey: SmartwatchState['errorKey'] = 'failed';
        if (name === 'NotFoundError' || name === 'AbortError') {
          errorKey = 'cancelled';
        } else if (
          name === 'SecurityError' ||
          msg.includes('permissions policy') ||
          msg.includes('disallowed by')
        ) {
          errorKey = isEmbeddedIframe ? 'iframe_blocked' : 'security_blocked';
        } else if (name === 'NotAllowedError') {
          errorKey = 'permission_denied';
        } else if (
          name === 'NotSupportedError' ||
          msg.includes('bluetooth adapter not available')
        ) {
          errorKey = 'adapter_unavailable';
        }

        setWatch((prev) => ({
          ...prev,
          connecting: false,
          connected: false,
          hasLiveTelemetry: false,
          errorKey,
        }));
        return false;
      }
    },
    [cleanupBleSession, isEmbeddedIframe, isIosDevice]
  );

  const startGpsWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setRun((prev) => ({ ...prev, gpsStatus: 'unavailable' }));
      return;
    }

    stopGpsWatch();
    setRun((prev) => ({ ...prev, gpsStatus: 'locating' }));

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = pos.coords.accuracy;
        const point: RunTrackPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          timestamp: pos.timestamp || Date.now(),
          accuracy,
        };

        setRun((prev) => {
          if (prev.status !== 'running') {
            return {
              ...prev,
              gpsStatus: 'locked',
              gpsAccuracyMeters: Math.round(accuracy),
            };
          }

          // Ignore severe GPS jumps (> 60m inaccuracy) once we already have points
          if (prev.routePoints.length > 0 && accuracy > 60) {
            return {
              ...prev,
              gpsStatus: 'locked',
              gpsAccuracyMeters: Math.round(accuracy),
            };
          }

          const last = prev.routePoints[prev.routePoints.length - 1];
          let addedMeters = 0;
          let speedKmh =
            typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
              ? Number((pos.coords.speed * 3.6).toFixed(1))
              : prev.currentSpeedKmh;

          if (last) {
            const dist = haversineDistanceMeters(last, point);
            const dtSec = Math.max(1, (point.timestamp - last.timestamp) / 1000);
            // Filter tiny static drift (< 3m) and implausible GPS teleports (> 15 m/s)
            if (dist >= 3 && dist / dtSec <= 15) {
              addedMeters = dist;
              if (pos.coords.speed === null || pos.coords.speed === undefined) {
                speedKmh = Number(((dist / dtSec) * 3.6).toFixed(1));
              }
            } else {
              return {
                ...prev,
                gpsStatus: 'locked',
                gpsAccuracyMeters: Math.round(accuracy),
              };
            }
          }

          return {
            ...prev,
            gpsStatus: 'locked',
            gpsAccuracyMeters: Math.round(accuracy),
            distanceKm: Number(
              (prev.distanceKm + addedMeters / 1000).toFixed(3)
            ),
            currentSpeedKmh: speedKmh,
            routePoints: [...prev.routePoints, point],
          };
        });
      },
      (err) => {
        setRun((prev) => ({
          ...prev,
          gpsStatus: err.code === 1 ? 'denied' : 'unavailable',
        }));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 15000,
      }
    );
  }, [stopGpsWatch]);

  const startRun = useCallback(() => {
    accumulatedSecRef.current = 0;
    segmentStartMsRef.current = Date.now();
    setRun({
      status: 'running',
      startedAt: Date.now(),
      elapsedSec: 0,
      distanceKm: 0,
      currentSpeedKmh: 0,
      gpsStatus: 'locating',
      gpsAccuracyMeters: null,
      routePoints: [],
      hrSamples:
        watch.liveHeartRateBpm !== null ? [watch.liveHeartRateBpm] : [],
      cadenceSamples:
        watch.liveCadenceSpm !== null ? [watch.liveCadenceSpm] : [],
    });
    startGpsWatch();
  }, [startGpsWatch, watch.liveCadenceSpm, watch.liveHeartRateBpm]);

  const pauseRun = useCallback(() => {
    if (run.status !== 'running') return;
    if (segmentStartMsRef.current !== null) {
      accumulatedSecRef.current += Math.max(
        0,
        Math.floor((Date.now() - segmentStartMsRef.current) / 1000)
      );
      segmentStartMsRef.current = null;
    }
    stopGpsWatch();
    setRun((prev) => ({
      ...prev,
      status: 'paused',
      elapsedSec: accumulatedSecRef.current,
      currentSpeedKmh: 0,
    }));
  }, [run.status, stopGpsWatch]);

  const resumeRun = useCallback(() => {
    if (run.status !== 'paused') return;
    segmentStartMsRef.current = Date.now();
    setRun((prev) => ({ ...prev, status: 'running' }));
    startGpsWatch();
  }, [run.status, startGpsWatch]);

  const discardRun = useCallback(() => {
    stopGpsWatch();
    accumulatedSecRef.current = 0;
    segmentStartMsRef.current = null;
    setRun({
      status: 'idle',
      startedAt: null,
      elapsedSec: 0,
      distanceKm: 0,
      currentSpeedKmh: 0,
      gpsStatus: 'idle',
      gpsAccuracyMeters: null,
      routePoints: [],
      hrSamples: [],
      cadenceSamples: [],
    });
  }, [stopGpsWatch]);

  const finishRun = useCallback((): SavedRunSession | null => {
    const distanceKm = Number(run.distanceKm.toFixed(2));
    if (distanceKm <= 0) {
      return null;
    }

    stopGpsWatch();
    let totalSec = accumulatedSecRef.current;
    if (run.status === 'running' && segmentStartMsRef.current !== null) {
      totalSec += Math.max(
        0,
        Math.floor((Date.now() - segmentStartMsRef.current) / 1000)
      );
    }

    const avgHeartRateBpm =
      run.hrSamples.length > 0
        ? Math.round(
            run.hrSamples.reduce((s, v) => s + v, 0) / run.hrSamples.length
          )
        : undefined;
    const maxHeartRateBpm =
      run.hrSamples.length > 0 ? Math.max(...run.hrSamples) : undefined;
    const avgCadenceSpm =
      run.cadenceSamples.length > 0
        ? Math.round(
            run.cadenceSamples.reduce((s, v) => s + v, 0) /
              run.cadenceSamples.length
          )
        : undefined;

    const saved = buildSavedRunSession({
      startedAt: run.startedAt ?? Date.now() - totalSec * 1000,
      finishedAt: Date.now(),
      durationSec: Math.max(1, totalSec),
      distanceKm,
      caloriesBurned: estimateRunCalories(distanceKm, totalSec, bodyWeightKg),
      avgHeartRateBpm,
      maxHeartRateBpm,
      avgCadenceSpm,
      watchName: watch.deviceName ?? undefined,
      source: watch.connected ? 'watch_ble' : 'gps',
      routePoints: run.routePoints,
    });

    discardRun();
    return saved;
  }, [
    bodyWeightKg,
    discardRun,
    run.cadenceSamples,
    run.distanceKm,
    run.hrSamples,
    run.routePoints,
    run.startedAt,
    run.status,
    stopGpsWatch,
    watch.connected,
    watch.deviceName,
  ]);

  return {
    watch,
    run,
    connectSmartwatch,
    disconnectWatch,
    startRun,
    pauseRun,
    resumeRun,
    finishRun,
    discardRun,
  };
}
