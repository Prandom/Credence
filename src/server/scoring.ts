/**
 * Scoring and Calibration calculations for the Calibrate game.
 */

/**
 * Calculates log10 distance accuracy between guess and actual value.
 * Formula: D = |log10(G) - log10(A)|
 * Accuracy = max(0, 100 - 50 * D)
 */
export function calculateEstimationAccuracy(guess: number, actual: number, category?: string): number {
  if (actual <= 0) return 0;
  
  if (category === 'history' || category === 'science') {
    const errorPct = Math.abs(guess - actual) / actual;
    const accuracy = Math.max(0, 100 - 100 * errorPct);
    return parseFloat(accuracy.toFixed(2));
  }
  
  // Clamp guess to prevent Math.log10(0) or negative errors
  const clampedGuess = Math.max(0.000001, guess);
  
  const logGuess = Math.log10(clampedGuess);
  const logActual = Math.log10(actual);
  
  const distance = Math.abs(logGuess - logActual);
  const accuracy = Math.max(0, 100 - 50 * distance);
  
  return parseFloat(accuracy.toFixed(2));
}

/**
 * Calculates the score of a single round based on accuracy, confidence stars, and correctness.
 * Returns an integer score.
 */
export function calculateRoundScore(
  type: 'estimation' | 'proof_or_bluff',
  stars: number, // 1 to 5
  accuracyOrCorrect: number | boolean // accuracy (0-100) for estimation, correct (boolean) for binary
): number {
  const confidenceMultiplier = stars / 5;

  if (type === 'estimation') {
    const accuracy = accuracyOrCorrect as number;
    if (accuracy >= 70) {
      // Close guess: positive score
      return Math.round(accuracy * confidenceMultiplier);
    } else {
      // Far off guess: negative penalty
      return Math.round(-(100 - accuracy) * confidenceMultiplier);
    }
  } else {
    const isCorrect = accuracyOrCorrect as boolean;
    if (isCorrect) {
      return Math.round(100 * confidenceMultiplier);
    } else {
      return Math.round(-100 * confidenceMultiplier);
    }
  }
}

/**
 * Helper to calculate rolling calibration stats.
 * Updates the totals and returns the new calibration score and overconfidence index.
 */
export function updateCalibrationStats(
  currentTotalRounds: number,
  currentAbsDiffSum: number,
  currentDiffSum: number,
  roundType: 'estimation' | 'proof_or_bluff',
  stars: number,
  accuracyOrCorrect: number | boolean
): {
  totalRounds: number;
  absDiffSum: number;
  diffSum: number;
  calibrationScore: number;
  oci: number;
} {
  const totalRounds = currentTotalRounds + 1;
  
  // Confidence C_i: stars * 0.2 (scale to 0.0 -> 1.0)
  const confidence = stars * 0.2;
  
  // Accuracy A_i (scale to 0.0 -> 1.0)
  const accuracyVal = roundType === 'estimation'
    ? (accuracyOrCorrect as number) / 100
    : ((accuracyOrCorrect as boolean) ? 1.0 : 0.0);
  
  const diff = confidence - accuracyVal;
  const absDiff = Math.abs(diff);
  
  const absDiffSum = currentAbsDiffSum + absDiff;
  const diffSum = currentDiffSum + diff;
  
  const calibrationScore = Math.max(0, Math.min(100, Math.round(100 - (absDiffSum / totalRounds) * 100)));
  const oci = Math.max(-100, Math.min(100, Math.round((diffSum / totalRounds) * 100)));
  
  return {
    totalRounds,
    absDiffSum,
    diffSum,
    calibrationScore,
    oci
  };
}

/**
 * Calculates calibration score and OCI on a sliding window of recent round diffs and absolute diffs.
 */
export function calculateSlidingWindowStats(
  recentDiffs: number[],
  recentAbsDiffs: number[]
): { calibrationScore: number; oci: number } {
  const len = Math.max(1, recentDiffs.length);
  const sumAbsDiff = recentAbsDiffs.reduce((sum, d) => sum + d, 0);
  const sumDiff = recentDiffs.reduce((sum, d) => sum + d, 0);

  const calibrationScore = Math.max(0, Math.min(100, Math.round(100 - (sumAbsDiff / len) * 100)));
  const oci = Math.max(-100, Math.min(100, Math.round((sumDiff / len) * 100)));

  return { calibrationScore, oci };
}

/**
 * Maps calibration score to a badge tier.
 */
export function getTierBadge(score: number): { tier: string; badge: string } {
  if (score >= 95) return { tier: 'Perfect Oracle', badge: '💎' };
  if (score >= 90) return { tier: 'Oracle', badge: '🟣' };
  if (score >= 80) return { tier: 'Sharp', badge: '🔵' };
  if (score >= 65) return { tier: 'Calibrated', badge: '🟡' };
  if (score >= 50) return { tier: 'Apprentice', badge: '⚪' };
  return { tier: 'Novice', badge: '🟤' };
}
