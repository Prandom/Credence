import { vi } from 'vitest';

export const mockRedisStore = new Map<string, string>();
export const mockRedisHashes = new Map<string, Map<string, string>>();
export const mockSortedSets = new Map<string, Map<string, number>>();

export const resetMocks = () => {
  mockRedisStore.clear();
  mockRedisHashes.clear();
  mockSortedSets.clear();
};

export const devvitMocks = {
  context: {
    userId: 't2_testuser',
    subredditName: 'play_credence_dev',
  },
  reddit: {
    getCurrentUsername: vi.fn(async () => 'test_user_name'),
    submitCustomPost: vi.fn(async () => ({ id: 'post_123' })),
  },
  redis: {
    get: vi.fn(async (key: string) => {
      return mockRedisStore.get(key) ?? null;
    }),
    set: vi.fn(async (key: string, val: string) => {
      mockRedisStore.set(key, val);
      return 'OK';
    }),
    hSet: vi.fn(async (key: string, values: Record<string, string>) => {
      if (!mockRedisHashes.has(key)) {
        mockRedisHashes.set(key, new Map());
      }
      const hash = mockRedisHashes.get(key)!;
      for (const [k, v] of Object.entries(values)) {
        hash.set(k, v);
      }
      return Object.keys(values).length;
    }),
    hGetAll: vi.fn(async (key: string) => {
      const hash = mockRedisHashes.get(key);
      if (!hash) return {};
      const result: Record<string, string> = {};
      hash.forEach((v, k) => {
        result[k] = v;
      });
      return result;
    }),
    zAdd: vi.fn(async (key: string, ...members: { member: string; score: number }[]) => {
      if (!mockSortedSets.has(key)) {
        mockSortedSets.set(key, new Map());
      }
      const zset = mockSortedSets.get(key)!;
      for (const m of members) {
        zset.set(m.member, m.score);
      }
      return members.length;
    }),
    zScore: vi.fn(async (key: string, member: string) => {
      const zset = mockSortedSets.get(key);
      if (!zset) return null;
      const score = zset.get(member);
      return score !== undefined ? score : null;
    }),
    zRem: vi.fn(async (key: string, members: string[]) => {
      const zset = mockSortedSets.get(key);
      if (!zset) return 0;
      let count = 0;
      for (const m of members) {
        if (zset.delete(m)) count++;
      }
      return count;
    }),
    zRange: vi.fn(async (key: string, min: string | number, max: string | number, options?: { by?: 'score' }) => {
      const zset = mockSortedSets.get(key);
      if (!zset) return [];
      
      let entries = Array.from(zset.entries());
      if (options?.by === 'score') {
        const minVal = min === '-inf' ? -Infinity : Number(min);
        const maxVal = max === '+inf' ? Infinity : Number(max);
        entries = entries.filter(([_, score]) => score >= minVal && score <= maxVal);
      }
      // Sort by score ascending
      entries.sort((a, b) => a[1] - b[1]);
      
      return entries.map(([member, score]) => ({ member, score }));
    }),
  },
};
