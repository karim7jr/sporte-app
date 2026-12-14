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
    | 'timeout'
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

interface BleCharacteristicPropertiesLike {
  broadcast?: boolean;
  read?: boolean;
  writeWithoutResponse?: boolean;
  write?: boolean;
  notify?: boolean;
  indicate?: boolean;
}

interface BleCharacteristicLike extends EventTarget {
  value?: DataView | null;
  properties?: BleCharacteristicPropertiesLike;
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

const SMART_WATCH_FILTERS: Array<{ services: string[] }> = [
  { services: ['heart_rate'] },
  { services: ['fitness_machine'] },
  { services: ['running_speed_and_cadence'] },
];

const OPTIONAL_WATCH_SERVICES: Array<string | number> = [
  'heart_rate',
  'battery_service',
  'device_information',
  'generic_access',
  'fitness_machine',
  'running_speed_and_cadence',
];

const GATT_CONNECT_TIMEOUT_MS = 12_000;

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

async function connectOnceWithTimeout(
  gatt: BleServerLike,
  timeoutMs: number
): Promise<BleServerLike> {
  let timerId: number | null = null;
  try {
    return await Promise.race([
      gatt.connect(),
      new Promise<never>((_, reject) => {
        timerId = window.setTimeout(() => {
          const timeoutErr = new Error('Bluetooth GATT connection timed out');
          timeoutErr.name = 'TimeoutError';
          try {
            if (gatt.connected) gatt.disconnect();
          } catch {
            // Ignore cleanup failure on timeout
          }
          reject(timeoutErr);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  }
}

async function connectGattWithRetry(gatt: BleServerLike): Promise<BleServerLike> {
  if (gatt.connected) return gatt;
  try {
    return await connectOnceWithTimeout(gatt, GATT_CONNECT_TIMEOUT_MS);
  } catch (firstErr) {
    const errName = firstErr instanceof Error ? firstErr.name : '';
    if (
      errName === 'SecurityError' ||
      errName === 'NotAllowedError' ||
      errName === 'TimeoutError'
    ) {
      throw firstErr;
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    return await connectOnceWithTimeout(gatt, GATT_CONNECT_TIMEOUT_MS);
  }
}

async function resolvePrimaryService(
  server: BleServerLike,
  uuids: Array<string | number>
): Promise<BleServiceLike | null> {
  for (const uuid of uuids) {
    try {
      return await server.getPrimaryService(uuid);
    } catch {
      // Try next alias / UUID format
    }
  }
  return null;
}

async function resolveCharacteristic(
  service: BleServiceLike,
  uuids: Array<string | number>
): Promise<BleCharacteristicLike | null> {
  for (const uuid of uuids) {
    try {
      return await service.getCharacteristic(uuid);
    } catch {
      // Try next alias / UUID format
    }
  }
  return null;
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
  const battCharRef = useRef<BleCharacteristicLike | null>(null);
  const hrPollTimerRef = useRef<number | null>(null);
  const disconnectedHandlerRef = useRef<(() => void) | null>(null);
  const hrChangedHandlerRef = useRef<((ev: Event) => void) | null>(null);
  const rscChangedHandlerRef = useRef<((ev: Event) => void) | null>(null);
  const battChangedHandlerRef = useRef<((ev: Event) => void) | null>(null);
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
    if (hrPollTimerRef.current !== null) {
      window.clearInterval(hrPollTimerRef.current);
      hrPollTimerRef.current = null;
    }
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
    if (battCharRef.current && battChangedHandlerRef.current) {
      battCharRef.current.removeEventListener(
        'characteristicvaluechanged',
        battChangedHandlerRef.current
      );
      void battCharRef.current.stopNotifications?.().catch(() => undefined);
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
    battCharRef.current = null;
    disconnectedHandlerRef.current = null;
    hrChangedHandlerRef.current = null;
    rscChangedHandlerRef.current = null;
    battChangedHandlerRef.current = null;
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

      // Recommended default: acceptAllDevices so watches not advertising 0x180D still appear
      const useCompatibilityScan = options?.scanAllDevices !== false;

      try {
        const device = await nav.bluetooth.requestDevice(
          useCompatibilityScan
            ? {
                acceptAllDevices: true,
                optionalServices: OPTIONAL_WATCH_SERVICES,
              }
            : {
                filters: SMART_WATCH_FILTERS,
                optionalServices: OPTIONAL_WATCH_SERVICES,
              }
        );

        const onDisconnected = () => {
          if (hrPollTimerRef.current !== null) {
            window.clearInterval(hrPollTimerRef.current);
            hrPollTimerRef.current = null;
          }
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
        let resolvedDeviceName = (device.name ?? '').trim();

        const recordBpmSample = (bpm: number) => {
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

        // 1. Heart Rate Service (UUID: 0x180D) & Measurement Characteristic (UUID: 0x2A37)
        try {
          const hrService = await resolvePrimaryService(server, ['heart_rate', 0x180d]);
          const hrChar = hrService
            ? await resolveCharacteristic(hrService, ['heart_rate_measurement', 0x2a37])
            : null;
          if (hrChar) {
            const props = hrChar.properties;
            const supportsNotify = props
              ? Boolean(props.notify || props.indicate)
              : typeof hrChar.startNotifications === 'function';
            const supportsRead = Boolean(props?.read && hrChar.readValue);

            if (supportsNotify) {
              const onHrChanged = (ev: Event) => {
                const target = ev.target as BleCharacteristicLike;
                if (!target.value) return;
                const bpm = parseHeartRateMeasurement(target.value);
                if (bpm !== null) recordBpmSample(bpm);
              };
              hrChangedHandlerRef.current = onHrChanged;
              hrChar.addEventListener('characteristicvaluechanged', onHrChanged);
              await hrChar.startNotifications();
              hrCharRef.current = hrChar;
              hrSubscribed = true;
            }

            if (supportsRead && hrChar.readValue) {
              try {
                const firstHrVal = await hrChar.readValue();
                initialBpm = parseHeartRateMeasurement(firstHrVal);
                if (!supportsNotify) {
                  hrSubscribed = true;
                  hrCharRef.current = hrChar;
                  hrPollTimerRef.current = window.setInterval(() => {
                    if (!device.gatt?.connected || !hrChar.readValue) return;
                    void hrChar
                      .readValue()
                      .then((val) => {
                        const bpm = parseHeartRateMeasurement(val);
                        if (bpm !== null) recordBpmSample(bpm);
                      })
                      .catch(() => undefined);
                  }, 2000);
                }
              } catch {
                // Skip if characteristic rejects read
              }
            }
          }
        } catch {
          // Safe isolation: failure here must not block other services or pairing
        }

        // 2. Running Speed and Cadence Service (UUID: 0x1814)
        try {
          const rscService = await resolvePrimaryService(server, [
            'running_speed_and_cadence',
            0x1814,
          ]);
          const rscChar = rscService
            ? await resolveCharacteristic(rscService, ['rsc_measurement', 0x2a53])
            : null;
          if (rscChar) {
            const props = rscChar.properties;
            const supportsNotify = props
              ? Boolean(props.notify || props.indicate)
              : typeof rscChar.startNotifications === 'function';
            if (supportsNotify) {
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
            }
          }
        } catch {
          // Optional service
        }

        // 3. Battery Service (UUID: 0x180F) & Battery Level Characteristic (UUID: 0x2A19)
        let batteryPct: number | null = null;
        try {
          const battService = await resolvePrimaryService(server, [
            'battery_service',
            0x180f,
          ]);
          const battChar = battService
            ? await resolveCharacteristic(battService, ['battery_level', 0x2a19])
            : null;
          if (battChar) {
            const props = battChar.properties;
            const canRead = props ? Boolean(props.read) : Boolean(battChar.readValue);
            const canNotify = Boolean(props?.notify || props?.indicate);
            if (canRead && battChar.readValue) {
              const val = await battChar.readValue();
              if (val && val.byteLength >= 1) {
                batteryPct = Math.min(100, Math.max(0, val.getUint8(0)));
              }
            }
            if (canNotify) {
              const onBattChanged = (ev: Event) => {
                const target = ev.target as BleCharacteristicLike;
                if (!target.value || target.value.byteLength < 1) return;
                const nextPct = Math.min(100, Math.max(0, target.value.getUint8(0)));
                setWatch((prev) => ({ ...prev, batteryPct: nextPct }));
              };
              battChangedHandlerRef.current = onBattChanged;
              battChar.addEventListener('characteristicvaluechanged', onBattChanged);
              await battChar.startNotifications();
              battCharRef.current = battChar;
            }
          }
        } catch {
          // Optional battery service
        }

        // 4. Device Information Service (UUID: 0x180A) fallback name if device.name is blank
        if (!resolvedDeviceName) {
          try {
            const infoService = await resolvePrimaryService(server, [
              'device_information',
              0x180a,
            ]);
            const modelChar = infoService
              ? await resolveCharacteristic(infoService, ['model_number_string', 0x2a24])
              : null;
            if (
              modelChar &&
              (!modelChar.properties || modelChar.properties.read) &&
              modelChar.readValue
            ) {
              const val = await modelChar.readValue();
              const decoded = new TextDecoder().decode(val.buffer).replace(/\0/g, '').trim();
              if (decoded) resolvedDeviceName = decoded;
            }
          } catch {
            // Optional device info
          }
        }

        setWatch((prev) => ({
          ...prev,
          supported: true,
          isIos: false,
          isEmbeddedIframe,
          connecting: false,
          connected: Boolean(server.connected),
          hasLiveTelemetry: hrSubscribed || rscSubscribed,
          deviceName: resolvedDeviceName || 'Smartwatch',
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
        } else if (name === 'TimeoutError') {
          errorKey = 'timeout';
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
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return;
        }
        const rawAccuracy = pos.coords.accuracy;
        const accuracy =
          typeof rawAccuracy === 'number' &&
          Number.isFinite(rawAccuracy) &&
          rawAccuracy >= 0
            ? rawAccuracy
            : 999;
        const point: RunTrackPoint = {
          lat,
          lng,
          timestamp:
            typeof pos.timestamp === 'number' && Number.isFinite(pos.timestamp) && pos.timestamp > 0
              ? pos.timestamp
              : Date.now(),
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
          const hasValidSensorSpeed =
            typeof pos.coords.speed === 'number' &&
            Number.isFinite(pos.coords.speed) &&
            pos.coords.speed >= 0;
          let speedKmh = hasValidSensorSpeed
            ? Number((pos.coords.speed! * 3.6).toFixed(1))
            : prev.currentSpeedKmh;

          if (last) {
            const dist = haversineDistanceMeters(last, point);
            const dtSec = Math.max(1, (point.timestamp - last.timestamp) / 1000);
            // Filter tiny static drift (< 3m), non-finite values, and implausible GPS teleports (> 15 m/s)
            if (
              Number.isFinite(dist) &&
              Number.isFinite(dtSec) &&
              dist >= 3 &&
              dist / dtSec <= 15
            ) {
              addedMeters = dist;
              if (!hasValidSensorSpeed) {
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
