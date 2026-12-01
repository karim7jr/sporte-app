import { useCallback, useEffect, useState } from 'react';
import { ParsedHealthRecord, parseJsonHealthExport } from '../domain/healthImport';
import { getLocalEpochDay } from '../domain/nutrition';

export interface AndroidHealthBridgePayload {
  dateEpochDay?: number;
  date?: string;
  steps?: number;
  activeCalories?: number;
  sleepHours?: number;
  weightKg?: number;
}

interface NativeAndroidHealthInterface {
  requestHealthConnectSync?: () => string | void;
  openHealthConnectSettings?: () => void;
}

declare global {
  interface Window {
    AndroidHealthConnect?: NativeAndroidHealthInterface;
    QowaFitHealthBridge?: {
      pushHealthData: (payload: AndroidHealthBridgePayload | AndroidHealthBridgePayload[]) => void;
    };
  }
}

export function useAndroidHealthBridge(
  onReceiveRecords: (records: ParsedHealthRecord[]) => void
) {
  const [isNativeBridgeAvailable, setIsNativeBridgeAvailable] = useState(false);

  const normalizeAndEmit = useCallback(
    (raw: AndroidHealthBridgePayload | AndroidHealthBridgePayload[] | string) => {
      const serialized =
        typeof raw === 'string' ? raw : JSON.stringify(Array.isArray(raw) ? raw : [raw]);
      const parsed = parseJsonHealthExport(serialized, 'health_connect');
      if (parsed.records.length > 0) {
        onReceiveRecords(parsed.records);
        return true;
      }
      // Single-day bridge object fallback without explicit date defaults to today
      if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
        const hasAny =
          typeof raw.steps === 'number' ||
          typeof raw.activeCalories === 'number' ||
          typeof raw.sleepHours === 'number' ||
          typeof raw.weightKg === 'number';
        if (hasAny) {
          onReceiveRecords([
            {
              dateEpochDay: raw.dateEpochDay ?? getLocalEpochDay(),
              steps: raw.steps,
              activeCalories: raw.activeCalories,
              sleepHours: raw.sleepHours,
              weightKg: raw.weightKg,
              source: 'health_connect',
            },
          ]);
          return true;
        }
      }
      return false;
    },
    [onReceiveRecords]
  );

  useEffect(() => {
    setIsNativeBridgeAvailable(Boolean(window.AndroidHealthConnect));

    window.QowaFitHealthBridge = {
      pushHealthData: (payload) => {
        normalizeAndEmit(payload);
      },
    };

    const handleMessage = (event: MessageEvent) => {
      if (
        event.data &&
        typeof event.data === 'object' &&
        event.data.type === 'QOWAFIT_HEALTH_CONNECT_SYNC' &&
        event.data.payload
      ) {
        normalizeAndEmit(event.data.payload as AndroidHealthBridgePayload);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      delete window.QowaFitHealthBridge;
    };
  }, [normalizeAndEmit]);

  const requestNativeSync = useCallback((): boolean => {
    const bridge = window.AndroidHealthConnect;
    if (!bridge?.requestHealthConnectSync) return false;
    const immediate = bridge.requestHealthConnectSync();
    if (typeof immediate === 'string' && immediate.trim()) {
      return normalizeAndEmit(immediate);
    }
    return true;
  }, [normalizeAndEmit]);

  return {
    isNativeBridgeAvailable,
    requestNativeSync,
  };
}
