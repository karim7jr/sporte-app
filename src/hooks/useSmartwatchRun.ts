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
  connecting: boolean;
  connected: boolean;
  deviceName: string | null;
  batteryPct: number | null;
  liveHeartRateBpm: number | null;
  liveCadenceSpm: number | null;
  liveWatchSpeedKmh: number | null;
  errorKey: 'unsupported' | 'cancelled' | 'failed' | null;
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
    requestDevice: (options: {
      filters?: Array<{ services?: Array<string | number> }>;
      acceptAllDevices?: boolean;
      optionalServices?: Array<string | number>;
    }) => Promise<BleDeviceLike>;
  };
}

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

export function useSmartwatchRun(bodyWeightKg: number = 72) {
  const isIosDevice = detectIosDevice();
  const bleSupported =
    !isIosDevice &&
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithBluetooth).bluetooth);

  const [watch, setWatch] = useState<SmartwatchState>({
    supported: bleSupported,
    isIos: isIosDevice,
    connecting: false,
    connected: false,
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
  const watchIdRef = useRef<number | null>(null);
  const accumulatedSecRef = useRef(0);
  const segmentStartMsRef = useRef<number | null>(null);
  const runStatusRef = useRef<LiveRunState['status']>('idle');
  runStatusRef.current = run.status;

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

  const disconnectWatch = useCallback(() => {
    const dev = bleDeviceRef.current;
    if (dev?.gatt?.connected) {
      dev.gatt.disconnect();
    }
    bleDeviceRef.current = null;
    hrCharRef.current = null;
    rscCharRef.current = null;
    setWatch((prev) => ({
      ...prev,
      connecting: false,
      connected: false,
      deviceName: null,
      batteryPct: null,
      liveHeartRateBpm: null,
      liveCadenceSpm: null,
      liveWatchSpeedKmh: null,
      errorKey: null,
    }));
  }, []);

  useEffect(() => {
    return () => {
      stopGpsWatch();
      const dev = bleDeviceRef.current;
      if (dev?.gatt?.connected) {
        dev.gatt.disconnect();
      }
    };
  }, [stopGpsWatch]);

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

  const connectSmartwatch = useCallback(async () => {
    const nav = navigator as NavigatorWithBluetooth;
    if (isIosDevice || !nav.bluetooth) {
      setWatch((prev) => ({ ...prev, errorKey: 'unsupported' }));
      return false;
    }

    setWatch((prev) => ({ ...prev, connecting: true, errorKey: null }));
    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [
          { services: ['heart_rate'] },
          { services: ['running_speed_and_cadence'] },
        ],
        optionalServices: [
          'heart_rate',
          'running_speed_and_cadence',
          'battery_service',
        ],
      });

      const onDisconnected = () => {
        setWatch((prev) => ({
          ...prev,
          connecting: false,
          connected: false,
          liveHeartRateBpm: null,
          liveCadenceSpm: null,
          liveWatchSpeedKmh: null,
        }));
      };
      device.addEventListener('gattserverdisconnected', onDisconnected);
      bleDeviceRef.current = device;

      if (!device.gatt) {
        throw new Error('GATT unavailable');
      }
      const server = await device.gatt.connect();

      // Heart Rate Service (0x180D)
      try {
        const hrService = await server.getPrimaryService('heart_rate');
        const hrChar = await hrService.getCharacteristic('heart_rate_measurement');
        await hrChar.startNotifications();
        hrChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
          const target = ev.target as BleCharacteristicLike;
          if (!target.value) return;
          const bpm = parseHeartRateMeasurement(target.value);
          if (bpm === null) return;
          setWatch((prev) => ({ ...prev, liveHeartRateBpm: bpm }));
          if (runStatusRef.current === 'running') {
            setRun((prev) => ({
              ...prev,
              hrSamples: [...prev.hrSamples.slice(-600), bpm],
            }));
          }
        });
        hrCharRef.current = hrChar;
      } catch {
        // Watch may expose RSC without HR
      }

      // Running Speed and Cadence Service (0x1814)
      try {
        const rscService = await server.getPrimaryService(
          'running_speed_and_cadence'
        );
        const rscChar = await rscService.getCharacteristic('rsc_measurement');
        await rscChar.startNotifications();
        rscChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
          const target = ev.target as BleCharacteristicLike;
          if (!target.value) return;
          const parsed = parseRscMeasurement(target.value);
          if (!parsed) return;
          setWatch((prev) => ({
            ...prev,
            liveCadenceSpm: parsed.cadenceSpm,
            liveWatchSpeedKmh: parsed.speedKmh,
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
        });
        rscCharRef.current = rscChar;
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

      setWatch({
        supported: true,
        isIos: false,
        connecting: false,
        connected: true,
        deviceName: device.name || 'Smartwatch',
        batteryPct,
        liveHeartRateBpm: null,
        liveCadenceSpm: null,
        liveWatchSpeedKmh: null,
        errorKey: null,
      });
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      setWatch((prev) => ({
        ...prev,
        connecting: false,
        connected: false,
        errorKey: name === 'NotFoundError' ? 'cancelled' : 'failed',
      }));
      return false;
    }
  }, [isIosDevice]);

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
