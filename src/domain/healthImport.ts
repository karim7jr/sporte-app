import { getLocalEpochDay } from './nutrition';
import { HealthSyncSource } from './types';

export interface ParsedHealthRecord {
  dateEpochDay: number;
  steps?: number;
  activeCalories?: number;
  sleepHours?: number;
  weightKg?: number;
  source: HealthSyncSource;
}

export interface HealthImportResult {
  records: ParsedHealthRecord[];
  daysImported: number;
  sleepDaysSynced: number;
  weightDaysSynced: number;
}

function parseDateToEpochDay(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw > 10_000 && raw < 100_000) {
      return Math.floor(raw);
    }
    const ms = raw > 1e12 ? raw : raw * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : getLocalEpochDay(d);
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoDateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]);
    const day = Number(isoDateOnly[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
    }
  }

  const slashDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashDate) {
    const a = Number(slashDate[1]);
    const b = Number(slashDate[2]);
    const year = Number(slashDate[3]);
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getLocalEpochDay(parsed);
  }
  return null;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return undefined;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : undefined;
  }
  return undefined;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

function mergeRecords(
  records: ParsedHealthRecord[],
  source: HealthSyncSource
): HealthImportResult {
  const byDay = new Map<number, ParsedHealthRecord>();

  for (const rec of records) {
    if (!Number.isFinite(rec.dateEpochDay)) continue;
    const prev = byDay.get(rec.dateEpochDay) ?? {
      dateEpochDay: rec.dateEpochDay,
      source,
    };

    if (typeof rec.steps === 'number' && rec.steps >= 0 && rec.steps <= 200_000) {
      prev.steps = Math.max(prev.steps ?? 0, Math.round(rec.steps));
    }
    if (
      typeof rec.activeCalories === 'number' &&
      rec.activeCalories >= 0 &&
      rec.activeCalories <= 20_000
    ) {
      prev.activeCalories = Math.max(
        prev.activeCalories ?? 0,
        Math.round(rec.activeCalories)
      );
    }
    if (
      typeof rec.sleepHours === 'number' &&
      rec.sleepHours >= 1 &&
      rec.sleepHours <= 16
    ) {
      prev.sleepHours = Number(rec.sleepHours.toFixed(1));
    }
    if (
      typeof rec.weightKg === 'number' &&
      rec.weightKg >= 30 &&
      rec.weightKg <= 300
    ) {
      prev.weightKg = Number(rec.weightKg.toFixed(2));
    }

    if (
      prev.steps !== undefined ||
      prev.activeCalories !== undefined ||
      prev.sleepHours !== undefined ||
      prev.weightKg !== undefined
    ) {
      byDay.set(rec.dateEpochDay, prev);
    }
  }

  const merged = Array.from(byDay.values()).sort(
    (a, b) => b.dateEpochDay - a.dateEpochDay
  );

  return {
    records: merged,
    daysImported: merged.length,
    sleepDaysSynced: merged.filter((r) => typeof r.sleepHours === 'number').length,
    weightDaysSynced: merged.filter((r) => typeof r.weightKg === 'number').length,
  };
}

export function parseCsvHealthExport(
  text: string,
  source: HealthSyncSource = 'import'
): HealthImportResult {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { records: [], daysImported: 0, sleepDaysSynced: 0, weightDaysSynced: 0 };
  }

  const headers = splitCsvLine(lines[0]).map(normalizeHeader);

  const dateIdx = headers.findIndex(
    (h) =>
      h === 'date' ||
      h === 'day' ||
      h.includes('date') ||
      h.includes('start time') ||
      h.includes('timestamp')
  );
  const stepsIdx = headers.findIndex(
    (h) => h === 'steps' || h.includes('step count') || h.includes('steps')
  );
  const caloriesIdx = headers.findIndex(
    (h) =>
      h.includes('active calories') ||
      h.includes('calories (kcal)') ||
      h === 'calories' ||
      h === 'kcal' ||
      h.includes('energy')
  );
  const weightIdx = headers.findIndex(
    (h) => h.includes('weight') || h.includes('mass')
  );
  const sleepHoursIdx = headers.findIndex(
    (h) => h.includes('sleep hours') || h === 'sleep'
  );
  const sleepMinutesIdx = headers.findIndex((h) => h.includes('sleep minutes'));
  const sleepMsIndices = headers
    .map((h, idx) =>
      h.includes('sleep') && (h.includes('(ms)') || h.includes('millis'))
        ? idx
        : -1
    )
    .filter((idx) => idx >= 0);

  if (dateIdx < 0) {
    return { records: [], daysImported: 0, sleepDaysSynced: 0, weightDaysSynced: 0 };
  }

  const parsed: ParsedHealthRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const dateEpochDay = parseDateToEpochDay(cols[dateIdx]);
    if (dateEpochDay === null) continue;

    const steps = stepsIdx >= 0 ? toFiniteNumber(cols[stepsIdx]) : undefined;
    const activeCalories =
      caloriesIdx >= 0 ? toFiniteNumber(cols[caloriesIdx]) : undefined;
    const weightKg = weightIdx >= 0 ? toFiniteNumber(cols[weightIdx]) : undefined;

    let sleepHours: number | undefined;
    if (sleepHoursIdx >= 0) {
      sleepHours = toFiniteNumber(cols[sleepHoursIdx]);
    } else if (sleepMinutesIdx >= 0) {
      const mins = toFiniteNumber(cols[sleepMinutesIdx]);
      if (mins !== undefined && mins > 0) sleepHours = mins / 60;
    } else if (sleepMsIndices.length > 0) {
      const totalMs = sleepMsIndices.reduce(
        (sum, idx) => sum + (toFiniteNumber(cols[idx]) ?? 0),
        0
      );
      if (totalMs > 0) sleepHours = totalMs / 3_600_000;
    }

    parsed.push({
      dateEpochDay,
      steps,
      activeCalories,
      sleepHours,
      weightKg,
      source,
    });
  }

  return mergeRecords(parsed, source);
}

function extractRecordFromObject(
  obj: Record<string, unknown>,
  source: HealthSyncSource
): ParsedHealthRecord | null {
  // Handle Google Fit Takeout Data Points format
  if (typeof obj.dataTypeName === 'string' && Array.isArray(obj.value)) {
    const startNanos = toFiniteNumber(obj.startTimeNanos);
    const startMs =
      startNanos !== undefined ? Math.floor(startNanos / 1_000_000) : undefined;
    const dateEpochDay =
      startMs !== undefined
        ? getLocalEpochDay(new Date(startMs))
        : parseDateToEpochDay(obj.date ?? obj.startTime);
    if (dateEpochDay === null) return null;

    const firstVal = obj.value[0] as Record<string, unknown> | undefined;
    const numVal = toFiniteNumber(firstVal?.intVal ?? firstVal?.fpVal);
    if (numVal === undefined) return null;

    const type = obj.dataTypeName.toLowerCase();
    if (type.includes('step_count')) {
      return { dateEpochDay, steps: numVal, source };
    }
    if (type.includes('calories')) {
      return { dateEpochDay, activeCalories: numVal, source };
    }
    if (type.includes('weight')) {
      return { dateEpochDay, weightKg: numVal, source };
    }
    return null;
  }

  const dateEpochDay = parseDateToEpochDay(
    obj.dateEpochDay ??
      obj.epochDay ??
      obj.date ??
      obj.day ??
      obj.startTime ??
      obj.timestamp
  );
  if (dateEpochDay === null) return null;

  const steps = toFiniteNumber(obj.steps ?? obj.stepCount ?? obj.count);
  const activeCalories = toFiniteNumber(
    obj.activeCalories ?? obj.calories ?? obj.kcal ?? obj.caloriesBurned
  );
  let sleepHours = toFiniteNumber(obj.sleepHours ?? obj.sleep);
  if (sleepHours === undefined) {
    const sleepMinutes = toFiniteNumber(obj.sleepMinutes);
    const sleepMs = toFiniteNumber(obj.sleepDurationMs ?? obj.durationMillis);
    if (sleepMinutes !== undefined && sleepMinutes > 0) {
      sleepHours = sleepMinutes / 60;
    } else if (sleepMs !== undefined && sleepMs > 0) {
      sleepHours = sleepMs / 3_600_000;
    }
  }
  const weightKg = toFiniteNumber(obj.weightKg ?? obj.weight);

  if (
    steps === undefined &&
    activeCalories === undefined &&
    sleepHours === undefined &&
    weightKg === undefined
  ) {
    return null;
  }

  return {
    dateEpochDay,
    steps,
    activeCalories,
    sleepHours,
    weightKg,
    source,
  };
}

export function parseJsonHealthExport(
  text: string,
  source: HealthSyncSource = 'import'
): HealthImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { records: [], daysImported: 0, sleepDaysSynced: 0, weightDaysSynced: 0 };
  }

  let items: unknown[] = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj['Data Points'])) {
      items = obj['Data Points'];
    } else if (Array.isArray(obj.records)) {
      items = obj.records;
    } else if (Array.isArray(obj.days)) {
      items = obj.days;
    } else {
      items = [obj];
    }
  }

  const parsed: ParsedHealthRecord[] = [];
  for (const item of items) {
    if (item && typeof item === 'object') {
      const rec = extractRecordFromObject(item as Record<string, unknown>, source);
      if (rec) parsed.push(rec);
    }
  }

  return mergeRecords(parsed, source);
}

export function parseHealthExportFile(
  fileName: string,
  content: string,
  source: HealthSyncSource = 'import'
): HealthImportResult {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();
  if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseJsonHealthExport(content, source);
  }
  return parseCsvHealthExport(content, source);
}
