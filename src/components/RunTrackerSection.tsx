import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Bluetooth,
  BluetoothOff,
  CheckCircle2,
  ExternalLink,
  Flame,
  Footprints,
  HeartPulse,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Watch,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import { formatEpochDay, getLocalEpochDay } from '../domain/nutrition';
import {
  buildSavedRunSession,
  estimateRunCalories,
  formatPaceMinPerKm,
  formatRunDuration,
  parseRunTrackFile,
} from '../domain/runTracking';
import { Language, RunTrackPoint, SavedRunSession } from '../domain/types';
import { useSmartwatchRun } from '../hooks/useSmartwatchRun';
import {
  clearFormDraft,
  filterLocalizedNumericInput,
  loadFormDraft,
  parseLocalizedFloat,
  parseLocalizedInt,
  saveFormDraft,
} from '../utils/digits';

const MANUAL_RUN_DRAFT_KEY = 'sf_manual_run_draft_v1';

interface ManualRunDraft {
  distKm: string;
  mins: string;
  hr: string;
}

interface ManualRunFieldErrors {
  distance?: string;
  duration?: string;
  hr?: string;
}

interface RunTrackerSectionProps {
  lang: Language;
  bodyWeightKg: number;
  runHistory: SavedRunSession[];
  onSaveRun: (run: SavedRunSession) => void;
  onDeleteRun: (id: string) => void;
}

export function RunTrackerSection({
  lang,
  bodyWeightKg,
  runHistory,
  onSaveRun,
  onDeleteRun,
}: RunTrackerSectionProps) {
  const t = getStrings(lang).running;
  const {
    watch,
    run,
    connectSmartwatch,
    disconnectWatch,
    startRun,
    pauseRun,
    resumeRun,
    finishRun,
    discardRun,
  } = useSmartwatchRun(bodyWeightKg);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const warningTimerRef = useRef<number | null>(null);
  const finishingRunRef = useRef(false);
  const savingManualRef = useRef(false);

  const initialDraftRef = useRef<ManualRunDraft | null>(
    loadFormDraft<ManualRunDraft>(MANUAL_RUN_DRAFT_KEY)
  );
  const [showManualForm, setShowManualForm] = useState(() =>
    Boolean(
      initialDraftRef.current?.distKm ||
        initialDraftRef.current?.mins ||
        initialDraftRef.current?.hr
    )
  );
  const [manualDistKm, setManualDistKm] = useState(
    initialDraftRef.current?.distKm ?? ''
  );
  const [manualMins, setManualMins] = useState(
    initialDraftRef.current?.mins ?? ''
  );
  const [manualHr, setManualHr] = useState(
    initialDraftRef.current?.hr ?? ''
  );
  const [manualDraftRestored] = useState(() =>
    Boolean(
      initialDraftRef.current?.distKm ||
        initialDraftRef.current?.mins ||
        initialDraftRef.current?.hr
    )
  );
  const [manualFieldErrors, setManualFieldErrors] = useState<ManualRunFieldErrors>({});
  const [importError, setImportError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [runWarning, setRunWarning] = useState<string | null>(null);

  useEffect(() => {
    if (manualDistKm || manualMins || manualHr) {
      saveFormDraft<ManualRunDraft>(MANUAL_RUN_DRAFT_KEY, {
        distKm: manualDistKm,
        mins: manualMins,
        hr: manualHr,
      });
    } else {
      clearFormDraft(MANUAL_RUN_DRAFT_KEY);
    }
  }, [manualDistKm, manualMins, manualHr]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (warningTimerRef.current !== null) {
        window.clearTimeout(warningTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (Number(run.distanceKm.toFixed(2)) > 0) {
      setRunWarning(null);
    }
  }, [run.distanceKm]);

  const flashSaved = () => {
    setSavedNotice(true);
    setRunWarning(null);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => setSavedNotice(false), 3500);
  };

  const showZeroDistanceWarning = () => {
    setRunWarning(t.zeroDistanceWarning);
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current);
    }
    warningTimerRef.current = window.setTimeout(() => setRunWarning(null), 5000);
  };

  const handleFinishAndSave = () => {
    if (finishingRunRef.current) return;
    if (Number(run.distanceKm.toFixed(2)) <= 0) {
      showZeroDistanceWarning();
      return;
    }
    finishingRunRef.current = true;
    try {
      const saved = finishRun();
      if (!saved) {
        showZeroDistanceWarning();
        return;
      }
      setRunWarning(null);
      onSaveRun(saved);
      flashSaved();
    } finally {
      window.setTimeout(() => {
        finishingRunRef.current = false;
      }, 300);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    const MAX_TRACK_FILE_BYTES = 10 * 1024 * 1024;
    if (!/\.(gpx|tcx)$/i.test(file.name) || file.size > MAX_TRACK_FILE_BYTES) {
      setImportError(t.importRunError);
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseRunTrackFile(file.name, text, bodyWeightKg);
      if (!parsed) {
        setImportError(t.importRunError);
        return;
      }
      const saved = buildSavedRunSession(parsed);
      onSaveRun(saved);
      flashSaved();
    } catch {
      setImportError(t.importRunError);
    }
  };

  const handleSaveManual = (e: FormEvent) => {
    e.preventDefault();
    if (savingManualRef.current) return;
    const distKm = parseLocalizedFloat(manualDistKm);
    const mins = parseLocalizedFloat(manualMins);
    const safeDist = Number.isFinite(distKm) && distKm > 0 ? distKm : 0;
    const safeSec =
      Number.isFinite(mins) && mins > 0 ? Math.round(mins * 60) : 0;

    const fieldErrors: ManualRunFieldErrors = {};
    if (Number(safeDist.toFixed(2)) <= 0) {
      fieldErrors.distance = t.manualDistanceError;
    }
    if (safeSec <= 0) {
      fieldErrors.duration = t.manualDurationError;
    }
    const trimmedHr = manualHr.trim();
    const parsedHr = trimmedHr ? parseLocalizedInt(trimmedHr) : Number.NaN;
    if (
      trimmedHr &&
      (!Number.isFinite(parsedHr) || parsedHr < 40 || parsedHr > 220)
    ) {
      fieldErrors.hr = t.manualHrError;
    }

    if (fieldErrors.distance || fieldErrors.duration || fieldErrors.hr) {
      setManualFieldErrors(fieldErrors);
      return;
    }
    setManualFieldErrors({});
    savingManualRef.current = true;
    try {
      const avgHr = Number.isFinite(parsedHr) ? parsedHr : undefined;
      const now = Date.now();
      const saved = buildSavedRunSession({
        startedAt: now - safeSec * 1000,
        finishedAt: now,
        durationSec: Math.max(1, safeSec),
        distanceKm: Number(safeDist.toFixed(2)),
        caloriesBurned: estimateRunCalories(safeDist, safeSec, bodyWeightKg),
        avgHeartRateBpm: avgHr,
        source: 'manual',
        routePoints: [],
      });

      onSaveRun(saved);
      clearFormDraft(MANUAL_RUN_DRAFT_KEY);
      setManualDistKm('');
      setManualMins('');
      setManualHr('');
      setShowManualForm(false);
      flashSaved();
    } finally {
      window.setTimeout(() => {
        savingManualRef.current = false;
      }, 300);
    }
  };

  const liveCalories = estimateRunCalories(
    run.distanceKm,
    run.elapsedSec,
    bodyWeightKg
  );
  const livePace = formatPaceMinPerKm(run.elapsedSec, run.distanceKm);
  const displaySpeed =
    run.currentSpeedKmh > 0
      ? run.currentSpeedKmh
      : watch.liveWatchSpeedKmh ?? 0;

  const sortedRuns = [...runHistory].sort((a, b) => b.startedAt - a.startedAt);

  return (
    <div className="space-y-6">
      {/* Smartwatch Bluetooth Card */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Watch className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.watchTitle}</h3>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.watchSubtitle}
            </p>
            {(watch.connected || (!watch.isIos && watch.supported)) && (
              <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                {watch.connected && watch.deviceName
                  ? t.watchConnected(watch.deviceName)
                  : t.watchNotConnected}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 max-w-full">
            {watch.connected ? (
              <button
                type="button"
                onClick={disconnectWatch}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 transition-colors"
              >
                <BluetoothOff className="w-4 h-4" />
                <span>{t.disconnectWatchBtn}</span>
              </button>
            ) : !watch.isIos && watch.supported ? (
              <>
                <button
                  type="button"
                  disabled={watch.connecting}
                  onClick={() => void connectSmartwatch({ scanAllDevices: true })}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>
                    {watch.connecting
                      ? t.connectingWatchBtn
                      : t.scanAllWatchesBtn}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={watch.connecting}
                  onClick={() => void connectSmartwatch({ scanAllDevices: false })}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white dm-btn-secondary hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  <Watch className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>{t.connectWatchBtn}</span>
                </button>
              </>
            ) : null}

            <input
              ref={fileInputRef}
              type="file"
              accept=".gpx,.tcx,application/gpx+xml,text/xml"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 dm-btn-secondary hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>{t.importRunBtn}</span>
            </button>
          </div>
        </div>

        {!watch.isIos && watch.supported && !watch.connected && (
          <div className="flex items-start gap-2.5 rounded-xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/25 px-3.5 py-2.5 text-xs text-teal-900 dark:text-teal-200 leading-relaxed">
            <Bluetooth className="w-4 h-4 shrink-0 mt-0.5 text-teal-600 dark:text-teal-400" />
            <span>{t.watchPreScanTip}</span>
          </div>
        )}

        {watch.isIos ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <BluetoothOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{t.watchIosUnsupportedNote}</span>
          </div>
        ) : (!watch.supported || watch.errorKey === 'unsupported') ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50 dm-block px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <BluetoothOff className="w-4 h-4 shrink-0 mt-0.5 text-slate-500 dark:text-slate-400" />
            <span>{t.watchUnsupportedNote}</span>
          </div>
        ) : !watch.bluetoothAvailable && !watch.connected && !watch.errorKey ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <BluetoothOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{t.watchAdapterUnavailable}</span>
          </div>
        ) : null}

        {watch.connected && !watch.hasLiveTelemetry && watch.deviceName && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{t.watchNoHrServiceNotice(watch.deviceName)}</span>
          </div>
        )}

        {watch.errorKey === 'iframe_blocked' && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{t.watchIframeBlocked}</span>
            </div>
            {typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>{t.watchOpenStandaloneBtn}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
          </div>
        )}

        {watch.errorKey === 'cancelled' && (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {t.watchCancelled}
          </p>
        )}

        {watch.errorKey === 'timeout' && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {t.watchTimeoutError}
          </p>
        )}

        {watch.errorKey === 'permission_denied' && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {t.watchPermissionDenied}
          </p>
        )}

        {watch.errorKey === 'adapter_unavailable' && (
          <p role="alert" className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {t.watchAdapterUnavailable}
          </p>
        )}

        {watch.errorKey === 'security_blocked' && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {t.watchSecurityBlocked}
          </p>
        )}

        {watch.errorKey === 'failed' && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {t.watchFailed}
          </p>
        )}

        {importError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {importError}
          </p>
        )}

        {/* Live Watch Metrics Grid */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <HeartPulse className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="truncate">{t.liveBpmLabel}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              {watch.liveHeartRateBpm !== null ? (
                <>
                  <span className="font-mono tabular-nums">
                    {watch.liveHeartRateBpm}
                  </span>{' '}
                  <span className="text-sm font-semibold">{t.bpmUnit}</span>
                </>
              ) : (
                <span className="font-mono">—</span>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Footprints className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">{t.liveCadenceLabel}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              {watch.liveCadenceSpm !== null ? (
                <>
                  <span className="font-mono tabular-nums">
                    {watch.liveCadenceSpm}
                  </span>{' '}
                  <span className="text-sm font-semibold">{t.spmUnit}</span>
                </>
              ) : (
                <span className="font-mono">—</span>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">{t.batteryLabel}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {watch.batteryPct !== null ? `${watch.batteryPct}%` : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* Live GPS Run Tracker Card */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Activity className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.trackerTitle}</h3>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.trackerSubtitle}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>
              {run.gpsStatus === 'locked'
                ? t.gpsStates.locked(run.gpsAccuracyMeters)
                : t.gpsStates[run.gpsStatus]}
            </span>
          </div>
        </div>

        {/* Live Telemetry Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 dm-block p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.durationLabel}
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatRunDuration(run.elapsedSec)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 dm-block p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.distanceLabel}
            </p>
            <p className="mt-1 text-xl font-bold text-teal-700 dark:text-teal-400">
              <span className="font-mono tabular-nums" dir="ltr">
                {run.distanceKm.toFixed(2)}
              </span>{' '}
              <span>{t.kmUnit}</span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 dm-block p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.paceLabel}
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {livePace}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 dm-block p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.speedLabel}
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {displaySpeed.toFixed(1)} km/h
            </p>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-slate-50/80 dm-block p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.caloriesLabel}
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {liveCalories} kcal
            </p>
          </div>
        </div>

        {/* Live Route SVG Preview */}
        {run.routePoints.length >= 2 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 dm-block p-3">
            <RoutePathSvg
              points={run.routePoints}
              className="w-full h-36"
            />
          </div>
        )}

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs sm:text-sm font-medium text-teal-800 dark:text-teal-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.runSavedNotice}</span>
          </div>
        )}

        {runWarning && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs sm:text-sm font-medium text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{runWarning}</span>
          </div>
        )}

        {/* Run Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {run.status === 'idle' && (
            <button
              type="button"
              onClick={() => {
                setRunWarning(null);
                startRun();
              }}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{t.startRunBtn}</span>
            </button>
          )}

          {run.status === 'running' && (
            <button
              type="button"
              onClick={pauseRun}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Pause className="w-4 h-4" />
              <span>{t.pauseRunBtn}</span>
            </button>
          )}

          {run.status === 'paused' && (
            <button
              type="button"
              onClick={resumeRun}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{t.resumeRunBtn}</span>
            </button>
          )}

          {run.status !== 'idle' && (
            <>
              <button
                type="button"
                onClick={handleFinishAndSave}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>{t.finishRunBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRunWarning(null);
                  discardRun();
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t.discardRunBtn}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dm-btn-secondary text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition-colors"
          >
            {t.manualRunToggle}
          </button>
        </div>

        {/* Manual / Treadmill Entry Form */}
        {showManualForm && (
          <form
            onSubmit={handleSaveManual}
            noValidate
            className="pt-4 border-t border-slate-100 dm-divider space-y-3"
          >
            {manualDraftRestored && (
              <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                {t.draftRestoredHint}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="manual-run-distance"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  {t.manualDistanceLabel}
                </label>
                <input
                  id="manual-run-distance"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={manualDistKm}
                  aria-invalid={Boolean(manualFieldErrors.distance)}
                  aria-describedby={manualFieldErrors.distance ? 'manual-run-distance-err' : undefined}
                  onChange={(e) => {
                    setManualDistKm(filterLocalizedNumericInput(e.target.value, true));
                    if (manualFieldErrors.distance) {
                      setManualFieldErrors((prev) => ({ ...prev, distance: undefined }));
                    }
                  }}
                  placeholder="5.0"
                  className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                    manualFieldErrors.distance ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                  }`}
                />
                {manualFieldErrors.distance && (
                  <p
                    id="manual-run-distance-err"
                    role="alert"
                    className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {manualFieldErrors.distance}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="manual-run-duration"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  {t.manualDurationLabel}
                </label>
                <input
                  id="manual-run-duration"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={manualMins}
                  aria-invalid={Boolean(manualFieldErrors.duration)}
                  aria-describedby={manualFieldErrors.duration ? 'manual-run-duration-err' : undefined}
                  onChange={(e) => {
                    setManualMins(filterLocalizedNumericInput(e.target.value, true));
                    if (manualFieldErrors.duration) {
                      setManualFieldErrors((prev) => ({ ...prev, duration: undefined }));
                    }
                  }}
                  placeholder="30"
                  className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                    manualFieldErrors.duration ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                  }`}
                />
                {manualFieldErrors.duration && (
                  <p
                    id="manual-run-duration-err"
                    role="alert"
                    className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {manualFieldErrors.duration}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="manual-run-hr"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  {t.manualHrLabel}
                </label>
                <input
                  id="manual-run-hr"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={manualHr}
                  aria-invalid={Boolean(manualFieldErrors.hr)}
                  aria-describedby={manualFieldErrors.hr ? 'manual-run-hr-err' : undefined}
                  onChange={(e) => {
                    setManualHr(filterLocalizedNumericInput(e.target.value, false));
                    if (manualFieldErrors.hr) {
                      setManualFieldErrors((prev) => ({ ...prev, hr: undefined }));
                    }
                  }}
                  placeholder="148"
                  className={`w-full min-h-[44px] px-3 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                    manualFieldErrors.hr ? 'border-rose-400 dark:border-rose-500' : 'border-slate-200'
                  }`}
                />
                {manualFieldErrors.hr && (
                  <p
                    id="manual-run-hr-err"
                    role="alert"
                    className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {manualFieldErrors.hr}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
            >
              {t.saveManualRunBtn}
            </button>
          </form>
        )}
      </section>

      {/* Run History */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          {t.historyTitle}
        </h3>
        {sortedRuns.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
            {t.noRunsYet}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dm-divide-list">
            {sortedRuns.slice(0, 10).map((entry) => {
              const pace = formatPaceMinPerKm(
                entry.durationSec,
                entry.distanceKm
              );
              return (
                <li
                  key={entry.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span className="text-teal-700 dark:text-teal-400">
                        <span className="font-mono tabular-nums" dir="ltr">
                          {entry.distanceKm.toFixed(2)}
                        </span>{' '}
                        <span>{t.kmUnit}</span>
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums">
                        {formatRunDuration(entry.durationSec)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-mono tabular-nums" dir="ltr">{pace}</span>{' '}
                        <span>/ {t.kmUnit}</span>
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                      <span>
                        {formatEpochDay(
                          getLocalEpochDay(new Date(entry.startedAt)),
                          lang
                        )}
                      </span>
                      <span>·</span>
                      <span>
                        {t.sources[entry.source]}
                        {entry.watchName ? ` (${entry.watchName})` : ''}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Flame className="w-3.5 h-3.5 text-amber-500" />
                        {entry.caloriesBurned} kcal
                      </span>
                      {entry.avgHeartRateBpm !== undefined && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
                            <span className="font-mono tabular-nums">
                              {entry.avgHeartRateBpm}
                            </span>{' '}
                            <span>{t.bpmUnit}</span>
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {entry.routePoints.length >= 2 && (
                    <div className="w-24 h-12 rounded-lg border border-slate-200/80 bg-slate-50 dm-block p-1 shrink-0">
                      <RoutePathSvg
                        points={entry.routePoints}
                        className="w-full h-full"
                        compact
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteRun(entry.id)}
                    aria-label={t.deleteRun}
                    className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-[#1e293c] flex items-center justify-center transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function RoutePathSvg({
  points,
  className,
  compact = false,
}: {
  points: RunTrackPoint[];
  className?: string;
  compact?: boolean;
}) {
  if (points.length < 2) return null;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const pt of points) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lng < minLng) minLng = pt.lng;
    if (pt.lng > maxLng) maxLng = pt.lng;
  }

  const width = 240;
  const height = 100;
  const pad = compact ? 6 : 12;
  const latSpan = Math.max(0.0001, maxLat - minLat);
  const lngSpan = Math.max(0.0001, maxLng - minLng);

  const coords = points.map((pt) => {
    const x = pad + ((pt.lng - minLng) / lngSpan) * (width - pad * 2);
    const y = height - pad - ((pt.lat - minLat) / latSpan) * (height - pad * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-label="Run route trace"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth={compact ? 2.5 : 3}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
        className="text-teal-600 dark:text-teal-400"
      />
      <circle
        cx={first.x}
        cy={first.y}
        r={compact ? 3 : 4.5}
        className="fill-emerald-500"
      />
      <circle
        cx={last.x}
        cy={last.y}
        r={compact ? 3 : 4.5}
        className="fill-rose-500"
      />
    </svg>
  );
}
