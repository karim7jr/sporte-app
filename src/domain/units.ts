import { Language, WeightUnit } from './types';

export const LBS_PER_KG = 2.20462262185;

export function kgToLbs(kg: number): number {
  return kg * LBS_PER_KG;
}

export function lbsToKg(lbs: number): number {
  return lbs / LBS_PER_KG;
}

export function toDisplayWeight(
  weightKg: number,
  unit: WeightUnit,
  decimals = 1
): number {
  const raw = unit === 'lbs' ? kgToLbs(weightKg) : weightKg;
  const factor = 10 ** decimals;
  return Math.round(raw * factor) / factor;
}

export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  return unit === 'lbs' ? lbsToKg(value) : value;
}

export function toDisplayVolume(volumeKg: number, unit: WeightUnit): number {
  return Math.round(unit === 'lbs' ? kgToLbs(volumeKg) : volumeKg);
}

export function formatWeightNumber(
  weightKg: number,
  unit: WeightUnit,
  decimals = 1
): string {
  const val = toDisplayWeight(weightKg, unit, decimals);
  return Number.isInteger(val) ? String(val) : val.toFixed(decimals).replace(/\.0+$/, '');
}

export function getUnitLabel(unit: WeightUnit, lang: Language): string {
  if (lang === 'ar') {
    return unit === 'lbs' ? 'باوند' : 'كغ';
  }
  return unit;
}
