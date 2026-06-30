# Credence 🧠

> Daily competitive general knowledge and intuition calibration game for Reddit, built on Devvit.

**Credence** (formerly mathGauge) tests not just what you know, but *how well you know what you know*. Estimate quantitative parameters across Science, History, Geography, and Math, rate your confidence stars, vote on community myth/fact splits, and inspect your calibration percentile on community distribution curves.

---

## 🎮 Game Design & Rules

Credence is played in **five quick daily rounds**:
1. **Rounds 1 - 4 (Estimation)**: Estimate quantitative metrics across four core categories:
   - **Math**: Numerical puzzles and logic parameters.
   - **History**: Key global historical dates and milestones.
   - **Science**: Atomic numbers, cosmological statistics, and chemical constants.
   - **Geography**: Dimensions, populations, and geographical metrics.
   - *Scoring*: Points scale logarithmically based on your distance to the actual answer.
2. **Round 5 (Myth or Fact)**: A True or False statement that splits the community vote. Correct yields +100 points, incorrect yields -100 points.
3. **Confidence Rating (Betting)**: Rate your confidence on each estimation from `1 Star (Guessing)` to `5 Stars (Certain)`. High confidence scores scale up your positive points, but incorrect guesses with high confidence carry severe **risk penalties** to punish overconfidence.
4. **Calibration Profile**: Calculates your daily **Calibration Score** (overall alignment) and **Overconfidence Index (OCI)**, assigning custom titles (e.g., *Calibrated*, *Overconfident*, *Underconfident*) and feedback tips.

---

## 🛠️ Architecture & Dual Frontend

This project is built using a decoupled client-server architecture:
- **Serverless Hono Backend**: Exposes endpoints for scores validation, daily puzzles database retrieval, high scores leaderboards, and community question contributions.
- **Shared Phaser Engine**: Drives the custom 2D gameplay result visuals (including transition split-bar charts, score rollup animations, and community bell curve graphs).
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
3. Run the development server (mounts playtest environment):
   ```bash
   npm run dev
   ```

### 📋 Commands

- `npm run dev`: Boot local playtest server.
- `npm run build`: Dual-compile the frontends and Hono backend into `/dist`.
- `npm run type-check`: Run strict TypeScript compiler verification.
- `npm run lint`: Lint with ESLint.
- `npm run test`: Run Vitest unit tests.
- `npm run deploy`: Upload a compiled bundle version to Devvit developer tools portal.

---

## ⚙️ Configuration & Playtesting

You can toggle between frontends inside [devvit.json](file:///Users/prandom10/Documents/RedditMathsGame/devvit.json). Under `post.entrypoints.game.entry`:
- For **Vanilla TS Client**: `"entry": "game.html"`
- For **React TS Client**: `"entry": "game-react.html"`

### Deploying & Playing on Reddit
1. Deploy to staging:
   ```bash
   npm run deploy
   ```
2. Open your staging subreddit (e.g. `r/play_credence_dev`).
3. Click the Moderator action dropdown and select **"Create a new post"** to submit the Credence custom post live.
