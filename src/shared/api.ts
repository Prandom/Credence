export type RoundType = 'estimation' | 'proof_or_bluff';

export type QuestionCategory = 'math' | 'history' | 'science' | 'geography' | 'myth_or_fact';

export type Question = {
  type: RoundType;
  question: string;
  category: QuestionCategory;
  answer?: number | boolean;
  explanation?: string;
};

export type DailyPuzzle = {
  date: string;
  rounds: Question[];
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
  communityStats: {
    playersToday: number;
    avgScore: number;
  };
};

export type SubmitRoundRequest = {
  roundNum: number; // 1 to 5
  guess: string; // number string or 'true'/'false'
  stars: number; // 1-5
  clueRevealed?: boolean;
};

export type SubmitRoundResponse = {
  roundNum: number;
  score: number;
  accuracy?: number; // for estimation
  isCorrect?: boolean; // for proof_or_bluff
  answer?: number | boolean;
  explanation?: string;
};

export type FinishGameRequest = {
  scores: number[]; // scores for rounds 1-5
  stars: number[]; // stars for rounds 1-5
  accuracies: (number | boolean)[]; // accuracy/correct flags for rounds 1-5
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
  rounds: (EstimationDistribution | BinaryDistribution)[];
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
  totalPlayers: number;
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
