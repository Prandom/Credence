import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { Boot } from './scenes/Boot';
import { Preloader } from './scenes/Preloader';
import { BellCurveScene } from './scenes/BellCurveScene';
import { SplitBarScene } from './scenes/SplitBarScene';
import { ScoreScene } from './scenes/ScoreScene';
import { StreakScene } from './scenes/StreakScene';

import type {
  InitResponse,
  DailyPuzzle,
  UserProfile,
  SubmitRoundResponse,
  FinishGameResponse,
  DailyResultsResponse,
  LeaderboardResponse,
  ContributedQuestion
} from '../shared/api';

/* ----------------------------------------------------
 * Phaser Initialization
 * ---------------------------------------------------- */
const phaserConfig: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#0b0f19',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 800,
    height: 500,
  },
  scene: [
    Boot,
    Preloader,
    BellCurveScene,
    SplitBarScene,
    ScoreScene,
    StreakScene
  ],
};

let phaserGame: Game | null = null;

function initPhaser() {
  if (!phaserGame) {
    phaserGame = new Game(phaserConfig);
  }
}

/* ----------------------------------------------------
 * Game State Variables
 * ---------------------------------------------------- */
let currentRound: 1 | 2 | 3 = 1;
let currentStars: number = 3;
let binaryGuess: boolean | null = null; // for round 3
let timerInterval: ReturnType<typeof setInterval> | null = null;
let timeLeft: number = 30;
let hasPlayedToday = false;

let puzzleData: DailyPuzzle | null = null;
let profileData: UserProfile | null = null;

// Round submissions cache
const roundScores: [number, number, number] = [0, 0, 0];
const roundStars: [number, number, number] = [3, 3, 3];
const roundAccuracies: [number, number, boolean] = [0, 0, false];
const roundGuesses: [string, string, string] = ['', '', ''];

/* ----------------------------------------------------
 * DOM Elements Selection
 * ---------------------------------------------------- */
// Headers / HUD
const streakValEl = document.getElementById('nav-streak-val') as HTMLSpanElement;
const calibrationValEl = document.getElementById('nav-calibration-val') as HTMLSpanElement;
const tierBadgeEl = document.getElementById('nav-tier-badge') as HTMLSpanElement;
const tierValEl = document.getElementById('nav-tier-val') as HTMLSpanElement;

// Screen Sections
const startScreen = document.getElementById('start-screen') as HTMLElement;
const playedScreen = document.getElementById('played-screen') as HTMLElement;
const roundScreen = document.getElementById('round-screen') as HTMLElement;
const revealScreen = document.getElementById('reveal-screen') as HTMLElement;
const resultsScreen = document.getElementById('results-screen') as HTMLElement;

// Start Screen elements
const startDateStrEl = document.getElementById('start-date-str') as HTMLSpanElement;
const startQuizBtn = document.getElementById('start-quiz-btn') as HTMLButtonElement;
const viewResultsBtn = document.getElementById('view-results-btn') as HTMLButtonElement;

// Round Screen elements
const roundIndicatorEl = document.getElementById('round-indicator') as HTMLDivElement;
const timerBar = document.getElementById('timer-bar') as HTMLDivElement;
const timerCountdown = document.getElementById('timer-countdown') as HTMLSpanElement;
const questionText = document.getElementById('question-text') as HTMLParagraphElement;
const estimationContainer = document.getElementById('estimation-input-container') as HTMLDivElement;
const guessInput = document.getElementById('guess-input') as HTMLInputElement;
const inputValidationMsg = document.getElementById('input-validation-msg') as HTMLParagraphElement;
const binaryContainer = document.getElementById('binary-input-container') as HTMLDivElement;
const binaryTrueBtn = document.getElementById('binary-true-btn') as HTMLButtonElement;
const binaryFalseBtn = document.getElementById('binary-false-btn') as HTMLButtonElement;
const starsRow = document.getElementById('stars-row') as HTMLDivElement;
const confidenceRatingLbl = document.getElementById('confidence-rating-lbl') as HTMLDivElement;
const submitAnswerBtn = document.getElementById('submit-answer-btn') as HTMLButtonElement;

// Reveal elements
const revealTitle = document.getElementById('reveal-title') as HTMLHeadingElement;
const revealContinueBtn = document.getElementById('reveal-continue-btn') as HTMLButtonElement;

// Results elements
const finalTotalScore = document.getElementById('final-total-score') as HTMLSpanElement;
const finalScoresList = document.getElementById('final-scores-list') as HTMLDivElement;
const profileCalScore = document.getElementById('profile-cal-score') as HTMLSpanElement;
const profileCalTier = document.getElementById('profile-cal-tier') as HTMLSpanElement;
const profileOciScore = document.getElementById('profile-oci-score') as HTMLSpanElement;
const profileOciLabel = document.getElementById('profile-oci-label') as HTMLSpanElement;
const profileTierName = document.getElementById('profile-tier-name') as HTMLSpanElement;
const profileTierBadgeLarge = document.getElementById('profile-tier-badge-large') as HTMLSpanElement;
const profilePersonalityTip = document.getElementById('profile-personality-tip') as HTMLParagraphElement;
const shareCardText = document.getElementById('share-card-text') as HTMLTextAreaElement;
const copyShareBtn = document.getElementById('copy-share-btn') as HTMLButtonElement;

// Leaderboard / Tabs elements
const leaderboardBody = document.getElementById('leaderboard-body') as HTMLTableSectionElement;
const userRankVal = document.getElementById('user-rank-val') as HTMLSpanElement;
const contributeForm = document.getElementById('contribute-form') as HTMLFormElement;
const submissionsList = document.getElementById('submissions-list') as HTMLDivElement;

/* ----------------------------------------------------
 * Screen Navigation Helpers
 * ---------------------------------------------------- */
function showScreen(targetScreen: HTMLElement) {
  const screens = [startScreen, playedScreen, roundScreen, revealScreen, resultsScreen];
  screens.forEach(s => s.classList.add('hidden'));
  targetScreen.classList.remove('hidden');
}

/* ----------------------------------------------------
 * HUD update
 * ---------------------------------------------------- */
function updateHUD(profile: UserProfile) {
  profileData = profile;
  streakValEl.textContent = profile.streak.toString();
  calibrationValEl.textContent = `${profile.calibrationScore}%`;
  tierBadgeEl.textContent = profile.badge;
  tierValEl.textContent = profile.tier;
}

/* ----------------------------------------------------
 * Timer Countdown Logic
 * ---------------------------------------------------- */
function startTimer() {
  clearInterval(timerInterval);
  timeLeft = 30;
  timerBar.style.width = '100%';
  timerBar.style.backgroundColor = 'var(--color-success)';
  timerCountdown.textContent = '30s';
  
  timerInterval = setInterval(() => {
    timeLeft--;
    timerCountdown.textContent = `${timeLeft}s`;
    
    const pct = (timeLeft / 30) * 100;
    timerBar.style.width = `${pct}%`;

    if (timeLeft <= 10) {
      timerBar.style.backgroundColor = 'var(--color-error)';
    } else if (timeLeft <= 20) {
      timerBar.style.backgroundColor = 'var(--color-amber)';
    } else {
      timerBar.style.backgroundColor = 'var(--color-success)';
    }

    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      handleTimeOut();
    }
  }, 1000);
}

function handleTimeOut() {
  // If timer runs out, auto-submit what is selected or default
  const guess = currentRound === 3
    ? (binaryGuess === null ? 'true' : binaryGuess.toString())
    : (guessInput.value.trim() || '0');
  // Auto-submit with 1 star (protection mode)
  currentStars = 1;
  void submitAnswer(guess);
}

/* ----------------------------------------------------
 * Confidence Stars Selector Setup
 * ---------------------------------------------------- */
const starLabels = [
  '1 Star (Completely Guessing / Protect points)',
  '2 Stars (Unsure / Low Stakes)',
  '3 Stars (Normal / Moderate Confidence)',
  '4 Stars (Confident / Higher Stakes)',
  '5 Stars (Certain / High Risk-Reward)'
];

function selectStars(stars: number) {
  currentStars = stars;
  const starBtns = starsRow.querySelectorAll('.star-btn');
  starBtns.forEach((btn, index) => {
    if (index < stars) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
  confidenceRatingLbl.textContent = starLabels[stars - 1] ?? null;
}

function initStarsRow() {
  const starBtns = starsRow.querySelectorAll('.star-btn');
  starBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const val = parseInt((btn as HTMLButtonElement).dataset.star || '3');
      selectStars(val);
    });
  });
  selectStars(3); // default
}

/* ----------------------------------------------------
 * Start and View Actions
 * ---------------------------------------------------- */
async function loadGameInit() {
  try {
    const res = await fetch('/api/init');
    if (!res.ok) throw new Error('Failed to initialize profile');
    const initData = (await res.json()) as InitResponse;
    
    updateHUD(initData.profile);
    hasPlayedToday = initData.hasPlayedToday;
    
    // Set date string
    const puzzleRes = await fetch('/api/puzzle');
    if (puzzleRes.ok) {
      const p = await puzzleRes.json();
      puzzleData = p;
      startDateStrEl.textContent = p.date;
    }
    
    if (hasPlayedToday) {
      if (initData.todayResults) {
        initData.todayResults.scores.forEach((s, idx) => { if (idx < 3) roundScores[idx] = s; });
        initData.todayResults.stars.forEach((s, idx) => { if (idx < 3) roundStars[idx] = s; });
        initData.todayResults.accuracies.forEach((a, idx) => {
          if (idx === 2) {
            roundAccuracies[idx] = a === true || a === 'true' || a === 1;
          } else if (idx < 2) {
            roundAccuracies[idx] = Number(a);
          }
        });
      }
      showScreen(playedScreen);
    } else {
      showScreen(startScreen);
    }
  } catch (err) {
    console.error('Initialization error:', err);
    tierValEl.textContent = 'Offline';
  }
}

async function beginQuiz() {
  if (!puzzleData) {
    const puzzleRes = await fetch('/api/puzzle');
    if (puzzleRes.ok) {
      puzzleData = await puzzleRes.json();
    }
  }
  
  if (!puzzleData) return alert('Failed to retrieve daily puzzle. Check connection.');
  
  // Launch Phaser preloading in background
  initPhaser();
  
  currentRound = 1;
  loadRoundScreen(currentRound);
}

function loadRoundScreen(roundNum: 1 | 2 | 3) {
  if (!puzzleData) return;
  
  currentRound = roundNum;
  roundIndicatorEl.textContent = `Round ${roundNum} of 3`;
  
  const question = roundNum === 1
    ? puzzleData.round1
    : (roundNum === 2 ? puzzleData.round2 : puzzleData.round3);
  
  questionText.textContent = question.question;
  selectStars(3); // Reset stars to default
  
  // Toggle input layouts
  if (question.type === 'estimation') {
    estimationContainer.classList.remove('hidden');
    binaryContainer.classList.add('hidden');
    guessInput.value = '';
    inputValidationMsg.classList.add('hidden');
    guessInput.focus();
  } else {
    estimationContainer.classList.add('hidden');
    binaryContainer.classList.remove('hidden');
    binaryGuess = null;
    binaryTrueBtn.classList.remove('active');
    binaryFalseBtn.classList.remove('active');
  }
  
  showScreen(roundScreen);
  startTimer();
}

/* ----------------------------------------------------
 * Submit Answers & Reveal Screen Flow
 * ---------------------------------------------------- */
async function submitAnswer(forcedGuess?: string) {
  clearInterval(timerInterval);
  let guess: string;
  
  if (forcedGuess !== undefined) {
    guess = forcedGuess;
  } else {
    if (currentRound === 3) {
      if (binaryGuess === null) {
        alert('Please select TRUE or FALSE first.');
        startTimer();
        return;
      }
      guess = binaryGuess.toString();
    } else {
      const inputVal = guessInput.value.trim();
      if (!inputVal || isNaN(Number(inputVal))) {
        inputValidationMsg.classList.remove('hidden');
        startTimer();
        return;
      }
      guess = inputVal;
    }
  }
  
  submitAnswerBtn.disabled = true;
  submitAnswerBtn.textContent = 'Submitting...';

  try {
    const res = await fetch('/api/submit-round', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roundNum: currentRound,
        guess,
        stars: currentStars
      })
    });
    
    if (!res.ok) throw new Error('API submission error');
    
    const submitResult = (await res.json()) as SubmitRoundResponse;
    
    // Save to caches
    roundScores[currentRound - 1] = submitResult.score;
    roundStars[currentRound - 1] = currentStars;
    roundGuesses[currentRound - 1] = guess;
    roundAccuracies[currentRound - 1] = currentRound === 3 
      ? (submitResult.isCorrect ?? false) 
      : (submitResult.accuracy ?? 0);
      
    // Transition to Reveal screen
    await showRevealScene(currentRound, submitResult);
  } catch (err) {
    console.error('Submission failed:', err);
    alert('Submission failed. Retrying in normal timer mode.');
    submitAnswerBtn.disabled = false;
    submitAnswerBtn.textContent = 'Confirm & Submit Answer';
    startTimer();
  }
}

async function showRevealScene(roundNum: 1 | 2 | 3, _result: SubmitRoundResponse) {
  showScreen(revealScreen);
  revealTitle.textContent = `Revealing Round ${roundNum}...`;
  revealContinueBtn.classList.add('hidden');
  
  try {
    // Fetch latest community distribution results
    const distRes = await fetch('/api/results');
    if (!distRes.ok) throw new Error('Failed to get community distributions');
    
    const resultsData = (await distRes.json()) as DailyResultsResponse;
    
    initPhaser();
    
    // Start Phaser scene
    if (roundNum === 1 || roundNum === 2) {
      const dist = roundNum === 1 ? resultsData.round1 : resultsData.round2;
      // Start BellCurveScene in Phaser
      phaserGame!.scene.start('BellCurveScene', dist);
    } else {
      // Start SplitBarScene in Phaser
      phaserGame!.scene.start('SplitBarScene', resultsData.round3);
    }
    
    // Easing timer to fade in "Continue" button once reveal plays
    setTimeout(() => {
      revealContinueBtn.classList.remove('hidden');
      revealContinueBtn.scrollIntoView({ behavior: 'smooth' });
    }, 3800);
    
  } catch (err) {
    console.error('Failed to trigger reveal animation:', err);
    // Offline / fallback transition
    revealContinueBtn.classList.remove('hidden');
  } finally {
    submitAnswerBtn.disabled = false;
    submitAnswerBtn.textContent = 'Confirm & Submit Answer';
  }
}

// When clicking continue on the reveal overlay
async function handleRevealContinue() {
  // Stop all active scenes
  if (phaserGame) {
    if (phaserGame.scene.getScene('BellCurveScene')) phaserGame.scene.stop('BellCurveScene');
    if (phaserGame.scene.getScene('SplitBarScene')) phaserGame.scene.stop('SplitBarScene');
  }

  if (currentRound < 3) {
    loadRoundScreen((currentRound + 1) as 1 | 2 | 3);
  } else {
    // End of round 3! Finish the game and get profile update
    showScreen(revealScreen);
    revealTitle.textContent = 'Saving score...';
    revealContinueBtn.classList.add('hidden');
    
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
      
      if (!res.ok) throw new Error('Failed to save game scoring');
      
      const finishResult = (await res.json()) as FinishGameResponse;
      
      // Update HUD and profile fields
      updateHUD(finishResult.profile);
      hasPlayedToday = true;
      
      // Display final results page
      renderResultsPage(finishResult.totalScore, finishResult.profile);
      showScreen(resultsScreen);
      
    } catch (err) {
      console.error('Failed to finish game:', err);
      alert('Failed to save score properly. Please try again.');
      revealContinueBtn.classList.remove('hidden');
    }
  }
}

/* ----------------------------------------------------
 * Results & Statistics Presentation
 * ---------------------------------------------------- */
function renderResultsPage(totalScore: number, profile: UserProfile) {
  // 1. Update total score
  finalTotalScore.textContent = totalScore >= 0 ? `+${totalScore}` : totalScore.toString();
  
  // 2. Generate rounds summary table HTML
  finalScoresList.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const roundNum = i + 1;
    const isEstimation = roundNum < 3;
    const stars = roundStars[i] ?? 3;
    const scoreVal = roundScores[i] ?? 0;
    const scoreClass = scoreVal >= 0 ? 'pos' : 'neg';
    const scoreStr = scoreVal >= 0 ? `+${scoreVal}` : scoreVal.toString();
    const accuracyVal = roundAccuracies[i];
    
    const accuracyStr = isEstimation
      ? `Accuracy: ${Math.round((accuracyVal as number) ?? 0)}%`
      : (accuracyVal ? 'Correct' : 'Incorrect');

    const row = document.createElement('div');
    row.className = 'score-row-item';
    row.innerHTML = `
      <div class="score-row-label">Round ${roundNum} (${isEstimation ? 'Estimation' : 'True/False'})</div>
      <div class="score-row-detail">
        <span class="score-row-stars">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</span>
        <span class="score-row-accuracy">${accuracyStr}</span>
        <span class="score-row-pts ${scoreClass}">${scoreStr} pts</span>
      </div>
    `;
    finalScoresList.appendChild(row);
  }

  // 3. Update Calibration stats
  profileCalScore.textContent = `${profile.calibrationScore}%`;
  profileCalTier.textContent = profile.tier;
  
  profileOciScore.textContent = profile.oci >= 0 ? `+${profile.oci}` : profile.oci.toString();
  
  let ociText = 'Calibrated';
  let personalityTip = 'Your confidence matches your knowledge base well.';
  if (profile.oci > 10) {
    ociText = 'Overconfident';
    personalityTip = 'You are frequently more confident than your accuracy warrants. Try lowering stars on uncertain questions!';
  } else if (profile.oci < -10) {
    ociText = 'Underconfident';
    personalityTip = 'You are better than you think! Try betting higher stars on questions where you have a good hunch.';
  }
  profileOciLabel.textContent = ociText;
  
  profileTierName.textContent = profile.tier;
  profileTierBadgeLarge.textContent = profile.badge;
  profilePersonalityTip.textContent = personalityTip;

  // 4. Generate share text template
  const todayStr = puzzleData?.date || new Date().toISOString().split('T')[0];
  const round1Acc = Math.round(roundAccuracies[0] as number);
  const round2Acc = Math.round(roundAccuracies[1] as number);
  const round3Status = roundAccuracies[2] ? '✅' : '❌';
  const scoreSign = totalScore >= 0 ? '+' : '';

  const shareText = `🧠 mathGauge daily test | ${todayStr}

📊 Total Score: ${scoreSign}${totalScore} / 300
🎯 R1 Estimation: ${round1Acc}% accuracy (⭐${roundStars[0]})
🎯 R2 Estimation: ${round2Acc}% accuracy (⭐${roundStars[1]})
⚖️ R3 Proof or Bluff: ${round3Status} (⭐${roundStars[2]})
📈 Calibration Score: ${profile.calibrationScore}% (${profile.tier} ${profile.badge})
⚖️ Overconfidence Index: ${profile.oci >= 0 ? '+' : ''}${profile.oci} (${ociText})
🔥 Streak: ${profile.streak} days

How well do YOU know what you know? Play on Reddit!`;

  shareCardText.value = shareText;

  // 5. Load Leaderboard & Submissions tabs content
  void loadLeaderboard();
  void loadSubmissions();
}

/* ----------------------------------------------------
 * Leaderboard & Submissions APIs
 * ---------------------------------------------------- */
async function loadLeaderboard() {
  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) throw new Error();
    const data = (await res.json()) as LeaderboardResponse;
    
    leaderboardBody.innerHTML = '';
    
    if (data.entries.length === 0) {
      leaderboardBody.innerHTML = `<tr><td colspan="3" class="table-loading">No one has played yet today. Be the first!</td></tr>`;
      return;
    }

    data.entries.forEach(entry => {
      const isCurrentUser = entry.username === profileData?.username;
      const row = document.createElement('tr');
      if (isCurrentUser) row.className = 'user-row';
      
      row.innerHTML = `
        <td>${entry.rank}</td>
        <td>${isCurrentUser ? '👉 ' : ''}${entry.username}</td>
        <td style="text-align: right; font-weight: 700; color: ${entry.score >= 0 ? 'var(--color-success)' : 'var(--color-error)'}">${entry.score >= 0 ? '+' : ''}${entry.score}</td>
      `;
      leaderboardBody.appendChild(row);
    });

    if (data.userRank) {
      userRankVal.textContent = `#${data.userRank} today`;
    } else {
      userRankVal.textContent = 'Not Ranked';
    }

  } catch (err) {
    leaderboardBody.innerHTML = `<tr><td colspan="3" class="table-loading" style="color:var(--color-error)">Failed to load leaderboard data.</td></tr>`;
  }
}

async function loadSubmissions() {
  try {
    const res = await fetch('/api/contribute/list');
    if (!res.ok) throw new Error();
    const list = (await res.json()) as ContributedQuestion[];
    
    submissionsList.innerHTML = '';
    
    if (list.length === 0) {
      submissionsList.innerHTML = `<div class="list-loading">No community submissions yet. Write the first one!</div>`;
      return;
    }

    list.forEach(q => {
      const item = document.createElement('div');
      item.className = 'submission-item-card';
      
      const upvoteClass = q.userVoted === 'up' ? 'active' : '';
      const downvoteClass = q.userVoted === 'down' ? 'active' : '';
      
      item.innerHTML = `
        <div class="vote-actions">
          <button class="vote-btn upvote ${upvoteClass}" data-id="${q.id}" data-dir="up">▲</button>
          <span class="vote-count" style="color: ${q.votes > 0 ? 'var(--color-success)' : q.votes < 0 ? 'var(--color-error)' : 'inherit'}">${q.votes > 0 ? '+' : ''}${q.votes}</span>
          <button class="vote-btn downvote ${downvoteClass}" data-id="${q.id}" data-dir="down">▼</button>
        </div>
        <div class="submission-body-content">
          <div class="submission-item-question">${q.question}</div>
          <div class="submission-item-meta">
            <span class="submission-badge">${q.type.replace('_', ' ')}</span>
            <span>By u/${q.author}</span>
            <span>Answer: <strong>${q.answer}</strong></span>
          </div>
          <div class="submission-item-explanation">
            <strong>Explanation:</strong> ${q.explanation}
          </div>
        </div>
      `;
      submissionsList.appendChild(item);
    });

    // Wire up voting actions
    const upBtns = submissionsList.querySelectorAll('.upvote');
    const downBtns = submissionsList.querySelectorAll('.downvote');
    
    const bindVote = (btn: HTMLButtonElement, dir: 'up' | 'down') => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const id = btn.dataset.id || '';
        const isActive = btn.classList.contains('active');
        const voteDir = isActive ? 'retract' : dir;
        
        btn.disabled = true;
        try {
          const res = await fetch('/api/contribute/vote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ qId: id, dir: voteDir })
          });
          if (res.ok) {
            await loadSubmissions();
          }
        } catch (err) {
          console.error(err);
        } finally {
          btn.disabled = false;
        }
      });
    };

    upBtns.forEach(btn => bindVote(btn as HTMLButtonElement, 'up'));
    downBtns.forEach(btn => bindVote(btn as HTMLButtonElement, 'down'));

  } catch (err) {
    submissionsList.innerHTML = `<div class="list-loading" style="color:var(--color-error)">Failed to load submissions.</div>`;
  }
}

/* ----------------------------------------------------
 * Tabs and copy listeners
 * ---------------------------------------------------- */
function initTabs() {
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      e.preventDefault();
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      const tabId = (tab as HTMLButtonElement).dataset.tab || 'leaderboard-tab';
      const contents = document.querySelectorAll('.tab-content');
      contents.forEach(c => c.classList.add('hidden'));
      
      const targetContent = document.getElementById(tabId) as HTMLElement;
      targetContent.classList.remove('hidden');
    });
  });
}

// Copy clipboard logic
copyShareBtn.addEventListener('click', async (e) => {
  e.preventDefault();
  try {
    await navigator.clipboard.writeText(shareCardText.value);
    copyShareBtn.textContent = 'Copied to Clipboard! ✓';
    copyShareBtn.classList.add('active');
    setTimeout(() => {
      copyShareBtn.textContent = 'Copy Score Card';
      copyShareBtn.classList.remove('active');
    }, 2000);
  } catch (err) {
    console.error('Clipboard copy failed:', err);
    alert('Failed to copy. Please manually select and copy the text box.');
  }
});

// Contribute Form handler
contributeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const qEl = document.getElementById('contrib-question') as HTMLTextAreaElement;
  const typeEl = document.getElementById('contrib-type') as HTMLSelectElement;
  const aEl = document.getElementById('contrib-answer') as HTMLInputElement;
  const expEl = document.getElementById('contrib-explanation') as HTMLTextAreaElement;
  
  const question = qEl.value.trim();
  const type = typeEl.value;
  const answer = aEl.value.trim();
  const explanation = expEl.value.trim();
  
  if (!question || !answer || !explanation) return;
  
  const submitBtn = contributeForm.querySelector('button[type="submit"]') as HTMLButtonElement;
  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting Question...';

  try {
    const res = await fetch('/api/contribute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, type, answer, explanation })
    });
    
    if (!res.ok) throw new Error();
    
    // Reset form
    qEl.value = '';
    aEl.value = '';
    expEl.value = '';
    
    alert('Thank you! Your question has been submitted successfully.');
    await loadSubmissions();
  } catch (err) {
    alert('Submitting question failed. Please try again.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Question';
  }
});

/* ----------------------------------------------------
 * Setup Input Option Handlers
 * ---------------------------------------------------- */
binaryTrueBtn.addEventListener('click', (e) => {
  e.preventDefault();
  binaryGuess = true;
  binaryTrueBtn.classList.add('active');
  binaryFalseBtn.classList.remove('active');
});

binaryFalseBtn.addEventListener('click', (e) => {
  e.preventDefault();
  binaryGuess = false;
  binaryFalseBtn.classList.add('active');
  binaryTrueBtn.classList.remove('active');
});

submitAnswerBtn.addEventListener('click', (e) => {
  e.preventDefault();
  void submitAnswer();
});

startQuizBtn.addEventListener('click', (e) => {
  e.preventDefault();
  void beginQuiz();
});

viewResultsBtn.addEventListener('click', (e) => {
  e.preventDefault();
  showScreen(resultsScreen);
  if (profileData) {
    const totalScore = roundScores.reduce((sum, s) => sum + s, 0);
    renderResultsPage(totalScore, profileData);
  }
});

revealContinueBtn.addEventListener('click', (e) => {
  e.preventDefault();
  void handleRevealContinue();
});

/* ----------------------------------------------------
 * Boot Application
 * ---------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  initStarsRow();
  initTabs();
  void loadGameInit();
});
