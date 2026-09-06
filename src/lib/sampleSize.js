// COPC Sample Size Calculator for Mean Data
// Formula for proportions with finite population correction (FPC):
//   n0 = Z² * p * (1-p) / e²
//   n  = (n0 * N) / (n0 + N - 1)
// Where:
//   Z = Z-score for the degree of confidence
//   p = Historical Proportion Defective (HPD) as a decimal (max 0.50)
//   e = precision as a decimal (margin of error)
//   N = population size (total transactions)
//
// Reference: COPC Sample Size Calculator (COPC Inc., 2005-6)

const Z_SCORES = {
  80: 1.282,
  85: 1.440,
  90: 1.645,
  95: 1.960,
  98: 2.330,
  99: 2.576,
};

export function getZScore(confidence) {
  const c = Number(confidence);
  if (Z_SCORES[c] != null) return Z_SCORES[c];
  // Interpolate between nearest keys
  const keys = Object.keys(Z_SCORES).map(Number).sort((a, b) => a - b);
  for (let i = 0; i < keys.length - 1; i++) {
    if (c >= keys[i] && c <= keys[i + 1]) {
      const ratio = (c - keys[i]) / (keys[i + 1] - keys[i]);
      return Z_SCORES[keys[i]] + ratio * (Z_SCORES[keys[i + 1]] - Z_SCORES[keys[i]]);
    }
  }
  return c > 99 ? Z_SCORES[99] : Z_SCORES[90];
}

// Calculate sample size using COPC formula
// hpdPct: Historical Proportion Defective as percent (e.g. 25 for 25%, max 50)
// precisionPct: precision as percent (e.g. 5 for 5%)
// confidencePct: degree of confidence as percent (e.g. 95 for 95%)
// populationSize: N — total transaction count
export function calculateSampleSize(populationSize, precisionPct, confidencePct, hpdPct = 50) {
  const N = Number(populationSize) || 0;
  const e = (Number(precisionPct) || 5) / 100;
  const Z = getZScore(Number(confidencePct) || 95);
  // HPD: cap at 50% per COPC guidelines
  let p = (Number(hpdPct) || 50) / 100;
  if (p > 0.5) p = 0.5;

  if (N === 0 || e === 0) return 0;

  const n0 = (Z * Z * p * (1 - p)) / (e * e);

  // Finite population correction
  const n = (n0 * N) / (n0 + N - 1);

  return Math.round(n);
}

// Reverse calculation: compute precision from a known sample size
// Used for large populations (>5000)
export function calculatePrecision(sampleSize, hpdPct, confidencePct) {
  const n = Number(sampleSize) || 0;
  const Z = getZScore(Number(confidencePct) || 95);
  let p = (Number(hpdPct) || 50) / 100;
  if (p > 0.5) p = 0.5;

  if (n === 0) return 0;

  const e = Z * Math.sqrt((p * (1 - p)) / n);
  return Math.round(e * 10000) / 100; // return as percent with 2 decimals
}

// COPC precision guideline based on HPD range
export function getRecommendedPrecision(hpdPct) {
  const h = Number(hpdPct) || 50;
  if (h >= 50) return 5;
  if (h >= 20) return 4;
  if (h >= 10) return 3;
  if (h >= 5) return 1.5;
  return 0.5;
}

export function getMonthYear(date) {
  const d = new Date(date);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return { month: months[d.getMonth()], year: String(d.getFullYear()) };
}

export const CONFIDENCE_LEVELS = [80, 85, 90, 95, 98, 99];
export const PRECISION_OPTIONS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];