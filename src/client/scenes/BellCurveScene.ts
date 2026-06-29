import { Scene } from 'phaser';

type BellCurveData = {
  guesses: number[]; // List of total scores of all players (leaderboard)
  actual: number; // Unused in final score distribution
  userGuess: number; // The user's total score
  percentile: number; // The user's score percentile
};

export class BellCurveScene extends Scene {
  private dataReceived!: BellCurveData;

  constructor() {
    super('BellCurveScene');
  }

  init(data: BellCurveData) {
    this.dataReceived = data || {
      guesses: [100, 200, 300, -100, 50, 150],
      actual: 0,
      userGuess: 150,
      percentile: 75
    };
  }

  create() {
    const { width, height } = this.scale;
    
    // Set background
    this.add.image(width / 2, height / 2, 'background');

    const padding = 80;
    const graphWidth = width - padding * 2;
    const graphHeight = height * 0.40;
    const graphBottom = height * 0.70;

    // Draw graph axis
    const graphics = this.add.graphics();
    graphics.lineStyle(2, 0xffffff, 0.3);
    graphics.lineBetween(padding, graphBottom, width - padding, graphBottom); // X-axis

    // Dynamic Bell Curve calculations
    const scores = this.dataReceived.guesses && this.dataReceived.guesses.length > 0
      ? this.dataReceived.guesses
      : [0];
    
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / scores.length;
    let standardDeviation = Math.sqrt(variance);

    // Fallback standard deviation if variance is 0
    if (standardDeviation === 0) standardDeviation = 100;

    // Plot Bell Curve dynamically
    const steps = 100;
    const minScore = -500;
    const maxScore = 500;

    graphics.lineStyle(4, 0x00f0ff, 0.8);
    graphics.beginPath();
    
    for (let i = 0; i <= steps; i++) {
      const score = minScore + (i / steps) * (maxScore - minScore);
      const x = this.getXPositionForValue(score, padding, graphWidth);
      
      const exponent = -Math.pow(score - mean, 2) / (2 * Math.pow(standardDeviation, 2));
      const y = graphBottom - graphHeight * Math.exp(exponent);
      
      if (i === 0) {
        graphics.moveTo(x, y);
      } else {
        graphics.lineTo(x, y);
      }
    }
    graphics.strokePath();

    // Draw reference ticks for -500, 0, +500
    const scoreMarkers = [-500, 0, 500];
    scoreMarkers.forEach(mark => {
      const x = this.getXPositionForValue(mark, padding, graphWidth);
      graphics.lineStyle(1, 0xffffff, 0.2);
      graphics.lineBetween(x, graphBottom, x, graphBottom + 5);
      
      this.add.text(x, graphBottom + 12, mark >= 0 ? `+${mark}` : `${mark}`, {
        fontFamily: 'Courier, Monaco, monospace',
        fontSize: '11px',
        color: '#888888'
      }).setOrigin(0.5, 0);
    });

    // Label for Graph Title
    this.add.text(width / 2, height * 0.08, 'COMMUNITY CALIBRATION CURVE', {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '18px',
      color: '#00f0ff',
      fontStyle: 'bold',
      letterSpacing: 1
    }).setOrigin(0.5);

    // Draw user score position on the curve
    const userScore = this.dataReceived.userGuess;
    const userX = this.getXPositionForValue(userScore, padding, graphWidth);
    const exponentUser = -Math.pow(userScore - mean, 2) / (2 * Math.pow(standardDeviation, 2));
    const userY = graphBottom - graphHeight * Math.exp(exponentUser);

    // Create particles trail
    const trailParticles = this.add.particles(0, 0, 'logo', {
      scale: { start: 0.08, end: 0 },
      alpha: { start: 0.5, end: 0 },
      lifespan: 500,
      quantity: 1,
      blendMode: 'ADD',
      frequency: 25
    });

    const userDot = this.add.circle(userX, -50, 10, 0x00ff88);
    userDot.setStrokeStyle(3, 0xffffff);

    trailParticles.startFollow(userDot);

    // Drop the player's score dot
    this.tweens.add({
      targets: userDot,
      y: userY,
      duration: 1500,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        trailParticles.stop();
        
        // Pulse ring expansion
        const ring = this.add.circle(userX, userY, 10, 0x00ff88, 0);
        ring.setStrokeStyle(2, 0x00ff88);
        this.tweens.add({
          targets: ring,
          radius: 35,
          alpha: 0,
          duration: 800,
          onComplete: () => ring.destroy()
        });

        // Score tag
        this.add.text(userX, userY - 24, `You: ${userScore >= 0 ? `+${userScore}` : userScore}`, {
          fontFamily: 'Outfit, Inter, system-ui, sans-serif',
          fontSize: '14px',
          color: '#00ff88',
          fontStyle: 'bold'
        }).setOrigin(0.5);

        // Spin up percentile counter text
        this.animatePercentileText();
      }
    });
  }

  private animatePercentileText() {
    const { width, height } = this.scale;
    
    const percentileText = this.add.text(width / 2, height * 0.82, 'You beat 0% of players', {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    const targetPercentile = this.dataReceived.percentile;
    const counter = { val: 0 };

    this.tweens.add({
      targets: counter,
      val: targetPercentile,
      duration: 1200,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        percentileText.setText(`You beat ${Math.round(counter.val)}% of players`);
      },
      onComplete: () => {
        if (targetPercentile >= 70) {
          this.triggerConfetti();
        }
      }
    });
  }

  private triggerConfetti() {
    const { width, height } = this.scale;
    const colors = [0x00ff88, 0x00f0ff, 0xffd700, 0xff3366];
    
    colors.forEach(color => {
      const graphics = this.add.graphics();
      graphics.fillStyle(color, 1);
      graphics.fillRect(0, 0, 8, 8);
      graphics.generateTexture(`confetti_${color}`, 8, 8);
      graphics.destroy();

      this.add.particles(width / 2, height * 0.82, `confetti_${color}`, {
        speed: { min: 100, max: 400 },
        angle: { min: 200, max: 340 },
        scale: { start: 1, end: 0 },
        gravityY: 300,
        lifespan: 1500,
        quantity: 10,
        blendMode: 'ADD'
      });
    });
  }

  // Maps values to X coordinates on a linear scale of -500 to +500
  private getXPositionForValue(val: number, padding: number, graphWidth: number): number {
    const minVal = -500;
    const maxVal = 500;
    const clampedVal = Math.max(minVal, Math.min(maxVal, val));
    const range = maxVal - minVal;
    const ratio = (clampedVal - minVal) / range;
    return padding + ratio * graphWidth;
  }
}
