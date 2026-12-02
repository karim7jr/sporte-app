import { RunSource, RunTrackPoint, SavedRunSession } from './types';

export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatRunDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPaceMinPerKm(
  durationSec: number,
  distanceKm: number
): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0.05 || durationSec <= 0) {
    return '--:--';
  }
  const secPerKm = durationSec / distanceKm;
  if (!Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) {
    return '--:--';
  }
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  if (secs === 60) {
    return `${mins + 1}:00`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function estimateRunCalories(
  distanceKm: number,
  durationSec: number,
  bodyWeightKg: number = 72
): number {
  const safeWeight = Math.min(200, Math.max(40, bodyWeightKg || 72));
  if (distanceKm > 0.05) {
    return Math.round(safeWeight * distanceKm * 1.036);
  }
  // Fallback MET ~8.5 for stationary / treadmill running if distance not entered
  const hours = Math.max(0, durationSec) / 3600;
  return Math.round(8.5 * safeWeight * hours);
}

export interface ParsedWatchRun {
  startedAt: number;
  finishedAt: number;
  durationSec: number;
  distanceKm: number;
  avgHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  caloriesBurned: number;
  routePoints: RunTrackPoint[];
  source: RunSource;
}

/**
 * Parses standard GPX or Garmin/Apple/Amazfit TCX watch activity exports.
 */
export function parseRunTrackFile(
  fileName: string,
  xmlContent: string,
  bodyWeightKg: number = 72
): ParsedWatchRun | null {
  if (typeof DOMParser === 'undefined' || !xmlContent.trim()) return null;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlContent, 'application/xml');
    if (doc.querySelector('parsererror')) return null;

    const lower = fileName.toLowerCase();
    const isTcx =
      lower.endsWith('.tcx') || doc.getElementsByTagName('Trackpoint').length > 0;

    const routePoints: RunTrackPoint[] = [];
    const hrValues: number[] = [];
    let totalDistanceMeters = 0;
    let firstTimestamp = 0;
    let lastTimestamp = 0;
    let tcxDurationSec = 0;
    let tcxDistanceMeters = 0;
    let tcxCalories = 0;

    if (isTcx) {
      const laps = Array.from(doc.getElementsByTagName('Lap'));
      for (const lap of laps) {
        const totalTimeEl = lap.getElementsByTagName('TotalTimeSeconds')[0];
        const distEl = lap.getElementsByTagName('DistanceMeters')[0];
        const calEl = lap.getElementsByTagName('Calories')[0];
        if (totalTimeEl?.textContent) {
          const val = parseFloat(totalTimeEl.textContent);
          if (Number.isFinite(val)) tcxDurationSec += val;
        }
        if (distEl?.textContent) {
          const val = parseFloat(distEl.textContent);
          if (Number.isFinite(val)) tcxDistanceMeters += val;
        }
        if (calEl?.textContent) {
          const val = parseFloat(calEl.textContent);
          if (Number.isFinite(val)) tcxCalories += val;
        }
      }

      const trackpoints = Array.from(doc.getElementsByTagName('Trackpoint'));
      for (const tp of trackpoints) {
        const timeText = tp.getElementsByTagName('Time')[0]?.textContent;
        const ts = timeText ? Date.parse(timeText) : NaN;
        if (Number.isFinite(ts)) {
          if (firstTimestamp === 0) firstTimestamp = ts;
          lastTimestamp = ts;
        }

        const latText = tp.getElementsByTagName('LatitudeDegrees')[0]?.textContent;
        const lngText = tp.getElementsByTagName('LongitudeDegrees')[0]?.textContent;
        const lat = latText ? parseFloat(latText) : NaN;
        const lng = lngText ? parseFloat(lngText) : NaN;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const pt: RunTrackPoint = {
            lat,
            lng,
            timestamp: Number.isFinite(ts) ? ts : Date.now(),
          };
          if (routePoints.length > 0) {
            totalDistanceMeters += haversineDistanceMeters(
              routePoints[routePoints.length - 1],
              pt
            );
          }
          routePoints.push(pt);
        }

        const hrNode = tp.getElementsByTagName('HeartRateBpm')[0];
        const hrText = hrNode?.getElementsByTagName('Value')[0]?.textContent;
        const hr = hrText ? parseFloat(hrText) : NaN;
        if (Number.isFinite(hr) && hr >= 35 && hr <= 230) {
          hrValues.push(hr);
        }
      }
    } else {
      const trkpts = Array.from(doc.getElementsByTagName('trkpt'));
      for (const ptNode of trkpts) {
        const lat = parseFloat(ptNode.getAttribute('lat') ?? '');
        const lng = parseFloat(ptNode.getAttribute('lon') ?? '');
        const timeText = ptNode.getElementsByTagName('time')[0]?.textContent;
        const ts = timeText ? Date.parse(timeText) : NaN;

        if (Number.isFinite(ts)) {
          if (firstTimestamp === 0) firstTimestamp = ts;
          lastTimestamp = ts;
        }

        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const pt: RunTrackPoint = {
            lat,
            lng,
            timestamp: Number.isFinite(ts) ? ts : Date.now(),
          };
          if (routePoints.length > 0) {
            totalDistanceMeters += haversineDistanceMeters(
              routePoints[routePoints.length - 1],
              pt
            );
          }
          routePoints.push(pt);
        }

        // Look for Garmin / Strava gpxtpx:hr or hr tags
        const hrNodes = [
          ...Array.from(ptNode.getElementsByTagName('gpxtpx:hr')),
          ...Array.from(ptNode.getElementsByTagName('hr')),
          ...Array.from(ptNode.getElementsByTagName('ns3:hr')),
        ];
        for (const hrNode of hrNodes) {
          const val = parseFloat(hrNode.textContent ?? '');
          if (Number.isFinite(val) && val >= 35 && val <= 230) {
            hrValues.push(val);
            break;
          }
        }
      }
    }

    const finalDistMeters =
      tcxDistanceMeters > 10 ? tcxDistanceMeters : totalDistanceMeters;
    const distanceKm = Number((finalDistMeters / 1000).toFixed(2));
    const derivedDuration =
      firstTimestamp > 0 && lastTimestamp > firstTimestamp
        ? Math.round((lastTimestamp - firstTimestamp) / 1000)
        : 0;
    const durationSec =
      tcxDurationSec > 10 ? Math.round(tcxDurationSec) : derivedDuration;

    if (distanceKm <= 0 && durationSec <= 0 && routePoints.length === 0) {
      return null;
    }

    const startedAt = firstTimestamp || Date.now() - durationSec * 1000;
    const finishedAt =
      lastTimestamp && lastTimestamp > startedAt
        ? lastTimestamp
        : startedAt + durationSec * 1000;

    const avgHeartRateBpm =
      hrValues.length > 0
        ? Math.round(hrValues.reduce((s, v) => s + v, 0) / hrValues.length)
        : undefined;
    const maxHeartRateBpm =
      hrValues.length > 0
        ? Math.round(
            hrValues.reduce((max, val) => (val > max ? val : max), hrValues[0])
          )
        : undefined;

    const caloriesBurned =
      tcxCalories > 0
        ? Math.round(tcxCalories)
        : estimateRunCalories(distanceKm, durationSec, bodyWeightKg);

    return {
      startedAt,
      finishedAt,
      durationSec,
      distanceKm,
      avgHeartRateBpm,
      maxHeartRateBpm,
      caloriesBurned,
      routePoints,
      source: 'gpx_import',
    };
  } catch {
    return null;
  }
}

export function buildSavedRunSession(
  input: Omit<SavedRunSession, 'id' | 'avgPaceSecPerKm'>
): SavedRunSession {
  const avgPaceSecPerKm =
    input.distanceKm >= 0.05 && input.durationSec > 0
      ? Math.round(input.durationSec / input.distanceKm)
      : null;

  return {
    ...input,
    id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    avgPaceSecPerKm,
  };
}
