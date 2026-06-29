import React, { useEffect, useState, useRef } from 'react';
import { NavBar } from './components/NavBar';
import { ConfidenceStars } from './components/ConfidenceStars';
import { LeaderboardTab } from './components/LeaderboardTab';
import { ContributeTab } from './components/ContributeTab';
import { initPhaser, stopAllPhaserScenes } from './phaserManager';
import { showToast } from '@devvit/web/client';

import type {
  InitResponse,
  DailyPuzzle,
  UserProfile,
  SubmitRoundResponse,
  FinishGameResponse,
  DailyResultsResponse,
  LeaderboardResponse
} from '../shared/api';

export function App() {
  // Navigation / screen states
  const [screen, setScreen] = useState<'loading' | 'start' | 'played' | 'round' | 'round5split' | 'reveal' | 'results'>('loading');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'contribute'>('leaderboard');
  const [leaderboardDataState, setLeaderboardDataState] = useState<LeaderboardResponse | null>(null);
  const [splitScreenContinueVisible, setSplitScreenContinueVisible] = useState(false);

  // Backend Caches
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [puzzle, setPuzzle] = useState<DailyPuzzle | null>(null);
  const [, setHasPlayedToday] = useState(false);

  // Active round states
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [guess, setGuess] = useState('');
  const [binaryGuess, setBinaryGuess] = useState<boolean | null>(null);
  const [stars, setStars] = useState(3);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  // Timer states
  const [timeLeft, setTimeLeft] = useState(30);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Round results cache
  const [roundScores, setRoundScores] = useState<number[]>([]);
  const [roundStars, setRoundStars] = useState<number[]>([]);
  const [roundAccuracies, setRoundAccuracies] = useState<(number | boolean)[]>([]);
  const [roundGuesses, setRoundGuesses] = useState<string[]>([]);
  const [totalScore, setTotalScore] = useState(0);

  // Inline feedback card state
  const [roundFeedback, setRoundFeedback] = useState<{
    roundNum: number;
    score: number;
    accuracy?: number | undefined;
    isCorrect?: boolean | undefined;
    guess: string;
    actual: string;
    explanation: string;
    countdown: number;
  } | null>(null);

  // Reveal screen states
  const [revealContinueVisible, setRevealContinueVisible] = useState(false);
  const [savingFinalScore, setSavingFinalScore] = useState(false);

  // Copy button feedback state
  const [copyFeedback, setCopyFeedback] = useState('Copy Score Card');

  // --------------------------------------------------
  // Initialize App
  // --------------------------------------------------
  useEffect(() => {
    let active = true;
    async function initData() {
      try {
        const [res, puzzleRes] = await Promise.all([
          fetch('/api/init'),
          fetch('/api/puzzle')
        ]);
        if (!res.ok) throw new Error('API error');
        const initData = (await res.json()) as InitResponse;
        
        if (active) {
          setProfile(initData.profile);
          setHasPlayedToday(initData.hasPlayedToday);
          
          if (initData.hasPlayedToday && initData.todayResults) {
            const results = initData.todayResults;
            setRoundScores(results.scores);
            setRoundStars(results.stars);
            setRoundAccuracies(results.accuracies);
            setTotalScore(results.totalScore);
            setScreen('results');
          } else if (initData.hasPlayedToday) {
            setScreen('played');
          } else {
            setScreen('start');
          }
        }

        if (puzzleRes.ok && active) {
          const p = (await puzzleRes.json()) as DailyPuzzle;
          setPuzzle(p);
        }
      } catch (err) {
        console.error('Lobby init error:', err);
      }
    }
    void initData();
    return () => {
      active = false;
    };
  }, []);

  // --------------------------------------------------
  // Timer Countdown Logic
  // --------------------------------------------------
  const startTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
    setTimeLeft(30);
    timerIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerIntervalRef.current!);
          timerIntervalRef.current = null;
          // Trigger timeout submission
          handleTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const clearTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const handleTimeout = () => {
    if (!puzzle) return;
    const isBinary = puzzle.rounds[currentRound - 1]?.type === 'proof_or_bluff';
    const autoGuess = isBinary
      ? (binaryGuess === null ? 'true' : binaryGuess.toString())
      : (guess.trim() || '0');
    
    // Auto-submit with 1 star protection
    void submitAnswerAction(autoGuess, 1);
  };

  // --------------------------------------------------
  // Inline feedback countdown effect
  // --------------------------------------------------
  useEffect(() => {
    if (!roundFeedback) return;

    const timer = setInterval(() => {
      setRoundFeedback((prev) => {
        if (!prev) return null;
        if (prev.countdown <= 1) {
          clearInterval(timer);
          void advanceAfterFeedback();
          return null;
        }
        return { ...prev, countdown: prev.countdown - 1 };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [roundFeedback]);

  // --------------------------------------------------
  // Submit actions
  // --------------------------------------------------
  const handleUserFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!puzzle) return;
    const isBinary = puzzle.rounds[currentRound - 1]?.type === 'proof_or_bluff';

    if (isBinary) {
      if (binaryGuess === null) {
        showToast({ text: 'Please select TRUE or FALSE first.' });
        return;
      }
      void submitAnswerAction(binaryGuess.toString(), stars);
    } else {
      const estimate = guess.trim();
      if (!estimate || isNaN(Number(estimate))) {
        showToast({ text: 'Please enter a valid numeric estimate.' });
        return;
      }
      void submitAnswerAction(estimate, stars);
    }
  };

  const submitAnswerAction = async (val: string, starRating: number) => {
    clearTimer();
    setSubmittingAnswer(true);

    try {
      const res = await fetch('/api/submit-round', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundNum: currentRound,
          guess: val,
          stars: starRating
        })
      });

      if (!res.ok) throw new Error();

      const submitResult = (await res.json()) as SubmitRoundResponse;
      const roundIdx = currentRound - 1;
      const question = puzzle!.rounds[roundIdx]!;

      // Update cached values
      const updatedScores = [...roundScores];
      updatedScores[roundIdx] = submitResult.score;
      setRoundScores(updatedScores);

      const updatedStars = [...roundStars];
      updatedStars[roundIdx] = starRating;
      setRoundStars(updatedStars);

      const updatedAcc = [...roundAccuracies];
      updatedAcc[roundIdx] = question.type === 'proof_or_bluff'
        ? (submitResult.isCorrect ?? false)
        : (submitResult.accuracy ?? 0);
      setRoundAccuracies(updatedAcc);

      const updatedGuesses = [...roundGuesses];
      updatedGuesses[roundIdx] = val;
      setRoundGuesses(updatedGuesses);

      // Display inline React feedback card
      setRoundFeedback({
        roundNum: currentRound,
        score: submitResult.score,
        accuracy: submitResult.accuracy,
        isCorrect: submitResult.isCorrect,
        guess: question.type === 'proof_or_bluff' ? (val === 'true' ? 'TRUE' : 'FALSE') : val,
        actual: question.type === 'proof_or_bluff' ? (submitResult.answer === true ? 'TRUE' : 'FALSE') : (submitResult.answer?.toString() ?? ''),
        explanation: submitResult.explanation || '',
        countdown: 5
      });
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to submit answer. Retrying round timer.' });
      startTimer();
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const advanceAfterFeedback = async () => {
    if (currentRound < 5) {
      // Advance to next round
      setCurrentRound((prev) => prev + 1);
      setGuess('');
      setBinaryGuess(null);
      setStars(3);
      setScreen('round');
      startTimer();
    } else {
      // Game ended. Transition to intermediate SplitBarScene screen
      setScreen('round5split');
      setSavingFinalScore(true);
      
      try {
        const finalScores = [...roundScores];
        const finalStars = [...roundStars];
        const finalAccs = [...roundAccuracies];

        const res = await fetch('/api/finish-game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scores: finalScores,
            stars: finalStars,
            accuracies: finalAccs
          })
        });

        if (!res.ok) throw new Error('Save score failed');

        const finishResult = (await res.json()) as FinishGameResponse;
        
        // Update caches
        setProfile(finishResult.profile);
        setTotalScore(finishResult.totalScore);
        setHasPlayedToday(true);

        // Fetch daily distributions & leaderboard concurrently
        const [resultsRes, lbRes] = await Promise.all([
          fetch('/api/results'),
          fetch('/api/leaderboard')
        ]);
        const resultsData = resultsRes.ok ? (await resultsRes.json()) as DailyResultsResponse : null;
        const lbData = lbRes.ok ? (await lbRes.json()) as LeaderboardResponse : null;

        setLeaderboardDataState(lbData);
        setSavingFinalScore(false);

        // Play intermediate SplitBarScene right after round 5 ends
        void playSplitBarSequence(resultsData);
      } catch (err) {
        console.error(err);
        showToast({ text: 'Failed to save score. Please try again.' });
        setScreen('results');
      }
    }
  };

  const playSplitBarSequence = (results: DailyResultsResponse | null) => {
    setSplitScreenContinueVisible(false);
    const gameInstance = initPhaser();
    const binaryDist = results?.rounds[4] || {
      trueCount: 50,
      falseCount: 50,
      trueConfidenceAvg: 3,
      falseConfidenceAvg: 3,
      actual: true,
      userAnswer: true
    };
    gameInstance.scene.start('SplitBarScene', binaryDist);
    
    // Allow continue to final grand reveal after 5 seconds
    setTimeout(() => {
      setSplitScreenContinueVisible(true);
    }, 5000);
  };

  const handleSplitContinue = () => {
    stopAllPhaserScenes();
    setScreen('reveal');
    void playRevealSequence(totalScore, leaderboardDataState);
  };

  const playRevealSequence = (score: number, lb: LeaderboardResponse | null) => {
    setRevealContinueVisible(false);
    const gameInstance = initPhaser();

    // Scene 1: Start ScoreScene to roll up final total score
    gameInstance.scene.start('ScoreScene', { score });

    // Scene 2: Wait 4.5 seconds, then transition to BellCurveScene
    setTimeout(() => {
      const allScores = lb?.entries.map((e) => e.score) || [score];
      if (!allScores.includes(score)) allScores.push(score);

      gameInstance.scene.stop('ScoreScene');
      gameInstance.scene.start('BellCurveScene', {
        guesses: allScores,
        actual: 0,
        userGuess: score,
        percentile: lb?.userRank ? Math.round(100 - (lb.userRank / (lb.entries.length || 1)) * 100) : 50
      });
    }, 4500);

    // After 9 seconds, show the continue button to let player view results board
    setTimeout(() => {
      setRevealContinueVisible(true);
    }, 9000);
  };

  const handleRevealContinue = () => {
    stopAllPhaserScenes();
    setScreen('results');
  };

  const handleResetSession = async () => {
    try {
      const res = await fetch('/api/reset-today', { method: 'POST' });
      if (!res.ok) throw new Error();
      showToast({ text: "Session reset. Let's play again!" });
      
      // Reset all client state
      setGuess('');
      setBinaryGuess(null);
      setStars(3);
      setRoundScores([]);
      setRoundStars([]);
      setRoundAccuracies([]);
      setRoundGuesses([]);
      setTotalScore(0);
      setLeaderboardDataState(null);
      setRevealContinueVisible(false);
      setSplitScreenContinueVisible(false);
      setHasPlayedToday(false);
      
      // Go to start screen
      setScreen('start');
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to reset session.' });
    }
  };

  // --------------------------------------------------
  // Results view getters and actions
  // --------------------------------------------------
  const getShareText = (): string => {
    if (!profile) return '';
    const todayStr = puzzle?.date || new Date().toISOString().split('T')[0];
    const r1 = Math.round(roundAccuracies[0] as number);
    const r2 = Math.round(roundAccuracies[1] as number);
    const r3 = Math.round(roundAccuracies[2] as number);
    const r4 = Math.round(roundAccuracies[3] as number);
    const r5 = roundAccuracies[4] ? '✅' : '❌';
    const sign = totalScore >= 0 ? '+' : '';
    
    let ociText = 'Calibrated';
    if (profile.oci > 10) ociText = 'Overconfident';
    else if (profile.oci < -10) ociText = 'Underconfident';

    return `🧠 Credence daily test | ${todayStr}
📊 Total Score: ${sign}${totalScore} / 500

📐 R1 Math: ${r1}% accuracy (⭐${roundStars[0]})
📜 R2 History: ${r2}% accuracy (⭐${roundStars[1]})
🧪 R3 Science: ${r3}% accuracy (⭐${roundStars[2]})
🌍 R4 Geography: ${r4}% accuracy (⭐${roundStars[3]})
⚖️ R5 Myth/Fact: ${r5} (⭐${roundStars[4]})

📈 Calibration Score: ${profile.calibrationScore}% (${profile.tier} ${profile.badge})
⚖️ Overconfidence Index: ${profile.oci >= 0 ? '+' : ''}${profile.oci} (${ociText})
🔥 Streak: ${profile.streak} days

How well do YOU know what you know? Play on Reddit!`;
  };

  const handleCopyCard = async () => {
    try {
      await navigator.clipboard.writeText(getShareText());
      setCopyFeedback('Copied to Clipboard! ✓');
      setTimeout(() => setCopyFeedback('Copy Score Card'), 2000);
      showToast({ text: 'Score card copied to clipboard!' });
    } catch (err) {
      showToast({ text: 'Copying failed. Please copy text manually.' });
    }
  };

  // --------------------------------------------------
  // Subcomponents / Screen Renderers
  // --------------------------------------------------
  const renderLoading = () => (
    <div className="screen-panel">
      <div className="card status-card">
        <span className="large-icon">🔄</span>
        <h2>Loading Credence...</h2>
        <p>Connecting to developer portal and fetching assets.</p>
      </div>
    </div>
  );

  const renderStart = () => (
    <div className="screen-panel">
      <div className="hero-section">
        <h1 className="hero-title">How well do you know what you know?</h1>
        <p className="hero-subtitle">
          Welcome to <span className="highlight-text">Credence</span>, the daily competitive multi-subject intuition game. 
          Answer questions across Math, History, Science, Geography, and Myth/Fact, and rate your confidence.
        </p>
      </div>
      <div className="card start-card">
        <h2 className="card-title">Daily Test: <span id="start-date-str">{puzzle?.date || '--'}</span></h2>
        <div className="rules-preview">
          <div className="rule-item">
            <span className="rule-num">1</span>
            <div>
              <h3>4 Estimation Rounds</h3>
              <p>Math, History, Science, Geography. Points scale based on log-distance accuracy.</p>
            </div>
          </div>
          <div className="rule-item">
            <span className="rule-num">2</span>
            <div>
              <h3>1 Myth or Fact Round</h3>
              <p>Decide whether a statements-based fact is True or False.</p>
            </div>
          </div>
          <div className="rule-item">
            <span className="rule-num">3</span>
            <div>
              <h3>Set Confidence Stars</h3>
              <p>Bet ⭐ to ⭐⭐⭐⭐⭐. Wrong/Far Off guesses penalize your score based on your bet!</p>
            </div>
          </div>
        </div>
        
        <button 
          onClick={() => {
            setScreen('round');
            setCurrentRound(1);
            setGuess('');
            setBinaryGuess(null);
            setStars(3);
            setRoundScores([]);
            setRoundStars([]);
            setRoundAccuracies([]);
            setRoundGuesses([]);
            startTimer();
          }} 
          className="btn btn-primary btn-large"
        >
          Begin Calibration
        </button>
      </div>
    </div>
  );

  const renderPlayed = () => (
    <div className="screen-panel">
      <div className="card status-card">
        <span className="large-icon">✅</span>
        <h2>Already Calibrated Today</h2>
        <p>You have completed today's Credence. Check out your score summary and the global leaderboard below!</p>
        <button onClick={() => setScreen('results')} className="btn btn-primary">
          Go to Results
        </button>
      </div>
    </div>
  );

  const renderRound = () => {
    if (!puzzle) return null;
    const roundIdx = currentRound - 1;
    const question = puzzle.rounds[roundIdx];
    if (!question) return null;
    const isEstimation = question.type === 'estimation';
    const timerProgressPct = (timeLeft / 30) * 100;
    
    // Timer colors
    let timerColor = 'var(--color-success)';
    if (timeLeft <= 5) timerColor = 'var(--color-error)';
    else if (timeLeft <= 10) timerColor = 'var(--color-amber)';

    // Inline feedback overlay card
    if (roundFeedback) {
      const isPos = roundFeedback.score >= 0;
      return (
        <div className="screen-panel">
          <div className="card feedback-card animate-pop">
            <div className="feedback-badge-container">
              <span className={`feedback-icon ${isPos ? 'pos' : 'neg'}`}>
                {question.type === 'proof_or_bluff'
                  ? (roundFeedback.isCorrect ? '✅' : '❌')
                  : (roundFeedback.score > 0 ? '🎯' : '⚠️')}
              </span>
            </div>
            
            <h2 className="feedback-title">
              {question.type === 'proof_or_bluff'
                ? (roundFeedback.isCorrect ? 'Correct!' : 'Wrong Answer')
                : (roundFeedback.score > 0 ? 'Accurate Guess!' : 'Way Off!')}
            </h2>

            <div className="feedback-details-grid">
              <div className="detail-box">
                <span className="detail-lbl">Your Guess</span>
                <span className="detail-val">{roundFeedback.guess}</span>
              </div>
              <div className="detail-box">
                <span className="detail-lbl">Correct Answer</span>
                <span className="detail-val">{roundFeedback.actual}</span>
              </div>
            </div>

            <div className="feedback-score-bar">
              <span className="score-lbl">ROUND SCORE</span>
              <span className={`score-val ${isPos ? 'pos' : 'neg'}`}>
                {isPos ? `+${roundFeedback.score}` : roundFeedback.score} pts
              </span>
            </div>

            <div className="feedback-explanation">
              <strong>Explanation:</strong>
              <p>{roundFeedback.explanation}</p>
            </div>

            <div className="feedback-countdown-bar">
              {roundFeedback.roundNum === 5 ? 'Results in' : 'Next round starts in'} <strong>{roundFeedback.countdown}s</strong>...
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="screen-panel">
        <div className="round-header">
          <div className="round-badge">
            Round {currentRound} of 5: <span className="cat-highlight">{question.category.toUpperCase()}</span>
          </div>
          <div className="timer-display">
            <span className="timer-text">Timer:</span>
            <div className="timer-bar-container">
              <div id="timer-bar" style={{ width: `${timerProgressPct}%`, backgroundColor: timerColor }}></div>
            </div>
            <span className="timer-sec">{timeLeft}s</span>
          </div>
        </div>

        <div className="card question-card">
          <p className="question-body">{question.question}</p>

          <form onSubmit={handleUserFormSubmit}>
            {isEstimation ? (
              <div className="input-mode-container">
                <label htmlFor="guess-input" className="input-label">Your Estimate:</label>
                <input
                  type="number"
                  step="any"
                  id="guess-input"
                  className="text-input"
                  placeholder="Type your number estimate..."
                  value={guess}
                  onChange={(e) => setGuess(e.target.value)}
                  autoComplete="off"
                  autoFocus
                  required
                />
              </div>
            ) : (
              <div className="input-mode-container">
                <span className="input-label">Select Truth Value:</span>
                <div className="binary-btn-group">
                  <button
                    type="button"
                    className={`binary-btn btn-true ${binaryGuess === true ? 'active' : ''}`}
                    onClick={() => setBinaryGuess(true)}
                  >
                    <span className="btn-icon">✔️</span> TRUE
                  </button>
                  <button
                    type="button"
                    className={`binary-btn btn-false ${binaryGuess === false ? 'active' : ''}`}
                    onClick={() => setBinaryGuess(false)}
                  >
                    <span className="btn-icon">❌</span> FALSE
                  </button>
                </div>
              </div>
            )}

            <ConfidenceStars stars={stars} onChange={setStars} />

            <button type="submit" className="btn btn-action btn-large" disabled={submittingAnswer}>
              {submittingAnswer ? 'Submitting Answer...' : 'Confirm & Submit Answer'}
            </button>
          </form>
        </div>
      </div>
    );
  };



  const renderResults = () => {
    if (!profile) return null;
    let ociText = 'Calibrated';
    let personalityTip = 'Your confidence matches your knowledge base well.';
    if (profile.oci > 10) {
      ociText = 'Overconfident';
      personalityTip = 'You are frequently more confident than your accuracy warrants. Try lowering stars on uncertain questions!';
    } else if (profile.oci < -10) {
      ociText = 'Underconfident';
      personalityTip = 'You are better than you think! Try betting higher stars on questions where you have a good hunch.';
    }

    return (
      <div className="screen-panel">
        <div className="results-layout">
          {/* Left Side: Summary & Profile */}
          <div className="results-left">
            <div className="card scores-summary-card">
              <h2>Quiz Summary</h2>
              <div className="final-score-display">
                <span className="total-score-lbl">TOTAL SCORE</span>
                <span className="total-score-val">
                  {totalScore >= 0 ? `+${totalScore}` : totalScore}
                </span>
              </div>
              <div className="scores-list">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const roundNum = idx + 1;
                  const categoryName = puzzle?.rounds[idx]?.category || '';
                  const isEst = puzzle?.rounds[idx]?.type === 'estimation';
                  const sc = roundScores[idx] ?? 0;
                  const st = roundStars[idx] ?? 3;
                  const acc = roundAccuracies[idx];
                  
                  const isPos = sc >= 0;
                  const scoreClass = isPos ? 'pos' : 'neg';
                  const scoreStr = isPos ? `+${sc}` : sc.toString();
                  const accuracyStr = isEst 
                    ? `Accuracy: ${Math.round((acc as number) ?? 0)}%` 
                    : (acc ? 'Correct' : 'Incorrect');

                  return (
                    <div key={idx} className="score-row-item">
                      <div className="score-row-label">
                        Round {roundNum} ({categoryName.toUpperCase()})
                      </div>
                      <div className="score-row-detail">
                        <span className="score-row-stars">
                          {'★'.repeat(st)}{'☆'.repeat(5 - st)}
                        </span>
                        <span className="score-row-accuracy">{accuracyStr}</span>
                        <span className={`score-row-pts ${scoreClass}`}>{scoreStr} pts</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card profile-card">
              <h2>Calibration Profile</h2>
              <p className="profile-desc">Updated based on your historical answers.</p>
              <div className="profile-stats-grid">
                <div className="stat-card">
                  <span className="stat-label">Calibration Score</span>
                  <span className="stat-number">{profile.calibrationScore}%</span>
                  <span className="stat-sub">{profile.tier}</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Overconfidence</span>
                  <span className="stat-number">
                    {profile.oci >= 0 ? `+${profile.oci}` : profile.oci}
                  </span>
                  <span className="stat-sub">{ociText}</span>
                </div>
              </div>
              <div className="tier-progress-container">
                <div className="tier-header">
                  <span>Badge Tier: <strong>{profile.tier}</strong></span>
                  <span className="badge-large">{profile.badge}</span>
                </div>
                <p className="profile-footer-tip">{personalityTip}</p>
              </div>
            </div>

            <div className="card share-card">
              <h2>Share Result</h2>
              <p>Paste your Credence score card in the comments to challenge other players!</p>
              <textarea
                className="share-textarea"
                value={getShareText()}
                readOnly
              />
              <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
                <button onClick={handleCopyCard} className="btn btn-secondary" style={{ flex: 1 }}>
                  {copyFeedback}
                </button>
                <button onClick={handleResetSession} className="btn btn-secondary" style={{ flex: 1, borderColor: 'var(--color-error)' }}>
                  🔄 Retest Today
                </button>
              </div>
            </div>
          </div>

          {/* Right Side: Tab switcher */}
          <div className="results-right">
            <div className="tabs-header">
              <button
                className={`tab-btn ${activeTab === 'leaderboard' ? 'active' : ''}`}
                onClick={() => setActiveTab('leaderboard')}
              >
                🏆 Leaderboard
              </button>
              <button
                className={`tab-btn ${activeTab === 'contribute' ? 'active' : ''}`}
                onClick={() => setActiveTab('contribute')}
              >
                💡 Contributions
              </button>
            </div>

            {activeTab === 'leaderboard' ? (
              <LeaderboardTab currentUsername={profile.username} />
            ) : (
              <ContributeTab />
            )}
          </div>
        </div>
      </div>
    );
  };

  // --------------------------------------------------
  // Main Renderer
  // --------------------------------------------------
  return (
    <div id="app">
      <NavBar profile={profile} />
      <main className="main-content">
        {screen === 'loading' && renderLoading()}
        {screen === 'start' && renderStart()}
        {screen === 'played' && renderPlayed()}
        {screen === 'round' && renderRound()}
        {(screen === 'round5split' || screen === 'reveal') && (
          <div className="screen-panel">
            <div className="reveal-header">
              <h2>{screen === 'round5split' ? 'Round 5: Community Vote Split' : (savingFinalScore ? 'Analyzing Performance...' : 'Grand Calibration Reveal')}</h2>
              <p className="reveal-subtitle">
                {screen === 'round5split' 
                  ? (savingFinalScore ? 'Saving final score...' : 'See how the community voted on the Myth/Fact statement!') 
                  : (savingFinalScore ? 'Calculating rolling profile weights...' : 'Sit back and inspect the community curves!')}
              </p>
            </div>
            
            {/* Phaser Canvas container - kept mounted continuously */}
            <div id="game-container" style={{ display: savingFinalScore ? 'none' : 'block' }}></div>
            
            <div className="reveal-overlay-hud">
              {screen === 'round5split' && splitScreenContinueVisible && (
                <button onClick={handleSplitContinue} className="btn btn-primary btn-large animate-pulse">
                  Continue to Grand Calibration Reveal
                </button>
              )}
              {screen === 'reveal' && revealContinueVisible && (
                <button onClick={handleRevealContinue} className="btn btn-primary btn-large animate-pulse">
                  Continue to Results Summary
                </button>
              )}
            </div>
          </div>
        )}
        {screen === 'results' && renderResults()}
      </main>
    </div>
  );
}
