import { describe, it, expect } from 'vitest';
import {
  calculateEstimationAccuracy,
  calculateRoundScore,
  updateCalibrationStats,
  calculateSlidingWindowStats,
  getTierBadge
} from '../server/scoring';

describe('Scoring Logic calculations', () => {
  describe('calculateEstimationAccuracy', () => {
    it('returns 100 for exact guess', () => {
      expect(calculateEstimationAccuracy(100, 100)).toBe(100);
      expect(calculateEstimationAccuracy(5.5, 5.5)).toBe(100);
    });

    it('returns 50 for guess that is 10 times actual', () => {
      expect(calculateEstimationAccuracy(1000, 100)).toBe(50);
    });

    it('returns 50 for guess that is 1/10th of actual', () => {
      expect(calculateEstimationAccuracy(10, 100)).toBe(50);
    });

    it('returns 0 for guess that is extremely far off', () => {
      expect(calculateEstimationAccuracy(1000000, 10)).toBe(0);
    });

    it('handles negative or zero guesses safely', () => {
      expect(calculateEstimationAccuracy(0, 100)).toBe(0);
      expect(calculateEstimationAccuracy(-5, 100)).toBe(0);
    });

    it('calculates linear accuracy for history and science', () => {
      // actual 1200, guess 1800 => error 600 => errorPct = 50% => accuracy = 50%
      expect(calculateEstimationAccuracy(1800, 1200, 'history')).toBe(50);
      // actual 100, guess 200 => errorPct = 100% => accuracy = 0%
      expect(calculateEstimationAccuracy(200, 100, 'science')).toBe(0);
      // actual 100, guess 150 => errorPct = 50% => accuracy = 50%
      expect(calculateEstimationAccuracy(150, 100, 'science')).toBe(50);
    });
  });

  describe('calculateRoundScore', () => {
    it('calculates positive estimation score for accurate guess', () => {
      expect(calculateRoundScore('estimation', 5, 80)).toBe(80);
      expect(calculateRoundScore('estimation', 3, 80)).toBe(48);
    });

    it('calculates negative penalty for inaccurate estimation guess', () => {
      expect(calculateRoundScore('estimation', 5, 40)).toBe(-60);
      expect(calculateRoundScore('estimation', 2, 40)).toBe(-24);
    });

    it('calculates binary round scores correctly', () => {
      expect(calculateRoundScore('proof_or_bluff', 5, true)).toBe(100);
      expect(calculateRoundScore('proof_or_bluff', 2, true)).toBe(40);
      expect(calculateRoundScore('proof_or_bluff', 5, false)).toBe(-100);
      expect(calculateRoundScore('proof_or_bluff', 3, false)).toBe(-60);
    });
  });

  describe('updateCalibrationStats', () => {
    it('perfect calibration score for matching confidence and accuracy', () => {
      const stats = updateCalibrationStats(0, 0, 0, 'estimation', 5, 100);
      expect(stats.calibrationScore).toBe(100);
      expect(stats.oci).toBe(0);
    });

    it('indicates overconfidence when confidence is higher than accuracy', () => {
      const stats = updateCalibrationStats(0, 0, 0, 'proof_or_bluff', 5, false);
      expect(stats.calibrationScore).toBe(0);
      expect(stats.oci).toBe(100);
    });

    it('indicates underconfidence when confidence is lower than accuracy', () => {
      const stats = updateCalibrationStats(0, 0, 0, 'proof_or_bluff', 1, true);
      expect(stats.calibrationScore).toBe(20);
      expect(stats.oci).toBe(-80);
    });
  });

  describe('getTierBadge', () => {
    it('maps scores to correct badges', () => {
      expect(getTierBadge(98)).toEqual({ tier: 'Perfect Oracle', badge: '💎' });
      expect(getTierBadge(92)).toEqual({ tier: 'Oracle', badge: '🟣' });
      expect(getTierBadge(85)).toEqual({ tier: 'Sharp', badge: '🔵' });
      expect(getTierBadge(70)).toEqual({ tier: 'Calibrated', badge: '🟡' });
      expect(getTierBadge(55)).toEqual({ tier: 'Apprentice', badge: '⚪' });
      expect(getTierBadge(40)).toEqual({ tier: 'Novice', badge: '🟤' });
    });
  });

  describe('calculateSlidingWindowStats', () => {
    it('calculates perfect stats for zero differences', () => {
      const stats = calculateSlidingWindowStats([0, 0, 0], [0, 0, 0]);
      expect(stats.calibrationScore).toBe(100);
      expect(stats.oci).toBe(0);
    });

    it('handles negative differences (underconfident)', () => {
      const stats = calculateSlidingWindowStats([-0.2, -0.4], [0.2, 0.4]);
      expect(stats.calibrationScore).toBe(70);
      expect(stats.oci).toBe(-30);
    });
  });
});
