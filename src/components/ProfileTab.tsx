import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ChefHat,
  SlidersHorizontal,
} from 'lucide-react';
import { getStrings } from '../domain/i18n';
import {
  MacroCalculator,
  MAX_DAILY_CALORIES,
  MIN_DAILY_CALORIES,
  NutritionCalculator,
  ProfileValidationErrors,
  ProfileValidator,
} from '../domain/nutrition';
import {
  ActivityLevel,
  Gender,
  Goal,
  Language,
  UserProfile,
  WeightUnit,
} from '../domain/types';
import {
  formatWeightNumber,
  fromDisplayWeight,
  getUnitLabel,
} from '../domain/units';
import { UnitToggle } from './UnitToggle';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import {
  clearFormDraft,
  filterLocalizedNumericInput,
  loadFormDraft,
  parseLocalizedFloat,
  parseLocalizedInt,
  saveFormDraft,
} from '../utils/digits';

const PROFILE_DRAFT_KEY = 'sf_profile_draft_v1';

interface ProfileDraft {
  gender: Gender;
  age: string;
  weightInput: string;
  heightCm: string;
  activity: ActivityLevel;
  goal: Goal;
  weightUnit: WeightUnit;
}

const NutritionGuideSection = lazyWithRetry(() =>
  import('./NutritionGuideSection').then((m) => ({
    default: m.NutritionGuideSection,
  }))
);
const RecipesSection = lazyWithRetry(() =>
  import('./RecipesSection').then((m) => ({ default: m.RecipesSection }))
);

function ProfileSectionFallback() {
  return (
    <div className="space-y-4">
      <div className="h-44 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
      <div className="h-56 rounded-2xl border border-slate-200 bg-white dm-card animate-pulse" />
    </div>
  );
}

export type ProfileSectionMode = 'calculator' | 'guide' | 'recipes';

interface ProfileTabProps {
  lang: Language;
  weightUnit: WeightUnit;
  onChangeWeightUnit: (unit: WeightUnit) => void;
  profile: UserProfile | null;
  onSaveProfile: (profile: UserProfile) => void;
  activeSection?: ProfileSectionMode;
  onChangeSection?: (section: ProfileSectionMode) => void;
  onLogRecipeAsMeal?: (meal: {
    name: string;
    kcal: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  }) => void;
}

export function ProfileTab({
  lang,
  weightUnit,
  onChangeWeightUnit,
  profile,
  onSaveProfile,
  activeSection,
  onChangeSection,
  onLogRecipeAsMeal,
}: ProfileTabProps) {
  const t = getStrings(lang).profile;
  const macroLabels = getStrings(lang).today.macros;
  const unitLabel = getUnitLabel(weightUnit, lang);

  const [internalSection, setInternalSection] =
    useState<ProfileSectionMode>('calculator');
  const currentSection = activeSection ?? internalSection;
  const setSection = (next: ProfileSectionMode) => {
    setInternalSection(next);
    onChangeSection?.(next);
  };

  const initialDraft = useMemo(
    () => loadFormDraft<Partial<ProfileDraft>>(PROFILE_DRAFT_KEY),
    []
  );

  const [gender, setGender] = useState<Gender>(
    initialDraft?.gender ?? profile?.gender ?? Gender.MALE
  );
  const [age, setAge] = useState<string>(
    typeof initialDraft?.age === 'string' && initialDraft.age
      ? initialDraft.age
      : String(profile?.age ?? 28)
  );
  const [weightInput, setWeightInput] = useState<string>(() => {
    if (
      typeof initialDraft?.weightInput === 'string' &&
      initialDraft.weightInput &&
      initialDraft.weightUnit === weightUnit
    ) {
      return initialDraft.weightInput;
    }
    return formatWeightNumber(profile?.weightKg ?? 75, weightUnit, 1);
  });
  const [heightCm, setHeightCm] = useState<string>(
    typeof initialDraft?.heightCm === 'string' && initialDraft.heightCm
      ? initialDraft.heightCm
      : String(profile?.heightCm ?? 178)
  );
  const [activity, setActivity] = useState<ActivityLevel>(
    initialDraft?.activity ?? profile?.activity ?? ActivityLevel.MODERATE
  );
  const [goal, setGoal] = useState<Goal>(
    initialDraft?.goal ?? profile?.goal ?? Goal.MAINTAIN
  );
  const [errors, setErrors] = useState<ProfileValidationErrors>({});
  const [savedNotice, setSavedNotice] = useState(false);

  const [autoCalories, setAutoCalories] = useState<string>(
    String(profile?.targetKcal ?? 2200)
  );
  const [autoActivity, setAutoActivity] = useState<ActivityLevel>(
    profile?.activity ?? ActivityLevel.MODERATE
  );
  const [autoError, setAutoError] = useState<string | null>(null);
  const [autoAppliedNotice, setAutoAppliedNotice] = useState(false);

  const [draftRestored, setDraftRestored] = useState<boolean>(() =>
    Boolean(
      initialDraft?.age ||
        initialDraft?.weightInput ||
        initialDraft?.heightCm
    )
  );
  const savedTimerRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const isDirtyRef = useRef(false);
  const submittingProfileRef = useRef(false);
  const applyingAutoRef = useRef(false);

  useEffect(() => {
    if (!isDirtyRef.current) return;
    saveFormDraft<ProfileDraft>(PROFILE_DRAFT_KEY, {
      gender,
      age,
      weightInput,
      heightCm,
      activity,
      goal,
      weightUnit,
    });
  }, [gender, age, weightInput, heightCm, activity, goal, weightUnit]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
      }
    };
  }, []);

  const prevUnitRef = useRef<WeightUnit>(weightUnit);
  useEffect(() => {
    const prevUnit = prevUnitRef.current;
    if (prevUnit === weightUnit) return;
    prevUnitRef.current = weightUnit;
    setWeightInput((curr) => {
      const parsed = parseLocalizedFloat(curr);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return formatWeightNumber(profile?.weightKg ?? 75, weightUnit, 1);
      }
      const canonicalKg = fromDisplayWeight(parsed, prevUnit);
      return formatWeightNumber(canonicalKg, weightUnit, 1);
    });
  }, [weightUnit, profile?.weightKg]);

  const parsedAutoCalories = parseLocalizedInt(autoCalories);
  const isValidAutoCalories =
    Number.isFinite(parsedAutoCalories) &&
    parsedAutoCalories >= MIN_DAILY_CALORIES &&
    parsedAutoCalories <= MAX_DAILY_CALORIES;

  const parsedFormWeightKg = fromDisplayWeight(
    parseLocalizedFloat(weightInput),
    weightUnit
  );
  const effectiveAutoWeightKg =
    Number.isFinite(parsedFormWeightKg) &&
    parsedFormWeightKg >= 30 &&
    parsedFormWeightKg <= 300
      ? parsedFormWeightKg
      : (profile?.weightKg ?? 75);

  const autoSuggestion = useMemo(() => {
    const kcal = isValidAutoCalories ? parsedAutoCalories : 2000;
    return MacroCalculator.suggestFromTarget(
      kcal,
      autoActivity,
      effectiveAutoWeightKg,
      goal
    );
  }, [autoActivity, effectiveAutoWeightKg, goal, isValidAutoCalories, parsedAutoCalories]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedAge = parseLocalizedInt(age);
    const rawWeight = parseLocalizedFloat(weightInput);
    const parsedWeightKg = fromDisplayWeight(rawWeight, weightUnit);
    const parsedHeight = parseLocalizedFloat(heightCm);

    const validationErrors = ProfileValidator.validate(
      parsedAge,
      parsedWeightKg,
      parsedHeight
    );
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setSavedNotice(false);
      return;
    }

    const bmr = NutritionCalculator.bmr(
      gender,
      parsedWeightKg,
      parsedHeight,
      parsedAge
    );
    const tdee = NutritionCalculator.tdee(bmr, activity);
    const target = NutritionCalculator.dailyTarget(tdee, goal);
    const macros = MacroCalculator.split(target, parsedWeightKg, goal);

    if (submittingProfileRef.current) return;
    submittingProfileRef.current = true;
    try {
      onSaveProfile({
        gender,
        age: parsedAge,
        weightKg: Number(parsedWeightKg.toFixed(2)),
        heightCm: parsedHeight,
        activity,
        goal,
        bmr: Math.round(bmr),
        tdee: Math.round(tdee),
        targetKcal: Math.round(target),
        proteinG: macros.proteinG,
        fatG: macros.fatG,
        carbsG: macros.carbsG,
        updatedAt: Date.now(),
      });
      clearFormDraft(PROFILE_DRAFT_KEY);
      isDirtyRef.current = false;
      setDraftRestored(false);
      setAutoCalories(String(Math.round(target)));
      setAutoActivity(activity);
      setSavedNotice(true);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      window.setTimeout(() => {
        submittingProfileRef.current = false;
      }, 250);
    }
  };

  const handleApplyAutoMacros = () => {
    if (applyingAutoRef.current) return;
    if (!isValidAutoCalories) {
      setAutoError(t.macroAuto.caloriesError);
      setAutoAppliedNotice(false);
      return;
    }
    applyingAutoRef.current = true;
    setAutoError(null);

    if (profile) {
      onSaveProfile({
        ...profile,
        activity: autoActivity,
        targetKcal: parsedAutoCalories,
        proteinG: autoSuggestion.proteinG,
        carbsG: autoSuggestion.carbsG,
        fatG: autoSuggestion.fatG,
        updatedAt: Date.now(),
      });
    } else {
      const parsedAgeRaw = parseLocalizedInt(age);
      const parsedAge = Math.min(90, Math.max(14, Number.isFinite(parsedAgeRaw) ? parsedAgeRaw : 28));
      const rawWeight = parseLocalizedFloat(weightInput);
      const safeWeightKg = Math.min(
        300,
        Math.max(30, fromDisplayWeight(Number.isFinite(rawWeight) ? rawWeight : 75, weightUnit))
      );
      const parsedHeightRaw = parseLocalizedFloat(heightCm);
      const parsedHeight = Math.min(230, Math.max(120, Number.isFinite(parsedHeightRaw) ? parsedHeightRaw : 178));
      const bmr = NutritionCalculator.bmr(gender, safeWeightKg, parsedHeight, parsedAge);
      const tdee = NutritionCalculator.tdee(bmr, autoActivity);

      onSaveProfile({
        gender,
        age: parsedAge,
        weightKg: Number(safeWeightKg.toFixed(2)),
        heightCm: parsedHeight,
        activity: autoActivity,
        goal,
        bmr: Math.round(bmr),
        tdee: Math.round(tdee),
        targetKcal: parsedAutoCalories,
        proteinG: autoSuggestion.proteinG,
        carbsG: autoSuggestion.carbsG,
        fatG: autoSuggestion.fatG,
        updatedAt: Date.now(),
      });
    }

    setActivity(autoActivity);
    setAutoAppliedNotice(true);
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
    }
    autoTimerRef.current = window.setTimeout(
      () => setAutoAppliedNotice(false),
      3500
    );
    window.setTimeout(() => {
      applyingAutoRef.current = false;
    }, 250);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
          {t.title}
        </h2>
        <UnitToggle lang={lang} unit={weightUnit} onChange={onChangeWeightUnit} />
      </div>

      {/* Sub-navigation: Nutrition Calculator vs Daily Portions Guide vs Healthy Recipes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl border border-slate-200/80 bg-slate-100 dm-track">
        <button
          type="button"
          onClick={() => setSection('calculator')}
          className={`pressable min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 ${
            currentSection === 'calculator'
              ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Calculator className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <span className="truncate">{t.tabCalculator}</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('guide')}
          className={`pressable min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 ${
            currentSection === 'guide'
              ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <BookOpenCheck className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <span className="truncate">{t.tabGuide}</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('recipes')}
          className={`pressable min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 ${
            currentSection === 'recipes'
              ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <ChefHat className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <span className="truncate">{t.tabRecipes}</span>
        </button>
      </div>

      <div key={currentSection} className="animate-view-enter space-y-6">
      {currentSection === 'guide' ? (
        <Suspense fallback={<ProfileSectionFallback />}>
          <NutritionGuideSection lang={lang} />
        </Suspense>
      ) : currentSection === 'recipes' && onLogRecipeAsMeal ? (
        <Suspense fallback={<ProfileSectionFallback />}>
          <RecipesSection lang={lang} onLogRecipeAsMeal={onLogRecipeAsMeal} />
        </Suspense>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5 scroll-pb-28"
            >
              {draftRestored && (
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  {t.draftRestoredHint}
                </p>
              )}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              {t.gender}
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-slate-200/80 bg-slate-100 dm-track">
              {[Gender.MALE, Gender.FEMALE].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    isDirtyRef.current = true;
                    setGender(g);
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                    gender === g
                      ? 'bg-white text-slate-900 shadow-sm dm-thumb dark:text-slate-50'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {t.genders[g]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="profile-age"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t.age}
              </label>
              <input
                id="profile-age"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={age}
                aria-invalid={Boolean(errors.age)}
                aria-describedby={errors.age ? 'profile-age-err' : undefined}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setAge(filterLocalizedNumericInput(e.target.value, false));
                  if (errors.age) setErrors((prev) => ({ ...prev, age: undefined }));
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                  errors.age
                    ? 'border-rose-400 dark:border-rose-500'
                    : 'border-slate-200'
                }`}
              />
              {errors.age && (
                <p
                  id="profile-age-err"
                  role="alert"
                  className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                >
                  {t.errors.age_out_of_range}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-weight"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t.weight(unitLabel)}
              </label>
              <input
                id="profile-weight"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={weightInput}
                aria-invalid={Boolean(errors.weight)}
                aria-describedby={errors.weight ? 'profile-weight-err' : undefined}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setWeightInput(filterLocalizedNumericInput(e.target.value, true));
                  if (errors.weight) setErrors((prev) => ({ ...prev, weight: undefined }));
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                  errors.weight
                    ? 'border-rose-400 dark:border-rose-500'
                    : 'border-slate-200'
                }`}
              />
              {errors.weight && (
                <p
                  id="profile-weight-err"
                  role="alert"
                  className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                >
                  {t.errors.weight_out_of_range(weightUnit)}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-height"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t.height}
              </label>
              <input
                id="profile-height"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={heightCm}
                aria-invalid={Boolean(errors.height)}
                aria-describedby={errors.height ? 'profile-height-err' : undefined}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setHeightCm(filterLocalizedNumericInput(e.target.value, true));
                  if (errors.height) setErrors((prev) => ({ ...prev, height: undefined }));
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                  errors.height
                    ? 'border-rose-400 dark:border-rose-500'
                    : 'border-slate-200'
                }`}
              />
              {errors.height && (
                <p
                  id="profile-height-err"
                  role="alert"
                  className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                >
                  {t.errors.height_out_of_range}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.activity}
            </label>
            <select
              value={activity}
              onChange={(e) => setActivity(e.target.value as ActivityLevel)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {Object.values(ActivityLevel).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {t.activities[lvl]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.goal}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {Object.values(Goal).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    goal === g
                      ? 'bg-teal-50 dark:bg-[#10252b] border-teal-500 text-teal-800 dark:text-teal-200'
                      : 'border-slate-200 dm-btn-secondary text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {t.goals[g]}
                </button>
              ))}
            </div>
          </div>

          {savedNotice && (
            <div className="flex items-center gap-2 text-sm font-medium text-teal-700 dark:text-teal-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t.savedNotice}</span>
            </div>
          )}

          <button
            type="submit"
            className="min-h-[48px] w-full sm:w-auto px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Calculator className="w-4 h-4" />
            <span>{t.saveBtn}</span>
          </button>
        </form>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.resultsTitle}
          </h3>

          {profile ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-teal-50 dark:bg-[#10252b] border border-teal-200 dark:border-teal-700/60 p-4">
                <p className="text-xs font-medium text-teal-800 dark:text-teal-300">
                  {t.targetLabel}
                </p>
                <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-teal-950 dark:text-teal-100">
                  {profile.targetKcal} kcal
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-3.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {t.bmrLabel}
                  </p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {profile.bmr} kcal
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-3.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {t.tdeeLabel}
                  </p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {profile.tdee} kcal
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dm-divider">
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {macroLabels.protein}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                    <span className="font-mono tabular-nums">{profile.proteinG}</span>{' '}
                    <span>{macroLabels.gramUnit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {macroLabels.carbs}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                    <span className="font-mono tabular-nums">{profile.carbsG}</span>{' '}
                    <span>{macroLabels.gramUnit}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {macroLabels.fat}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                    <span className="font-mono tabular-nums">{profile.fatG}</span>{' '}
                    <span>{macroLabels.gramUnit}</span>
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {getStrings(lang).today.setupProfilePrompt}
            </p>
          )}
        </section>
      </div>

      {/* Macro Auto-Calculator */}
      <section className="rounded-2xl border border-slate-200 bg-white dm-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <SlidersHorizontal className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3>{t.macroAuto.title}</h3>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.macroAuto.subtitle}
            </p>
          </div>
          <span className="text-xs font-medium text-teal-700 dark:text-teal-300">
            {t.macroAuto.strategyHints[autoActivity]}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="macro-auto-calories"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.macroAuto.caloriesInputLabel}
            </label>
            <input
              id="macro-auto-calories"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={autoCalories}
              aria-invalid={Boolean(autoError)}
              aria-describedby={autoError ? 'macro-auto-calories-err' : undefined}
              onChange={(e) => {
                setAutoCalories(filterLocalizedNumericInput(e.target.value, false));
                if (autoError) setAutoError(null);
              }}
              className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50 dm-input text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                autoError
                  ? 'border-rose-400 dark:border-rose-500'
                  : 'border-slate-200'
              }`}
            />
            {autoError && (
              <p
                id="macro-auto-calories-err"
                role="alert"
                className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {autoError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="macro-auto-activity"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.macroAuto.activityInputLabel}
            </label>
            <select
              id="macro-auto-activity"
              value={autoActivity}
              onChange={(e) => setAutoActivity(e.target.value as ActivityLevel)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 dm-input text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {Object.values(ActivityLevel).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {t.activities[lvl]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dm-divider space-y-4">
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#1a2435]">
            <div
              className="h-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-200"
              style={{ width: `${autoSuggestion.ratios.proteinPct}%` }}
            />
            <div
              className="h-full bg-sky-600 dark:bg-sky-400 transition-[width] duration-200"
              style={{ width: `${autoSuggestion.ratios.carbsPct}%` }}
            />
            <div
              className="h-full bg-amber-500 dark:bg-amber-400 transition-[width] duration-200"
              style={{ width: `${autoSuggestion.ratios.fatPct}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-teal-700 dark:text-teal-300">
                  {macroLabels.protein}
                </span>
                <span className="font-mono tabular-nums">
                  {autoSuggestion.ratios.proteinPct}%
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                <span className="font-mono tabular-nums">{autoSuggestion.proteinG}</span>{' '}
                <span>{macroLabels.gramUnit}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">{autoSuggestion.proteinG * 4}</span>{' '}
                <span>{t.macroAuto.kcalUnit}</span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-sky-700 dark:text-sky-300">
                  {macroLabels.carbs}
                </span>
                <span className="font-mono tabular-nums">
                  {autoSuggestion.ratios.carbsPct}%
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                <span className="font-mono tabular-nums">{autoSuggestion.carbsG}</span>{' '}
                <span>{macroLabels.gramUnit}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">{autoSuggestion.carbsG * 4}</span>{' '}
                <span>{t.macroAuto.kcalUnit}</span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 dm-block p-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {macroLabels.fat}
                </span>
                <span className="font-mono tabular-nums">
                  {autoSuggestion.ratios.fatPct}%
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                <span className="font-mono tabular-nums">{autoSuggestion.fatG}</span>{' '}
                <span>{macroLabels.gramUnit}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">{autoSuggestion.fatG * 9}</span>{' '}
                <span>{t.macroAuto.kcalUnit}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleApplyAutoMacros}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {t.macroAuto.applyBtn}
            </button>

            {autoAppliedNotice && (
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.macroAuto.appliedNotice}</span>
              </div>
            )}
          </div>
        </div>
      </section>
        </>
      )}
      </div>
    </div>
  );
}
