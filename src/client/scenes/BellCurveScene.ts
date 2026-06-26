import { Scene } from 'phaser';

type BellCurveData = {
  guesses: number[];
  actual: number;
  userGuess: number;
  percentile: number;
};

export class BellCurveScene extends Scene {
  private dataReceived!: BellCurveData;

  constructor() {
    super('BellCurveScene');
  }

  init(data: BellCurveData) {
    this.dataReceived = data || {
      guesses: [100, 200, 300],
      actual: 168,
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
    const graphHeight = height * 0.4;
    const graphBottom = height * 0.65;
    const graphCenter = width / 2;

    // Draw graph axes and labels
    const graphics = this.add.graphics();
    graphics.lineStyle(2, 0xffffff, 0.3);
    graphics.lineBetween(padding, graphBottom, width - padding, graphBottom); // X-axis

    // Draw Bell Curve
    graphics.lineStyle(4, 0x00f0ff, 0.8);
    graphics.beginPath();
    
    const steps = 100;
    const sigma = graphWidth * 0.18; // standard deviation
    const mu = graphCenter; // mean in center
    const amplitude = graphHeight; // peak height

    for (let i = 0; i <= steps; i++) {
      const x = padding + (i / steps) * graphWidth;
      // Normal distribution formula
      const exponent = -Math.pow(x - mu, 2) / (2 * Math.pow(sigma, 2));
      const y = graphBottom - amplitude * Math.exp(exponent);
      
      if (i === 0) {
        graphics.moveTo(x, y);
      } else {
        graphics.lineTo(x, y);
      }
    }
    graphics.strokePath();

    // 1. Draw Actual Answer line
    const actualX = this.getXPositionForValue(this.dataReceived.actual, padding, graphWidth);
    
    // Draw vertical dotted actual answer line
    graphics.lineStyle(3, 0xff3366, 0.8);
    for (let y = graphBottom - graphHeight - 20; y < graphBottom; y += 10) {
      graphics.lineBetween(actualX, y, actualX, y + 5);
    }
    
    // Label for Actual Answer
    const actualLabel = this.add.text(actualX, graphBottom - graphHeight - 45, `Actual: ${this.dataReceived.actual}`, {
      fontFamily: 'Courier, Monaco, monospace',
      fontSize: '16px',
      color: '#ff3366',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // 2. Drop User's Guess dot
    const userX = this.getXPositionForValue(this.dataReceived.userGuess, padding, graphWidth);
    const exponentUser = -Math.pow(userX - mu, 2) / (2 * Math.pow(sigma, 2));
    const userY = graphBottom - amplitude * Math.exp(exponentUser);

    // Create emitter for trail
    const trailParticles = this.add.particles(0, 0, 'logo', {
      scale: { start: 0.1, end: 0 },
      alpha: { start: 0.6, end: 0 },
      lifespan: 600,
      quantity: 1,
      blendMode: 'ADD',
      frequency: 20
    });

    const guessDot = this.add.circle(userX, -50, 10, 0x00ff88);
    guessDot.setStrokeStyle(3, 0xffffff);

    trailParticles.startFollow(guessDot);

    // Animate the drop with bounce physics-feeling easing
    this.tweens.add({
      targets: guessDot,
      y: userY,
      duration: 1500,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        trailParticles.stop();
        
        // Spawn ring expansion effect
        const ring = this.add.circle(userX, userY, 10, 0x00ff88, 0);
        ring.setStrokeStyle(2, 0x00ff88);
        this.tweens.add({
          targets: ring,
          radius: 40,
          alpha: 0,
          duration: 800,
          onComplete: () => ring.destroy()
        });

        // Label for Guess
        this.add.text(userX, userY + 25, `You: ${this.dataReceived.userGuess}`, {
          fontFamily: 'Courier, Monaco, monospace',
          fontSize: '16px',
          color: '#00ff88',
          fontStyle: 'bold'
        }).setOrigin(0.5);

        // Spin up percentile counter
        this.animatePercentileText();
      }
    });
  }

  private animatePercentileText() {
    const { width, height } = this.scale;
    
    const percentileText = this.add.text(width / 2, height * 0.8, 'You beat 0% of players', {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '28px',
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
        // High percentile confetti!
        if (targetPercentile >= 70) {
          this.triggerConfetti();
        }
      }
    });
  }

  private triggerConfetti() {
    const { width, height } = this.scale;
    
    // Create simple particle burst
    const colors = [0x00ff88, 0x00f0ff, 0xffd700, 0xff3366];
    
    colors.forEach(color => {
      const graphics = this.add.graphics();
      graphics.fillStyle(color, 1);
      graphics.fillRect(0, 0, 8, 8);
      graphics.generateTexture(`confetti_${color}`, 8, 8);
      graphics.destroy();

      this.add.particles(width / 2, height * 0.8, `confetti_${color}`, {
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

  // Maps values to X coordinates log-scaled for better visual distribution
  private getXPositionForValue(val: number, padding: number, graphWidth: number): number {
    const guesses = this.dataReceived.guesses;
    const actual = this.dataReceived.actual;
    
    const minGuess = Math.min(...guesses, actual, val);
    const maxGuess = Math.max(...guesses, actual, val);

    // Safe fallback log scaling
    const logMin = Math.log10(Math.max(0.0001, minGuess));
    const logMax = Math.log10(Math.max(0.0001, maxGuess));
    const logVal = Math.log10(Math.max(0.0001, val));

    const range = logMax - logMin;
    if (range === 0) {
      return padding + graphWidth / 2; // Return center
    }

    const ratio = (logVal - logMin) / range;
    return padding + ratio * graphWidth;
  }
}
