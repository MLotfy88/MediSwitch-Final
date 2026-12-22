/**
 * Faithful JS port of the app's dosage engine:
 *   lib/core/utils/dosage_parser.dart  (DosageParser)
 *   lib/presentation/widgets/details/universal_dosage_calculator.dart
 */

export function parseConcentration(concentration) {
  if (!concentration) return null;
  const clean = String(concentration).toLowerCase().replace(/\s+/g, "");

  const amountMatch = clean.match(/^(\d*\.?\d+)(mg|gm|g|mcg|iu|%)/);
  if (!amountMatch) return null;

  let amount = parseFloat(amountMatch[1]);
  let unit = amountMatch[2];

  if (unit === "gm" || unit === "g") {
    amount *= 1000;
    unit = "mg";
  }

  const remaining = clean.slice(amountMatch[0].length);
  let volume = null;
  let volumeUnit = null;

  if (remaining.startsWith("/")) {
    const volumeMatch = remaining.match(/^\/?(\d*\.?\d+)?(ml|l)$/);
    if (volumeMatch) {
      volume = volumeMatch[1] ? parseFloat(volumeMatch[1]) : 1.0;
      volumeUnit = volumeMatch[2];
      if (volumeUnit === "l") {
        volume *= 1000;
        volumeUnit = "ml";
      }
    }
  }

  return { amount, unit, volume, volumeUnit };
}

export function calculateVolume(targetDoseMg, concentrationAmountMg, concentrationVolumeMl) {
  if (!concentrationAmountMg) return null;
  return (targetDoseMg * concentrationVolumeMl) / concentrationAmountMg;
}

export function calculateUnits(targetDoseMg, concentrationAmountMg) {
  if (!concentrationAmountMg) return null;
  return targetDoseMg / concentrationAmountMg;
}

/**
 * Universal calculator — same behaviour as UniversalDosageCalculator:
 * pediatric: dose input is mg/kg × weight (kg) → total mg
 * adult:     dose input IS the total mg
 * then liquid → volume (ml), solid → units (tablets/capsules).
 */
export function calculate({ patientType, doseInput, weightKg, concentration }) {
  const parsed = parseConcentration(concentration);
  if (!parsed) return { error: "invalid_concentration" };

  const dose = parseFloat(doseInput);
  if (!dose || dose <= 0) return { error: "invalid_dose", parsed };

  let totalDoseMg = null;
  if (patientType === "pediatric") {
    const weight = parseFloat(weightKg);
    if (!weight || weight <= 0) return { error: "invalid_weight", parsed };
    totalDoseMg = weight * dose;
  } else {
    totalDoseMg = dose;
  }

  let volumeMl = null;
  let units = null;
  if (parsed.volume != null) {
    volumeMl = calculateVolume(totalDoseMg, parsed.amount, parsed.volume);
  } else {
    units = calculateUnits(totalDoseMg, parsed.amount);
  }

  return { totalDoseMg, volumeMl, units, parsed };
}
