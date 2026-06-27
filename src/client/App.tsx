import React, { useEffect, useState, useRef } from 'react';
import { NavBar } from './components/NavBar';
import { ConfidenceStars } from './components/ConfidenceStars';
import { LeaderboardTab } from './components/LeaderboardTab';
import { ContributeTab } from './components/ContributeTab';
import { initPhaser, stopAllPhaserScenes } from './phaserManager';

import type {
  InitResponse,
  DailyPuzzle,
  UserProfile,
  SubmitRoundResponse,
  FinishGameResponse,
  DailyResultsResponse
} from '../shared/api';

export function App() {
  // Navigation / screen states
  const [screen, setScreen] = useState<'loading' | 'start' | 'played' | 'round' | 'reveal' | 'results'>('loading');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'contribute'>('leaderboard');

  // Backend Caches
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [puzzle, setPuzzle] = useState<DailyPuzzle | null>(null);
  const [, setHasPlayedToday] = useState(false);

  // Active round states
  const [currentRound, setCurrentRound] = useState<1 | 2 | 3>(1);
  const [guess, setGuess] = useState('');
  const [binaryGuess, setBinaryGuess] = useState<boolean | null>(null);
  const [stars, setStars] = useState(3);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  // Timer states
  const [timeLeft, setTimeLeft] = useState(30);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Round results cache
  const [roundScores, setRoundScores] = useState<[number, number, number]>([0, 0, 0]);
  const [roundStars, setRoundStars] = useState<[number, number, number]>([3, 3, 3]);
  const [roundAccuracies, setRoundAccuracies] = useState<[number, number, boolean]>([0, 0, false]);
  const [roundGuesses, setRoundGuesses] = useState<[string, string, string]>(['', '', '']);
  const [totalScore, setTotalScore] = useState(0);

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
        const res = await fetch('/api/init');
        if (!res.ok) throw new Error('API error');
        const initData = (await res.json()) as InitResponse;
        
        if (active) {
          setProfile(initData.profile);
          setHasPlayedToday(initData.hasPlayedToday);
          
          if (initData.hasPlayedToday && initData.todayResults) {
            const results = initData.todayResults;
            setRoundScores(results.scores as [number, number, number]);
            setRoundStars(results.stars as [number, number, number]);
            setRoundAccuracies(results.accuracies as [number, number, boolean]);
            setTotalScore(results.totalScore);
            setScreen('results');
          } else if (initData.hasPlayedToday) {
            setScreen('played');
          } else {
            setScreen('start');
          }
        }

        // Fetch puzzle configuration
        const puzzleRes = await fetch('/api/puzzle');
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
    // Determine fallback guess
    const autoGuess = currentRound === 3
      ? (binaryGuess === null ? 'true' : binaryGuess.toString())
      : (guess.trim() || '0');
    
    // Auto-submit with 1 star protection
    void submitAnswerAction(autoGuess, 1);
  };

  // --------------------------------------------------
  // Submit actions
  // --------------------------------------------------
  const handleUserFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentRound === 3) {
      if (binaryGuess === null) {
        alert('Please select TRUE or FALSE first.');
        return;
      }
      void submitAnswerAction(binaryGuess.toString(), stars);
    } else {
      const estimate = guess.trim();
      if (!estimate || isNaN(Number(estimate))) {
        // Show validation or alert
        alert('Please enter a valid numeric estimate.');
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

      // Update cached values
      const updatedScores = [...roundScores] as [number, number, number];
      updatedScores[currentRound - 1] = submitResult.score;
      setRoundScores(updatedScores);

      const updatedStars = [...roundStars] as [number, number, number];
      updatedStars[currentRound - 1] = starRating;
      setRoundStars(updatedStars);

      const updatedAcc = [...roundAccuracies] as [number, number, boolean];
      updatedAcc[currentRound - 1] = currentRound === 3
        ? (submitResult.isCorrect ?? false)
        : (submitResult.accuracy ?? 0);
      setRoundAccuracies(updatedAcc);

      const updatedGuesses = [...roundGuesses] as [string, string, string];
      updatedGuesses[currentRound - 1] = val;
      setRoundGuesses(updatedGuesses);

      // Transition to Reveal page and play Phaser
      await triggerReveal(currentRound, submitResult);
    } catch (err) {
      console.error(err);
      alert('Failed to submit answer. Retrying round timer.');
      startTimer();
    } finally {
      setSubmittingAnswer(false);
    }
  };

  // --------------------------------------------------
  // Phaser Reveal Screen triggers
  // --------------------------------------------------
  const triggerReveal = async (roundNum: 1 | 2 | 3, _result: SubmitRoundResponse) => {
    setRevealContinueVisible(false);
    setScreen('reveal');

    try {
      const res = await fetch('/api/results');
      if (!res.ok) throw new Error();
      const resultsData = (await res.json()) as DailyResultsResponse;

      // Determine which distribution to pass to Phaser
      const distribution = roundNum === 3 
        ? resultsData.round3 
        : (roundNum === 1 ? resultsData.round1 : resultsData.round2);
      
      // Mount Phaser Canvas
      const gameInstance = initPhaser();
      
      if (roundNum === 1 || roundNum === 2) {
        gameInstance.scene.start('BellCurveScene', distribution);
      } else {
        gameInstance.scene.start('SplitBarScene', distribution);
      }

      // Easing timer to make "Continue" button appear
      setTimeout(() => {
        setRevealContinueVisible(true);
      }, 3800);

    } catch (err) {
      console.error('Reveal initialization failed:', err);
      setRevealContinueVisible(true);
    }
  };

  const handleRevealContinue = async () => {
    // Stop Phaser scenes
    stopAllPhaserScenes();

    if (currentRound < 3) {
      // Load next round
      const nextR = (currentRound + 1) as 1 | 2 | 3;
      setCurrentRound(nextR);
      setGuess('');
      setBinaryGuess(null);
      setStars(3);
      setScreen('round');
      startTimer();
    } else {
      // Save game and final scoring stats
      setScreen('reveal');
      setSavingFinalScore(true);
      
      try {
        const res = await fetch('/api/finish-game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scores: roundScores,
            stars: roundStars,
            accuracies: roundAccuracies
          })
        });

        if (!res.ok) throw new Error();

        const finishResult = (await res.json()) as FinishGameResponse;
        
        // Update caches
        setProfile(finishResult.profile);
        setTotalScore(finishResult.totalScore);
        setHasPlayedToday(true);
        setScreen('results');
      } catch (err) {
        console.error(err);
        alert('Failed to save score. Please try again.');
        setRevealContinueVisible(true);
      } finally {
        setSavingFinalScore(false);
      }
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
    const r3 = roundAccuracies[2] ? '✅' : '❌';
    const sign = totalScore >= 0 ? '+' : '';
    
    let ociText = 'Calibrated';
    if (profile.oci > 10) ociText = 'Overconfident';
    else if (profile.oci < -10) ociText = 'Underconfident';

    return `🧠 mathGauge daily test | ${todayStr}

📊 Total Score: ${sign}${totalScore} / 300
🎯 R1 Estimation: ${r1}% accuracy (⭐${roundStars[0]})
🎯 R2 Estimation: ${r2}% accuracy (⭐${roundStars[1]})
⚖️ R3 Proof or Bluff: ${r3} (⭐${roundStars[2]})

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
    } catch (err) {
      alert('Copying failed. Please manually select and copy the text box.');
    }
  };

  // --------------------------------------------------
  // Subcomponents / Screen Renderers
  // --------------------------------------------------
  const renderLoading = () => (
    <div className="screen-panel">
      <div className="card status-card">
        <span className="large-icon">🔄</span>
        <h2>Loading mathGauge...</h2>
        <p>Connecting to developer portal and fetching assets.</p>
      </div>
    </div>
  );

  const renderStart = () => (
    <div className="screen-panel">
      <div className="hero-section">
        <h1 className="hero-title">How well do you know what you know?</h1>
        <p className="hero-subtitle">
          Welcome to <span className="highlight-text">mathGauge</span>, the daily competitive math intuition test. 
          Answer questions and rate your confidence. Know when you're right to maximize points; know when you're guessing to protect them!
        </p>
      </div>
      <div className="card start-card">
        <h2 className="card-title">Daily Test: <span id="start-date-str">{puzzle?.date || '--'}</span></h2>
        <div className="rules-preview">
          <div className="rule-item">
            <span className="rule-num">1</span>
            <div>
              <h3>2 Estimation Rounds</h3>
              <p>Provide a numeric guess. Points scale based on log-distance accuracy.</p>
            </div>
          </div>
          <div className="rule-item">
            <span className="rule-num">2</span>
            <div>
              <h3>1 Proof or Bluff Round</h3>
              <p>Decide whether a mathematical statement is True or False.</p>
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
            startTimer();
            initPhaser();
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
        <p>You have completed today's mathGauge. Check out your score summary and the global leaderboard below!</p>
        <button onClick={() => setScreen('results')} className="btn btn-primary">
          Go to Results
        </button>
      </div>
    </div>
  );

  const renderRound = () => {
    if (!puzzle) return null;
    const isEstimation = currentRound < 3;
    const question = currentRound === 1 ? puzzle.round1 : (currentRound === 2 ? puzzle.round2 : puzzle.round3);
    const timerProgressPct = (timeLeft / 30) * 100;
    
    // Timer colors
    let timerColor = 'var(--color-success)';
    if (timeLeft <= 10) timerColor = 'var(--color-error)';
    else if (timeLeft <= 20) timerColor = 'var(--color-amber)';

    return (
      <div className="screen-panel">
        <div className="round-header">
          <div className="round-badge">Round {currentRound} of 3</div>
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

  const renderReveal = () => (
    <div className="screen-panel">
      <div className="reveal-header">
        <h2>{savingFinalScore ? 'Saving Score...' : `Revealing Round ${currentRound}...`}</h2>
        <p className="reveal-subtitle">
          {savingFinalScore ? 'Uploading to leaderboard' : 'Fetching community distribution data'}
        </p>
      </div>
      
      {/* Phaser Canvas container */}
      <div id="game-container" style={{ display: savingFinalScore ? 'none' : 'block' }}></div>
      
      <div className="reveal-overlay-hud">
        {revealContinueVisible && (
          <button onClick={handleRevealContinue} className="btn btn-primary btn-large">
            {currentRound < 3 ? 'Continue to Next Round' : 'Finish & View Results'}
          </button>
        )}
      </div>
    </div>
  );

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
                {[0, 1, 2].map((idx) => {
                  const roundNum = idx + 1;
                  const isEst = roundNum < 3;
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
                        Round {roundNum} ({isEst ? 'Estimation' : 'True/False'})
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
              <p>Paste your mathGauge score card in the comments to challenge other players!</p>
              <textarea
                className="share-textarea"
                value={getShareText()}
                readOnly
              />
              <button onClick={handleCopyCard} className="btn btn-secondary">
                {copyFeedback}
              </button>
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
        {screen === 'reveal' && renderReveal()}
        {screen === 'results' && renderResults()}
      </main>
    </div>
  );
}
