export type RoundType = 'estimation' | 'proof_or_bluff';

export type Question = {
  type: RoundType;
  question: string;
};

export type DailyPuzzle = {
  date: string;
  round1: Question;
  round2: Question;
  round3: Question;
};

export type UserProfile = {
  username: string;
  calibrationScore: number;
  oci: number;
  tier: string;
  badge: string;
  streak: number;
  lastPlayedDate: string | null;
  totalRoundsPlayed: number;
};

export type TodayResults = {
  scores: number[];
  stars: number[];
  accuracies: (number | boolean)[];
  totalScore: number;
};

export type InitResponse = {
  username: string;
  hasPlayedToday: boolean;
  profile: UserProfile;
  todayResults?: TodayResults | null;
};

export type SubmitRoundRequest = {
  roundNum: 1 | 2 | 3;
  guess: string; // number string or 'true'/'false'
  stars: number; // 1-5
};

export type SubmitRoundResponse = {
  roundNum: 1 | 2 | 3;
  score: number;
  accuracy?: number; // for estimation
  isCorrect?: boolean; // for proof_or_bluff
};

export type FinishGameRequest = {
  scores: [number, number, number]; // scores for round 1, 2, 3
  stars: [number, number, number]; // stars for round 1, 2, 3
  accuracies: [number, number, boolean]; // accuracy/correct flags for round 1, 2, 3
};

export type FinishGameResponse = {
  totalScore: number;
  profile: UserProfile;
};

export type EstimationDistribution = {
  guesses: number[];
  actual: number;
  userGuess: number;
  percentile: number;
};

export type BinaryDistribution = {
  trueCount: number;
  falseCount: number;
  trueConfidenceAvg: number;
  falseConfidenceAvg: number;
  actual: boolean;
  userAnswer: boolean;
};

export type DailyResultsResponse = {
  date: string;
  round1: EstimationDistribution;
  round2: EstimationDistribution;
  round3: BinaryDistribution;
};

export type LeaderboardEntry = {
  username: string;
  score: number;
  rank: number;
};

export type LeaderboardResponse = {
  date: string;
  entries: LeaderboardEntry[];
  userRank: number | null;
};

export type ContributedQuestion = {
  id: string;
  question: string;
  type: RoundType;
  answer: string;
  explanation: string;
  author: string;
  votes: number;
  userVoted: 'up' | 'down' | null;
};
