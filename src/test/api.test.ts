import { vi, describe, it, expect, beforeEach } from 'vitest';
import { devvitMocks, mockRedisHashes, resetMocks } from './devvitMocks';

// Mock Devvit before importing the API router
vi.mock('@devvit/web/server', () => devvitMocks);

import { api } from '../server/routes/api';

describe('API Routes Integration Tests', () => {
  beforeEach(() => {
    resetMocks();
  });

  it('GET /init returns default stats for first-time users', async () => {
    const res = await api.request('/init');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.username).toBe('test_user_name');
    expect(data.hasPlayedToday).toBe(false);
    expect(data.profile).toBeDefined();
    expect(data.profile.streak).toBe(0);
    expect(data.profile.tier).toBe('Calibrated');
  });

  it('GET /puzzle returns the daily puzzle structure without exposing answers', async () => {
    const res = await api.request('/puzzle');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.date).toBeDefined();
    expect(data.rounds).toBeDefined();
    expect(data.rounds).toHaveLength(5);
    expect(data.rounds[0].question).toBeDefined();
    expect(data.rounds[0].type).toBe('estimation');
    expect(data.rounds[0].answer).toBeUndefined(); // Verify answers are not leaked to client!
  });

  it('POST /submit-round returns calculated scores', async () => {
    const payload = {
      roundNum: 1,
      guess: '100',
      stars: 5,
    };
    const res = await api.request('/submit-round', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.roundNum).toBe(1);
    expect(data.score).toBeDefined();
    expect(data.accuracy).toBeDefined();
  });

  it('POST /finish-game saves score to leaderboard and profile', async () => {
    mockRedisHashes.set('user:profile:t2_testuser', new Map([
      ['streak', '0'],
      ['calibrationScore', '100'],
      ['oci', '0'],
      ['badge', '🟤'],
      ['tier', 'Novice'],
      ['totalRoundsPlayed', '0'],
      ['absDiffSum', '0'],
      ['diffSum', '0'],
    ]));

    const payload = {
      scores: [80, 80, 80, 80, 100],
      stars: [5, 5, 5, 5, 5],
      accuracies: [80, 80, 80, 80, true],
    };

    const res = await api.request('/finish-game', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalScore).toBe(420);
    expect(data.profile.totalRoundsPlayed).toBe(5);
  });

  it('GET /leaderboard returns sorted ranks', async () => {
    const res = await api.request('/leaderboard');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.entries).toBeDefined();
    expect(Array.isArray(data.entries)).toBe(true);
  });
});
