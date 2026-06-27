import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import puzzlesData from '../../../content/puzzles.json';
import {
  calculateEstimationAccuracy,
  calculateRoundScore,
  updateCalibrationStats,
  getTierBadge
} from '../scoring';
import type {
  InitResponse,
  DailyPuzzle,
  UserProfile,
  SubmitRoundRequest,
  SubmitRoundResponse,
  FinishGameRequest,
  FinishGameResponse,
  DailyResultsResponse,
  EstimationDistribution,
  BinaryDistribution,
  LeaderboardResponse,
  LeaderboardEntry,
  ContributedQuestion,
  TodayResults
} from '../../shared/api';

type FullQuestion = {
  type: 'estimation' | 'proof_or_bluff';
  question: string;
  answer: number | boolean;
  explanation: string;
};

type FullPuzzle = {
  date: string;
  round1: FullQuestion;
  round2: FullQuestion;
  round3: FullQuestion;
};

const puzzles = puzzlesData as Record<string, FullPuzzle>;

export const api = new Hono();

// Helper to get the current date in YYYY-MM-DD format (UTC)
function getTodayDateStr(): string {
  return new Date().toISOString().split('T')[0] ?? '';
}

// Helper to get yesterday's date in YYYY-MM-DD format (UTC)
function getYesterdayDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0] ?? '';
}

// Helper to fetch user profile or create a default one
async function getUserProfile(userId: string, username: string): Promise<UserProfile> {
  const profileKey = `user:profile:${userId}`;
  const data = await redis.hGetAll(profileKey);
  
  if (!data || Object.keys(data).length === 0) {
    const defaultProfile: UserProfile = {
      username,
      calibrationScore: 80, // Start in Calibrated range (65-79) or close to it
      oci: 0,
      tier: 'Calibrated',
      badge: '🟡',
      streak: 0,
      lastPlayedDate: null,
      totalRoundsPlayed: 0
    };
    return defaultProfile;
  }

  const calibrationScore = data.calibrationScore ? parseInt(data.calibrationScore) : 80;
  const { tier, badge } = getTierBadge(calibrationScore);

  return {
    username: data.username || username,
    calibrationScore,
    oci: data.oci ? parseInt(data.oci) : 0,
    tier,
    badge,
    streak: data.streak ? parseInt(data.streak) : 0,
    lastPlayedDate: data.lastPlayedDate || null,
    totalRoundsPlayed: data.totalRoundsPlayed ? parseInt(data.totalRoundsPlayed) : 0
  };
}

// Helper to fetch or fallback to a puzzle
function getTodayPuzzle(dateStr: string): DailyPuzzle {
  let puzzle = puzzles[dateStr] as FullPuzzle | undefined;
  if (!puzzle) {
    // Fallback to the first puzzle in puzzles.json if today is not pre-authored
    const keys = Object.keys(puzzles);
    const fallbackKey = keys[0] ?? '';
    puzzle = puzzles[fallbackKey] as FullPuzzle;
  }
  
  return {
    date: puzzle.date,
    round1: { type: puzzle.round1.type, question: puzzle.round1.question },
    round2: { type: puzzle.round2.type, question: puzzle.round2.question },
    round3: { type: puzzle.round3.type, question: puzzle.round3.question }
  };
}

// Get the actual answers for today's puzzle (server-only verification)
function getTodayPuzzleFull(dateStr: string): FullPuzzle {
  let puzzle = puzzles[dateStr] as FullPuzzle | undefined;
  if (!puzzle) {
    const keys = Object.keys(puzzles);
    const fallbackKey = keys[0] ?? '';
    puzzle = puzzles[fallbackKey] as FullPuzzle;
  }
  return puzzle;
}

// 1. App Initialization Endpoint
api.get('/init', async (c) => {
  const { userId } = context;
  const username = (await reddit.getCurrentUsername()) || 'anonymous';

  if (!userId) {
    return c.json({ error: 'User ID missing from context' }, 400);
  }

  const today = getTodayDateStr();
  const hasPlayed = (await redis.get(`played:${today}:${userId}`)) === 'true';
  const profile = await getUserProfile(userId, username);

  let todayResults: TodayResults | null = null;
  if (hasPlayed) {
    const resultsData = await redis.hGetAll(`user:today-results:${today}:${userId}`);
    if (resultsData && Object.keys(resultsData).length > 0) {
      try {
        todayResults = {
          scores: JSON.parse(resultsData.scores ?? '[]') as number[],
          stars: JSON.parse(resultsData.stars ?? '[]') as number[],
          accuracies: JSON.parse(resultsData.accuracies ?? '[]') as (number | boolean)[],
          totalScore: parseInt(resultsData.totalScore || '0')
        };
      } catch (err) {
        console.error('Error parsing todayResults from Redis:', err);
      }
    }
  }

  return c.json<InitResponse>({
    username,
    hasPlayedToday: hasPlayed,
    profile,
    todayResults
  });
});

// 2. Fetch Daily Puzzle Questions
api.get('/puzzle', async (c) => {
  const today = getTodayDateStr();
  const puzzle = getTodayPuzzle(today);
  return c.json<DailyPuzzle>(puzzle);
});

// 3. Submit Round Answers & Confidence
api.post('/submit-round', async (c) => {
  const { userId } = context;
  const username = (await reddit.getCurrentUsername()) || 'anonymous';
  
  if (!userId) {
    return c.json({ error: 'User ID missing' }, 400);
  }

  const body = await c.req.json<SubmitRoundRequest>();
  const today = getTodayDateStr();
  const puzzleFull = getTodayPuzzleFull(today);
  
  let roundKey: 'round1' | 'round2' | 'round3';
  if (body.roundNum === 1) roundKey = 'round1';
  else if (body.roundNum === 2) roundKey = 'round2';
  else roundKey = 'round3';

  const roundData = puzzleFull[roundKey];
  const response: SubmitRoundResponse = { roundNum: body.roundNum, score: 0 };

  if (roundData.type === 'estimation') {
    const guessNum = parseFloat(body.guess) || 0;
    const actualNum = roundData.answer as number;
    const accuracy = calculateEstimationAccuracy(guessNum, actualNum);
    const score = calculateRoundScore('estimation', body.stars, accuracy);
    
    response.accuracy = accuracy;
    response.score = score;

    // Save guess in Redis sorted set for distribution curves
    // Member is username, score is the guess
    const guessesKey = `guesses:${today}:${body.roundNum}`;
    await redis.zAdd(guessesKey, { member: username, score: guessNum });
  } else {
    const userVote = body.guess.toLowerCase() === 'true';
    const actualVote = roundData.answer === true;
    const isCorrect = userVote === actualVote;
    const score = calculateRoundScore('proof_or_bluff', body.stars, isCorrect);

    response.isCorrect = isCorrect;
    response.score = score;

    // Save vote and confidence to Redis hash
    // key: votes:{date}:{true|false}, field: userId, value: stars
    const voteKey = `votes:${today}:${userVote ? 'true' : 'false'}`;
    await redis.hSet(voteKey, { [userId]: body.stars.toString() });
  }

  return c.json<SubmitRoundResponse>(response);
});

// 4. Finish Game & Save Scoring Stats
api.post('/finish-game', async (c) => {
  const { userId } = context;
  const username = (await reddit.getCurrentUsername()) || 'anonymous';

  if (!userId) {
    return c.json({ error: 'User ID missing' }, 400);
  }

  const body = await c.req.json<FinishGameRequest>();
  const today = getTodayDateStr();
  const yesterday = getYesterdayDateStr();

  // Fetch current user details
  const profileKey = `user:profile:${userId}`;
  const profileData = await redis.hGetAll(profileKey);

  let currentTotalRounds = profileData.totalRoundsPlayed ? parseInt(profileData.totalRoundsPlayed) : 0;
  let currentAbsDiffSum = profileData.totalAbsDiffSum ? parseFloat(profileData.totalAbsDiffSum) : 0;
  let currentDiffSum = profileData.totalDiffSum ? parseFloat(profileData.totalDiffSum) : 0;
  let streak = profileData.streak ? parseInt(profileData.streak) : 0;
  const lastPlayedDate = profileData.lastPlayedDate || null;

  // Calculate new streak
  if (lastPlayedDate === yesterday) {
    streak += 1;
  } else if (lastPlayedDate === today) {
    // Played twice? (Keep streak the same)
  } else {
    // Streak broken
    streak = 1;
  }

  // Update rolling stats across all 3 rounds
  for (let i = 0; i < 3; i++) {
    const stars = body.stars[i] ?? 3;
    const accuracyOrCorrect = body.accuracies[i] ?? 0;
    const roundType: 'estimation' | 'proof_or_bluff' = i < 2 ? 'estimation' : 'proof_or_bluff';

    const result = updateCalibrationStats(
      currentTotalRounds,
      currentAbsDiffSum,
      currentDiffSum,
      roundType,
      stars,
      accuracyOrCorrect
    );

    currentTotalRounds = result.totalRounds;
    currentAbsDiffSum = result.absDiffSum;
    currentDiffSum = result.diffSum;
  }

  const newCalScore = Math.max(0, Math.min(100, Math.round(100 - (currentAbsDiffSum / currentTotalRounds) * 100)));
  const newOCI = Math.max(-100, Math.min(100, Math.round((currentDiffSum / currentTotalRounds) * 100)));
  
  // Save profile state back to Redis
  const updatedProfileData = {
    username,
    calibrationScore: newCalScore.toString(),
    oci: newOCI.toString(),
    streak: streak.toString(),
    lastPlayedDate: today,
    totalRoundsPlayed: currentTotalRounds.toString(),
    totalAbsDiffSum: currentAbsDiffSum.toString(),
    totalDiffSum: currentDiffSum.toString()
  };

  await redis.hSet(profileKey, updatedProfileData);
  
  const totalScore = body.scores.reduce((sum, s) => sum + s, 0);

  // Save score to daily leaderboard
  const leaderboardKey = `leaderboard:${today}`;
  await redis.zAdd(leaderboardKey, { member: username, score: totalScore });

  // Save today's individual round scores/stars/accuracies
  const todayResultsKey = `user:today-results:${today}:${userId}`;
  await redis.hSet(todayResultsKey, {
    scores: JSON.stringify(body.scores),
    stars: JSON.stringify(body.stars),
    accuracies: JSON.stringify(body.accuracies),
    totalScore: totalScore.toString()
  });

  // Mark played
  await redis.set(`played:${today}:${userId}`, 'true');

  const { tier, badge } = getTierBadge(newCalScore);
  const responseProfile: UserProfile = {
    username,
    calibrationScore: newCalScore,
    oci: newOCI,
    tier,
    badge,
    streak,
    lastPlayedDate: today,
    totalRoundsPlayed: currentTotalRounds
  };

  return c.json<FinishGameResponse>({
    totalScore,
    profile: responseProfile
  });
});

// 5. Get Daily Stats and Distributions
api.get('/results', async (c) => {
  const { userId } = context;
  const username = (await reddit.getCurrentUsername()) || 'anonymous';

  if (!userId) {
    return c.json({ error: 'User ID missing' }, 400);
  }

  const today = getTodayDateStr();
  const puzzle = getTodayPuzzleFull(today);

  // 1. Round 1 and Round 2 Distributions
  const getEstimationDist = async (roundNum: 1 | 2, actual: number): Promise<EstimationDistribution> => {
    const key = `guesses:${today}:${roundNum}`;
    
    // Devvit zRange returns members as array of strings, or ZMember objects if options.by is score.
    // Let's use by: 'score' to get all guess scores
    let range: { member: string; score: number }[] = [];
    try {
      range = (await redis.zRange(key, '-inf', '+inf', { by: 'score' })) as { member: string; score: number }[];
    } catch (e) {
      console.error(`zRange failed for ${key}:`, e);
    }

    const guesses = range.map(item => item.score);
    
    // Find user's guess
    let userGuess = 0;
    try {
      const score = await redis.zScore(key, username);
      if (score !== undefined) userGuess = score;
    } catch (e) {
      /* Ignore user score lookup error */
    }

    // Compute percentile
    let percentile = 50; // Default
    if (guesses.length > 0) {
      // Accuracy comparison - we want percentile based on how close their log-distance is
      const userAccuracy = calculateEstimationAccuracy(userGuess, actual);
      const higherAccuracyCount = guesses.filter(g => calculateEstimationAccuracy(g, actual) < userAccuracy).length;
      percentile = Math.round((higherAccuracyCount / guesses.length) * 100);
    }

    return {
      guesses: guesses.length > 0 ? guesses : [actual],
      actual,
      userGuess,
      percentile
    };
  };

  // 2. Round 3 Binary Distribution
  const getBinaryDist = async (actual: boolean): Promise<BinaryDistribution> => {
    const trueVotes = await redis.hGetAll(`votes:${today}:true`) || {};
    const falseVotes = await redis.hGetAll(`votes:${today}:false`) || {};

    const trueCount = Object.keys(trueVotes).length;
    const falseCount = Object.keys(falseVotes).length;

    const calcConfidenceAvg = (votes: Record<string, string>): number => {
      const keys = Object.keys(votes);
      if (keys.length === 0) return 0;
      const sum = keys.reduce((acc, k) => acc + (parseInt(votes[k] ?? '') || 0), 0);
      return parseFloat((sum / keys.length).toFixed(2));
    };

    const trueConfidenceAvg = calcConfidenceAvg(trueVotes);
    const falseConfidenceAvg = calcConfidenceAvg(falseVotes);

    // Determine user's answer
    const userVotedTrue = trueVotes[userId] !== undefined;

    return {
      trueCount,
      falseCount,
      trueConfidenceAvg,
      falseConfidenceAvg,
      actual,
      userAnswer: userVotedTrue
    };
  };

  const [round1, round2, round3] = await Promise.all([
    getEstimationDist(1, puzzle.round1.answer as number),
    getEstimationDist(2, puzzle.round2.answer as number),
    getBinaryDist(puzzle.round3.answer as boolean)
  ]);

  return c.json<DailyResultsResponse>({
    date: today,
    round1,
    round2,
    round3
  });
});

// 6. Get Daily Leaderboard
api.get('/leaderboard', async (c) => {
  const { userId } = context;
  const username = (await reddit.getCurrentUsername()) || 'anonymous';
  const today = getTodayDateStr();
  const key = `leaderboard:${today}`;

  let range: { member: string; score: number }[] = [];
  try {
    // Get top 20 players. In Devvit, members are returned in sorted objects if using by: 'score'
    range = (await redis.zRange(key, '-inf', '+inf', { by: 'score' })) as { member: string; score: number }[];
  } catch (e) {
    console.error(`zRange failed for leaderboard:`, e);
  }

  // Sort descending by score
  const sorted = range.sort((a, b) => b.score - a.score);

  const entries: LeaderboardEntry[] = sorted.slice(0, 20).map((item, idx) => ({
    username: item.member,
    score: item.score,
    rank: idx + 1
  }));

  // Find user's rank
  let userRank: number | null = null;
  if (userId) {
    const userIndex = sorted.findIndex(item => item.member === username);
    if (userIndex !== -1) {
      userRank = userIndex + 1;
    }
  }

  return c.json<LeaderboardResponse>({
    date: today,
    entries,
    userRank
  });
});

// 7. Question Contribution Endpoints
api.post('/contribute', async (c) => {
  const { userId } = context;
  const username = (await reddit.getCurrentUsername()) || 'anonymous';
  if (!userId) {
    return c.json({ error: 'User ID missing' }, 400);
  }

  const body = await c.req.json<{
    question: string;
    type: 'estimation' | 'proof_or_bluff';
    answer: string;
    explanation: string;
  }>();

  const id = `q_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const questionObj: ContributedQuestion = {
    id,
    question: body.question,
    type: body.type,
    answer: body.answer,
    explanation: body.explanation,
    author: username,
    votes: 0,
    userVoted: null
  };

  await redis.hSet('submissions:list', { [id]: JSON.stringify(questionObj) });
  return c.json({ status: 'success', question: questionObj });
});

api.get('/contribute/list', async (c) => {
  const { userId } = context;
  const list = await redis.hGetAll('submissions:list') || {};
  
  const questions: ContributedQuestion[] = [];

  for (const qId of Object.keys(list)) {
    try {
      const q: ContributedQuestion = JSON.parse(list[qId] ?? '{}');
      
      // Fetch user's vote
      let userVoted: 'up' | 'down' | null = null;
      if (userId) {
        const score = await redis.zScore(`submissions:votes:${qId}`, userId);
        if (score === 1) userVoted = 'up';
        else if (score === -1) userVoted = 'down';
      }

      // Calculate total votes
      let votesRange: { member: string; score: number }[] = [];
      try {
        votesRange = (await redis.zRange(`submissions:votes:${qId}`, '-inf', '+inf', { by: 'score' })) as { member: string; score: number }[];
      } catch (e) {
        /* Ignore submissions votes zRange error */
      }
      
      const totalVotes = votesRange.reduce((acc, v) => acc + (v.score || 0), 0);

      questions.push({
        ...q,
        votes: totalVotes,
        userVoted
      });
    } catch (e) {
      /* Ignore parse error */
    }
  }

  // Sort by highest votes first
  questions.sort((a, b) => b.votes - a.votes);

  return c.json(questions);
});

api.post('/contribute/vote', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json({ error: 'User ID missing' }, 400);
  }

  const body = await c.req.json<{ qId: string; dir: 'up' | 'down' | 'retract' }>();
  const voteKey = `submissions:votes:${body.qId}`;

  if (body.dir === 'retract') {
    await redis.zRem(voteKey, [userId]);
  } else {
    const score = body.dir === 'up' ? 1 : -1;
    await redis.zAdd(voteKey, { member: userId, score });
  }

  return c.json({ status: 'success' });
});
