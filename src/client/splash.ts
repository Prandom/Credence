import { navigateTo, context, requestExpandedMode, showToast } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';

const startButton = document.getElementById('start-button') as HTMLButtonElement;
const docsLink = document.getElementById('docs-link') as HTMLDivElement;
const playtestLink = document.getElementById('playtest-link') as HTMLDivElement;

const titleElement = document.getElementById('title') as HTMLHeadingElement;
const hudBox = document.getElementById('hud-box') as HTMLDivElement;
const streakValEl = document.getElementById('streak-val') as HTMLSpanElement;
const calibrationValEl = document.getElementById('calibration-val') as HTMLSpanElement;
const tierBadgeEl = document.getElementById('tier-badge') as HTMLSpanElement;
const tierValEl = document.getElementById('tier-val') as HTMLSpanElement;
const communityStats = document.getElementById('community-stats') as HTMLDivElement;
const communityText = document.getElementById('community-text') as HTMLSpanElement;

startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

docsLink.addEventListener('click', () => {
  showToast({ text: "Daily rounds: 2 estimation, 1 True/False. Rate confidence 1-5 stars. High confidence errors carry penalties!" });
});

playtestLink.addEventListener('click', () => {
  navigateTo(`https://www.reddit.com/r/${context.subredditName ?? 'Devvit'}`);
});

// Dev Reset session trigger (Point B)
const logoContainer = document.querySelector('.logo-container') as HTMLDivElement;
let logoClicks = 0;
if (logoContainer) {
  logoContainer.addEventListener('click', async () => {
    logoClicks++;
    if (logoClicks >= 5) {
      logoClicks = 0;
      try {
        const res = await fetch('/api/reset-today', { method: 'POST' });
        if (res.ok) {
          showToast({ text: 'Dev Reset: Session cleared. Reloading...' });
          setTimeout(() => {
            window.location.reload();
          }, 1500);
        } else {
          showToast({ text: 'Dev Reset failed' });
        }
      } catch (err) {
        showToast({ text: 'Error resetting session' });
      }
    }
  });
}

async function init() {
  try {
    // Set username greeting
    titleElement.textContent = `Hey ${context.username ?? 'player'} 👋`;
    
    // Fetch profile status
    const res = await fetch('/api/init');
    if (res.ok) {
      const data = (await res.json()) as InitResponse;
      
      // Update HUD preview
      streakValEl.textContent = data.profile.streak.toString();
      calibrationValEl.textContent = `${data.profile.calibrationScore}%`;
      tierBadgeEl.textContent = data.profile.badge;
      tierValEl.textContent = data.profile.tier;
      
      // Show stats HUD
      hudBox.classList.remove('hidden');

      // Update community stats
      if (data.communityStats) {
        const stats = data.communityStats;
        if (stats.playersToday > 0) {
          communityText.textContent = `👥 ${stats.playersToday} played today  |  📊 Avg: ${stats.avgScore >= 0 ? '+' : ''}${stats.avgScore}`;
        } else {
          communityText.textContent = `Be the first to play today!`;
        }
        communityStats.classList.remove('hidden');
      }
      
      // Update button text if already played today
      if (data.hasPlayedToday) {
        startButton.textContent = "View Today's Results";
      }
    }
  } catch (err) {
    console.error('Splash init failed:', err);
  }
}

void init();
