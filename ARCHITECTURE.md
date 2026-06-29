# mathGauge Architecture & Testing Framework

Welcome to the **mathGauge** (formerly Credence) technical specification document. This document details the system design, file structure, data models, state machines, and testing protocol for validating both the Vanilla and React frontends.

---

## 1. System Overview

mathGauge is a daily competitive math intuition calibration game designed for Reddit. The application is built using a **serverless backend (Hono + Redis + Reddit API)** running under Devvit, and a **client-side WebView (Phaser + Vanilla TS / React)** loaded inside an iframe on Reddit.

```mermaid
graph TD
    subgraph Reddit Clients (iFrame WebViews)
        A[splash.html - Feed View] -->|requestExpandedMode| B[game.html - Vanilla View]
        A -->|requestExpandedMode| C[game-react.html - React View]
        B -->|mounts canvas| D[Shared Phaser Engine]
        C -->|mounts canvas| D
    end

    subgraph Reddit Devvit Serverless Sandbox
        E[Hono Router - index.ts]
        F[Redis Database]
        G[Reddit API]
        H[Daily Cron Scheduler]
    end

    B -->|HTTP Fetch| E
    C -->|HTTP Fetch| E
    E -->|Read/Write| F
    E -->|Submit Post| G
    H -->|Cron trigger daily-post| E
```

---

## 2. Technical Stack

- **Server-side (Backend)**: Hono web framework running on Node 22 (serverless Devvit sandbox).
- **Database**: Devvit Redis (key-value storage, hashes, sorted sets).
- **Frontend clients**:
  - **Phaser 4**: Render 2D game results animations (bell curves, split bars, particles).
  - **Vanilla Client**: Pure HTML5, CSS3, and modern TypeScript (minimal size, instant load).
  - **React Client**: React 18, declarative state routing, modular component layouts.
  - **CSS Styling**: Handcrafted dark mode (`#080c14`), glassmorphism cards, CSS variables.

---

## 3. Directory & File Structure

```
├── README.md               # Quickstart guide & environment setup
├── ARCHITECTURE.md         # Detailed system design and testing protocols [THIS FILE]
├── devvit.json             # Devvit capability permissions, entrypoints, and settings
├── vite.config.ts          # Dual-compilation client compiler configuration
├── content/
│   └── puzzles.json        # 7-day bank of pre-authored math calibration questions
└── src/
    ├── shared/
    │   └── api.ts          # Shared TypeScript type definitions (InitResponse, SubmitRoundRequest, etc.)
    ├── server/
    │   ├── index.ts        # Hono entrypoint (routes internal menu, triggers, and scheduler endpoints)
    │   ├── scoring.ts      # Log-distance estimation curves & confidence betting formulas
    │   └── routes/
    │       ├── api.ts      # Core game state APIs (init, puzzle, submit-round, finish-game, leaderboard)
    │       ├── menu.ts     # Reddit moderator contextual menu click handlers
    │       ├── triggers.ts # Subreddit lifecycle callbacks (e.g. app-install post creation)
    │       └── scheduler.ts# Recurring daily job scheduler endpoint
    └── client/
        ├── phaserManager.ts# Shared Phaser config, initialization, and scene controllers
        ├── game.html       # Vanilla entrypoint template
        ├── game.ts         # Vanilla client state-machine controller & fetch interfaces
        ├── game-react.html # React entrypoint template
        ├── game-react.tsx  # React mount bootstrap
        ├── App.tsx         # Main React controller, client routing, and timer states
        ├── components/     # React subcomponents (NavBar, Star Bet Selector, Leaderboard, Contributions)
        └── scenes/         # Custom Phaser animation drawings (Bell Curve, Split Bar, Score Tally, Streaks)
```

---

## 4. Client State Machines

Both frontends implement the exact same routing states to ensure identical E2E gameplay flow:

```mermaid
stateDiagram-v2
    [*] --> loading : Fetch /api/init
    loading --> start : hasPlayedToday === false
    loading --> played : hasPlayedToday === true
    played --> results : Click "View Results"
    
    start --> round1 : Click "Begin Calibration"
    round1 --> reveal1 : Timer Timeout or Click Submit
    reveal1 --> round2 : Phaser animation finishes + click Continue
    
    round2 --> reveal2 : Timer Timeout or Click Submit
    reveal2 --> round3 : Phaser animation finishes + click Continue
    
    round3 --> reveal3 : Timer Timeout or Click Submit
    reveal3 --> saving : Phaser animation finishes + click Continue
    
    saving --> results : Fetch /api/finish-game success
```

---

## 5. Scoring & Calibration Mechanics

mathGauge focuses on **calibration** (your ability to estimate your own knowledge boundary):
- **Estimation Accuracy**:
  $$\text{Accuracy (\%)} = \max\left(0, 100 \times \left(1 - \frac{|\ln(\text{Guess}) - \ln(\text{Actual})|}{\ln(2)}\right)\right)$$
- **Score Tallies**:
  - *Estimation*: Points base is $100 \times \text{Accuracy}$, amplified/diminished by stars.
  - *Proof or Bluff (True/False)*: Correct answer gets $+100$ pts, incorrect gets $-100$ pts.
  - *Betting Penalty*: If a guess is highly confident (e.g., $5\star$) but wrong or inaccurate (e.g., $<50\%$ accuracy on estimation), a **risk multiplier penalty** is applied, draining points.

---

## 6. Exhaustive Testing Framework

This framework allows developers to validate the integrity of both clients and backend endpoints.

### 6.1 Automated Test Suite Blueprint
We use unit test suites to validate logic inside `src/server/scoring.ts` and mock controllers.

To test changes isolated, run:
```bash
npm run test -- scoring
```

#### Test Suite Implementation (`src/server/scoring.test.ts`)
Create a new test block to automatically check scoring edges:
```typescript
import { describe, it, expect } from 'vitest';
import { calculateEstimationAccuracy, calculateRoundScore, calculateCalibrationProfile } from './scoring';

describe('Scoring Logic Tests', () => {
  it('calculates perfect estimation accuracy', () => {
    const acc = calculateEstimationAccuracy(100, 100);
    expect(acc).toBe(100);
  });

  it('penalizes inaccurate guesses with high stars', () => {
    // Guess is 10 times actual (highly inaccurate), but bet is 5 stars
    const acc = calculateEstimationAccuracy(1000, 100); // very low
    const score = calculateRoundScore('estimation', 5, acc);
    expect(score).toBeLessThan(0); // must carry a penalty
  });

  it('correctly maps OCI tiers', () => {
    // 3 rounds completed
    const scores = [80, 70, -100]; // total 50
    const stars = [5, 4, 5]; // high stars, but failed round 3
    const accuracies = [80, 70, false];
    
    const profile = calculateCalibrationProfile('user1', scores, stars, accuracies, {
      streak: 1,
      totalRoundsPlayed: 3,
      historicalScores: [],
      historicalStars: [],
      historicalAccuracies: []
    });
    
    expect(profile.oci).toBeGreaterThan(0); // Overconfident index should trigger positive
  });
});
```

---

### 6.2 Manual End-to-End Verification Protocol

Execute these test scenarios on both frontends to ensure functional alignment. Swap between views by editing `devvit.json`'s `post.entrypoints.game.entry` value (`game.html` for Vanilla, `game-react.html` for React) or calling them directly.

#### Test Matrix

| Phase | Test Case | Action | Expected Behavior | Vanilla Verified | React Verified |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **Lobby** | L-01 | Open game first time today | Displays daily date, rules, and "Begin Calibration" button. HUD profile values are hidden/unloaded. | `[ ]` | `[ ]` |
| **Lobby** | L-02 | Open game after completing today's puzzle | Displays "Already Calibrated Today", hides Start button, and displays "Go to Results" button. | `[ ]` | `[ ]` |
| **Quiz** | Q-01 | Estimate bounds validation | In Rounds 1 & 2, try to submit empty or alphabetic characters. | Disables submit, prompts with error message ("Please enter a valid numeric estimate."). | `[ ]` | `[ ]` |
| **Quiz** | Q-02 | True/False selections | In Round 3, select TRUE, then FALSE. | The select state switches (button changes to active active styling). Submit button is enabled only after selection. | `[ ]` | `[ ]` |
| **Quiz** | Q-03 | Timer countdown progress | Wait in Round 1 without answering. | Timer bar shrinks, changes from green to amber, then red. At `0s`, auto-submits current input under `1-star` protection. | `[ ]` | `[ ]` |
| **Reveal** | R-01 | Bell Curve Rendering | Complete Round 1 and wait for reveal. | Canvas loads, draws bell distribution. Your guess line animate-translates to the actual target, highlighting user percentile. | `[ ]` | `[ ]` |
| **Reveal** | R-02 | Split Bar Animation | Complete Round 3 (Binary) and wait. | Split ratio bar renders percentage. Incorrect side cracks and falls down; correct side triggers confetti sparks. | `[ ]` | `[ ]` |
| **Reveal** | R-03 | Continue Button Timing | Enter Reveal screen. | Continue button is hidden initially, and fades in smoothly after `3.8 seconds` (ensuring player watches Phaser animations). | `[ ]` | `[ ]` |
| **Reveal** | R-04 | End of Game transition | Click Continue on Round 3 Reveal. | Screen transitions to "Saving Score...", sends final array to backend, and routes directly to Results. | `[ ]` | `[ ]` |
| **Results**| S-01 | Results Tallies | View results card page. | Tally displays correct cumulative scores. Individual rounds lists show correct stars, accuracies, and points. | `[ ]` | `[ ]` |
| **Results**| S-02 | Calibration Profile | Check OCI index. | Displays correct badge (🟤/🟡/🔵), calibration percentage, and corresponding custom feedback paragraph. | `[ ]` | `[ ]` |
| **Results**| S-03 | Share copy-paste | Click "Copy Score Card" button. | Clipboard copies share card block, button text changes to "Copied! ✓" and reverts back after 2 seconds. | `[ ]` | `[ ]` |
| **Results**| S-04 | Tab Toggle | Switch tabs between Leaderboard and Contributions. | Active tab switches. Contributions loads submission form and list; Leaderboard loads rankings. | `[ ]` | `[ ]` |
| **Contrib**| C-01 | Upvote/Downvote | Upvote a community question in the list. | Count increments by 1, button is highlighted. Re-clicking retracts vote. Voting disabled while request is active. | `[ ]` | `[ ]` |
