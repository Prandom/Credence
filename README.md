# mathGauge 🧠

> Daily competitive math intuition calibration game for Reddit, built on Devvit.

**mathGauge** (formerly Credence) tests not just your mathematical knowledge, but your *intuition* and *self-awareness* (how well you know what you know). Estimate quantitative trivia, bet on your confidence stars, and see if you are calibrated or confidently wrong on the daily player distribution curves.

---

## 🎮 Game Design & Rules

mathGauge is played in three quick daily rounds:
1. **Rounds 1 & 2 (Estimation)**: Estimate large or tricky numerical parameters (e.g., *"How many minutes does it take light to travel from the Sun to Earth?"*). Points scale logarithmically based on your distance to the actual answer.
2. **Round 3 (Proof or Bluff)**: A True or False statement. Correct yields +100 points, incorrect yields -100 points.
3. **Confidence Rating (Betting)**: Rate your confidence on each question from `1 Star (Guessing)` to `5 Stars (Certain)`. High confidence scores scale up your points, but far-off guesses carry severe **risk penalties** to punish overconfidence.
4. **Calibration Profile**: Calculates your **Calibration Score** (overall alignment) and **Overconfidence Index (OCI)**, assigning custom badges (🟤 Bronze, 🟡 Gold, 🔵 Diamond) and feedback tips.

---

## 🛠️ Architecture & Dual Frontend

This project is built using a decoupled client-server architecture:
- **Serverless Hono Backend**: Exposes endpoints for scores validation, daily puzzles database retrieval, high scores leaderboards, and community question contributions.
- **Shared Phaser Engine**: Drives the custom 2D gameplay result visuals (translating bell curves, splitting bar animations, and particle flares).
- **Dual WebViews**: We compiled both **Vanilla TS + HTML** and **React + TS** frontends to compare performance and development speeds.

For a comprehensive layout diagram, database schemas, state machines, and testing framework, check out **[ARCHITECTURE.md](file:///Users/prandom10/Documents/RedditMathsGame/ARCHITECTURE.md)**.

---

## 🚀 Getting Started

### Prerequisites
- Node.js >= 22.2.0
- Devvit developer account ([Register here](https://developers.reddit.com/))

### Installation
1. Install project dependencies:
   ```bash
   npm install
   ```
2. Log in to your Reddit Developer account:
   ```bash
   npm run login
   ```
3. Run the development server (mounts playtest environment on `localhost:65010`):
   ```bash
   npm run dev
   ```

### 📋 Commands

- `npm run dev`: Boot local playtest server.
- `npm run build`: Dual-compile the frontends and Hono backend into `/dist`.
- `npm run type-check`: Run strict TypeScript compiler verification.
- `npm run lint`: Lint with ESLint.
- `npm run deploy`: Upload a compiled bundle version to Devvit developer tools portal.

---

## ⚙️ Configuration & Playtesting

You can toggle between frontends inside [devvit.json](file:///Users/prandom10/Documents/RedditMathsGame/devvit.json#L4-L18). Under `post.entrypoints.game.entry`:
- For **Vanilla TS Client**: `"entry": "game.html"`
- For **React TS Client**: `"entry": "game-react.html"`

### Deploying & Playing on Reddit
1. Deploy to staging:
   ```bash
   npm run deploy
   ```
2. Open your staging subreddit (e.g. `r/mathgauge_dev`).
3. Click the Moderator action dropdown and select **"Create a new post"** to submit the mathGauge custom post live.
