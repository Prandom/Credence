import React, { useEffect, useState, useRef } from 'react';
import { NavBar } from './components/NavBar';
import { ConfidenceStars } from './components/ConfidenceStars';
import { LeaderboardTab } from './components/LeaderboardTab';
import { ContributeTab } from './components/ContributeTab';
import { initPhaser, destroyPhaser } from './phaserManager';
import { showToast } from '@devvit/web/client';

import type {
  InitResponse,
  DailyPuzzle,
  UserProfile,
  SubmitRoundResponse,
  FinishGameResponse,
  DailyResultsResponse,
  BinaryDistribution,
  LeaderboardResponse
} from '../shared/api';

const ROUND5_HINTS: Record<string, string> = {
  "Goldfish have a memory span of only three seconds.": "Think about how they remember feed times or navigate structured tanks.",
  "Albert Einstein failed his high school mathematics class.": "He actually mastered differential and integral calculus by age 15.",
  "Sound travels faster in water than in air.": "Sound travels faster through denser media because molecules are closer together.",
  "Bananas grow on trees.": "Bananas are actually giant herbaceous plants, not woody trees.",
  "The Great Wall of China is visible from space with the naked eye.": "It is narrow and made of materials matching the surrounding soil color.",
  "Humans use only ten percent of their brains.": "Neurological imaging shows almost all parts of the brain have some level of activity.",
  "Mount Everest is the closest point on Earth to space.": "Earth's equator bulges outward due to rotation, making equatorial peaks closer to space.",
  "Lightning never strikes the same place twice.": "Empire State Building is struck by lightning about 25 times per year.",
  "The total number of seconds in a year is more than 30 million.": "365 days * 24 hours * 3600 seconds = ?",
  "A coin tossed 10 times has less than a 1% chance of landing heads every single time.": "Calculates to 1 / 2^10 which is 1/1024.",
  "The sum of the first 100 positive integers is 5050.": "Use Gauss's formula: n * (n + 1) / 2.",
  "In a group of 23 people, there is a greater than 50% chance that two share a birthday.": "This is the famous Birthday Paradox, where probability builds up surprisingly fast.",
  "Water boils at a lower temperature at high altitudes.": "Boiling occurs when vapor pressure equals atmospheric pressure. High altitudes have lower atmospheric pressure.",
  "Sound cannot travel through solid steel.": "Steel is dense and highly elastic, which is excellent for conducting sound waves."
};

export function App() {
  // Navigation / screen states
  const [screen, setScreen] = useState<'loading' | 'start' | 'played' | 'round' | 'reveal' | 'results'>('loading');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'contribute'>('leaderboard');
  const [round5SplitData, setRound5SplitData] = useState<BinaryDistribution | null>(null);

  const isMobileDevice = () => {
    return (
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      window.innerWidth < 768 ||
      ('ontouchstart' in window) ||
      navigator.maxTouchPoints > 0
    );
  };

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

  const [guessAttempt, setGuessAttempt] = useState<1 | 2>(1);
  const [guessHint, setGuessHint] = useState<'higher' | 'lower' | 'exact' | null>(null);
  const [clueRevealed, setClueRevealed] = useState(false);
  const [showClueText, setShowClueText] = useState(false);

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
      destroyPhaser();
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
  // Submit actions
  // --------------------------------------------------
  const handleUserFormSubmit = async (e: React.FormEvent) => {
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

      if (guessAttempt === 1) {
        setSubmittingAnswer(true);
        try {
          const res = await fetch('/api/compare-estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roundNum: currentRound,
              guess: estimate
            })
          });
          if (res.ok) {
            const data = await res.json() as { comparison: 'higher' | 'lower' | 'exact' };
            setGuessHint(data.comparison);
            setGuessAttempt(2);
          } else {
            showToast({ text: 'Failed to verify estimate' });
          }
        } catch (err) {
          console.error(err);
          showToast({ text: 'Error checking guess comparison' });
        } finally {
          setSubmittingAnswer(false);
        }
      } else {
        void submitAnswerAction(estimate, stars);
      }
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
          stars: starRating,
          clueRevealed: currentRound === 5 ? clueRevealed : false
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
    if (savingFinalScore) return;
    if (currentRound < 5) {
      // Advance to next round
      setCurrentRound((prev) => prev + 1);
      setGuess('');
      setBinaryGuess(null);
      setStars(3);
      setGuessAttempt(1);
      setGuessHint(null);
      setClueRevealed(false);
      setShowClueText(false);
      setScreen('round');
      startTimer();
    } else {
      // Game ended. Branch: mobile goes straight to results, desktop shows Phaser reveal.
      const mobile = isMobileDevice();
      setScreen(mobile ? 'loading' : 'reveal');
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

        // Store Round 5 binary distribution for inline results display
        const r5data = resultsData?.rounds[4] as BinaryDistribution | undefined;
        if (r5data) setRound5SplitData(r5data);

        setSavingFinalScore(false);

        if (mobile) {
          // Mobile: skip Phaser entirely, go straight to results
          setScreen('results');
        } else {
          // Desktop: play the Phaser reveal sequence (ScoreScene → BellCurveScene)
          void playRevealSequence(finishResult.totalScore, lbData);
        }
      } catch (err) {
        console.error(err);
        showToast({ text: 'Failed to save score. Please try again.' });
        setScreen('results');
      }
    }
  };

  const playRevealSequence = (score: number, lb: LeaderboardResponse | null) => {
    setRevealContinueVisible(false);
    // Only called on desktop — mobile branching is handled in advanceAfterFeedback
    const gameInstance = initPhaser();

    const startFlow = () => {
      gameInstance.scene.stop('Preloader');
      gameInstance.scene.start('ScoreScene', { score });
    };

    if (gameInstance.textures.exists('logo')) {
      startFlow();
    } else {
      gameInstance.events.once('assetsLoaded', startFlow);
    }

    // Remove existing event listeners first to prevent duplicates
    gameInstance.events.off('scoreTallyComplete');
    gameInstance.events.off('curveComplete');

    // Scene 2: transition to BellCurveScene when ScoreScene tally completes
    gameInstance.events.on('scoreTallyComplete', () => {
      const allScores = lb?.entries.map((e) => e.score) || [score];
      if (!allScores.includes(score)) allScores.push(score);

      gameInstance.scene.stop('ScoreScene');
      gameInstance.scene.start('BellCurveScene', {
        guesses: allScores,
        actual: 0,
        userGuess: score,
        percentile: lb?.userRank ? Math.round(100 - (lb.userRank / (lb.totalPlayers || 1)) * 100) : 50
      });
    });

    // Show manual continue button when curve plotting completes
    gameInstance.events.on('curveComplete', () => {
      setRevealContinueVisible(true);
    });
  };

  const handleRevealContinue = () => {
    destroyPhaser();
    setScreen('results');
  };


  // --------------------------------------------------
  // Results view getters and actions
  // --------------------------------------------------
  const getShareText = (): string => {
    if (!profile) return '';
    const todayStr = puzzle?.date || new Date().toISOString().split('T')[0];
    const sign = totalScore >= 0 ? '+' : '';
    
    let ociText = 'Calibrated';
    if (profile.oci > 10) ociText = 'Overconfident';
    else if (profile.oci < -10) ociText = 'Underconfident';

    const roundsStr = [0, 1, 2, 3, 4].map(idx => {
      const q = puzzle?.rounds[idx];
      if (!q) return '';
      let catLabel = '';
      if (q.category === 'math') catLabel = '📐 Math';
      else if (q.category === 'history') catLabel = '📜 Hist';
      else if (q.category === 'science') catLabel = '🧪 Sci';
      else if (q.category === 'geography') catLabel = '🌍 Geog';
      else if (q.category === 'myth_or_fact') catLabel = '⚖️ Myth';

      const accuracyVal = roundAccuracies[idx];
      const accStr = q.type === 'proof_or_bluff' 
        ? (accuracyVal ? '✅' : '❌') 
        : `${Math.round((accuracyVal as number) ?? 0)}%`;

      return `${catLabel}: ${accStr} (⭐${roundStars[idx] || 3})`;
    }).join(' | ');

    const ociSign = profile.oci >= 0 ? '+' : '';

    return `🧠 Credence daily test | ${todayStr}
📊 Total Score: ${sign}${totalScore} / 500
📈 Calibration: ${profile.calibrationScore}% (${profile.tier} ${profile.badge}) | ⚖️ OCI: ${ociSign}${profile.oci} (${ociText})
${roundsStr}
🔥 Streak: ${profile.streak} days
Play on Reddit!`;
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

  const handleDevReset = async () => {
    try {
      const res = await fetch('/api/reset-today', { method: 'POST' });
      if (res.ok) {
        setHasPlayedToday(false);
        setRoundScores([]);
        setRoundStars([]);
        setRoundAccuracies([]);
        setRoundGuesses([]);
        setTotalScore(0);
        setScreen('start');
        showToast({ text: 'Daily play state reset successfully!' });
      } else {
        showToast({ text: 'Failed to reset daily play state.' });
      }
    } catch (err) {
      console.error(err);
      showToast({ text: 'Error calling reset API.' });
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
        
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '20px' }}>
          <button 
            onClick={() => {
              setScreen('round');
              setCurrentRound(1);
              setGuess('');
              setBinaryGuess(null);
              setStars(3);
              setGuessAttempt(1);
              setGuessHint(null);
              setClueRevealed(false);
              setShowClueText(false);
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
    </div>
  );

  const renderPlayed = () => (
    <div className="screen-panel">
      <div className="card status-card">
        <span className="large-icon">✅</span>
        <h2>Already Calibrated Today</h2>
        <p>You have completed today's Credence. Check out your score summary and the global leaderboard below!</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '10px' }}>
          <button onClick={() => setScreen('results')} className="btn btn-primary">
            Go to Results
          </button>
          <button onClick={handleDevReset} className="btn btn-secondary">
            Dev Reset Today
          </button>
        </div>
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

            <button 
              type="button" 
              disabled={savingFinalScore}
              onClick={() => {
                setRoundFeedback(null);
                void advanceAfterFeedback();
              }} 
              className="btn btn-primary btn-large animate-pulse"
              style={{ marginTop: '20px', width: '100%' }}
            >
              {roundFeedback.roundNum === 5 
                ? (isMobileDevice() ? 'View Results Summary →' : 'Show Reveal Sequence →') 
                : 'Continue to Next Round →'}
            </button>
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
                <label htmlFor="guess-input" className="input-label">
                  {guessAttempt === 1 ? 'Your First Estimate (Attempt 1 of 2):' : 'Your Final Estimate (Attempt 2 of 2):'}
                </label>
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
                {guessHint && (
                  <div className="guess-hint-message">
                    Hint: The actual value is <strong>{guessHint === 'higher' ? 'Higher 🔼' : guessHint === 'lower' ? 'Lower 🔽' : 'Exact Match! 🎯'}</strong>
                  </div>
                )}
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
                
                {/* Reveal Clue Block */}
                {!showClueText ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    style={{ marginTop: '16px', fontSize: '12px', padding: '6px 12px' }}
                    onClick={() => {
                      setClueRevealed(true);
                      setShowClueText(true);
                    }}
                  >
                    💡 Reveal Clue (-20 pts)
                  </button>
                ) : (
                  <div className="clue-box">
                    💡 Clue: <em>{ROUND5_HINTS[question.question] || "Look for clues in the statement wording."}</em>
                  </div>
                )}
              </div>
            )}

            {currentRound === 1 && (
              <div className="onboarding-tip">
                💡 Tip: Higher confidence multiplies your score — but wrong answers with high confidence carry harsh penalties!
              </div>
            )}

            {(!isEstimation || guessAttempt === 2) && (
              <ConfidenceStars stars={stars} onChange={setStars} />
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button type="submit" className="btn btn-action btn-large" style={{ flex: 1 }} disabled={submittingAnswer}>
                {submittingAnswer 
                  ? 'Submitting...' 
                  : isEstimation 
                    ? (guessAttempt === 1 ? 'Check Guess 1' : 'Confirm & Submit Final Guess')
                    : 'Confirm & Submit Answer'}
              </button>
              {timeLeft <= 25 && (
                <button
                  type="button"
                  onClick={handleTimeout}
                  className="btn btn-secondary"
                  style={{ flex: '0 0 auto', padding: '0 20px', minWidth: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  disabled={submittingAnswer}
                >
                  Skip
                </button>
              )}
            </div>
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

                  // For Round 5 (myth/fact), show community vote split inline
                  const showSplit = roundNum === 5 && round5SplitData;
                  const splitTotal = showSplit ? Math.max(1, round5SplitData.trueCount + round5SplitData.falseCount) : 0;
                  const splitTruePct = showSplit ? Math.round((round5SplitData.trueCount / splitTotal) * 100) : 0;

                  return (
                    <div key={idx} className="score-row-container">
                      <div className="score-row-item">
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
                      {showSplit && (
                        <div className="score-row-split">
                          Community: {splitTruePct}% True / {100 - splitTruePct}% False
                        </div>
                      )}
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button onClick={handleCopyCard} className="btn btn-secondary">
                  {copyFeedback}
                </button>
                <button onClick={handleDevReset} className="btn btn-danger" style={{ backgroundColor: '#ff3366', borderColor: '#ff3366' }}>
                  Dev Reset Today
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
        {screen === 'reveal' && (
          <div className="screen-panel">
            <div className="reveal-header">
              <h2>{savingFinalScore ? 'Analyzing Performance...' : 'Grand Calibration Reveal'}</h2>
              <p className="reveal-subtitle">
                {savingFinalScore ? 'Calculating rolling profile weights...' : 'Sit back and inspect the community curves!'}
              </p>
            </div>
            
            <div id="game-container" style={{ display: savingFinalScore ? 'none' : 'block' }}></div>
            
            <div className="reveal-overlay-hud">
              <button onClick={handleRevealContinue} className={`btn btn-primary btn-large ${revealContinueVisible ? 'animate-pulse' : ''}`}>
                {revealContinueVisible ? 'Continue to Results Summary' : 'Skip to Results →'}
              </button>
            </div>
          </div>
        )}
        {screen === 'results' && renderResults()}
      </main>
    </div>
  );
}
