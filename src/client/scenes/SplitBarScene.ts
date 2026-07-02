import { Scene } from 'phaser';

type BinaryData = {
  trueCount: number;
  falseCount: number;
  trueConfidenceAvg: number;
  falseConfidenceAvg: number;
  actual: boolean;
  userAnswer: boolean;
};

export class SplitBarScene extends Scene {
  private dataReceived!: BinaryData;

  constructor() {
    super('SplitBarScene');
  }

  init(data: BinaryData) {
    this.dataReceived = data || {
      trueCount: 75,
      falseCount: 25,
      trueConfidenceAvg: 3.5,
      falseConfidenceAvg: 2.1,
      actual: true,
      userAnswer: true
    };
  }

  create() {
    const { width, height } = this.scale;
    


    const totalCount = Math.max(1, this.dataReceived.trueCount + this.dataReceived.falseCount);
    const truePct = this.dataReceived.trueCount / totalCount;
    
    const barWidth = width * 0.7;
    const barHeight = 50;
    const barX = (width - barWidth) / 2;
    const barY = height * 0.45;
    
    // Setup background graphics
    const graphics = this.add.graphics();
    graphics.fillStyle(0x222222, 0.5);
    graphics.fillRoundedRect(barX - 4, barY - 4, barWidth + 8, barHeight + 8, 8);

    // Labels
    this.add.text(barX, barY - 40, `TRUE (${Math.round(truePct * 100)}%)`, {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '20px',
      color: '#00f0ff',
      fontStyle: 'bold'
    });

    this.add.text(barX + barWidth, barY - 40, `FALSE (${Math.round((1 - truePct) * 100)}%)`, {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '20px',
      color: '#ff3366',
      fontStyle: 'bold'
    }).setOrigin(1, 0);

    // Animate the bar filling from center outward
    const fillState = { t: 0 };
    this.tweens.add({
      targets: fillState,
      t: 1,
      duration: 1200,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        graphics.clear();
        // Redraw outer rounded container background
        graphics.fillStyle(0x222222, 0.5);
        graphics.fillRoundedRect(barX - 4, barY - 4, barWidth + 8, barHeight + 8, 8);

        const currentTrueWidth = barWidth * truePct * fillState.t;
        const currentFalseWidth = barWidth * (1 - truePct) * fillState.t;
        const centerDivider = barX + barWidth * truePct;

        // Draw True side (Cyan) starting from center going left
        if (currentTrueWidth > 0) {
          graphics.fillStyle(0x00f0ff, 0.8);
          graphics.fillRect(centerDivider - currentTrueWidth, barY, currentTrueWidth, barHeight);
        }

        // Draw False side (Magenta) starting from center going right
        if (currentFalseWidth > 0) {
          graphics.fillStyle(0xff3366, 0.8);
          graphics.fillRect(centerDivider, barY, currentFalseWidth, barHeight);
        }

        // Draw center line divider
        graphics.fillStyle(0xffffff, 0.5);
        graphics.fillRect(centerDivider - 2, barY - 5, 4, barHeight + 10);
      },
      onComplete: () => {
        this.revealTruth(barX, barY, barWidth, truePct);
      }
    });
  }

  private revealTruth(barX: number, barY: number, barWidth: number, truePct: number) {
    const { width, height } = this.scale;
    const centerDivider = barX + barWidth * truePct;
    const isActualTrue = this.dataReceived.actual;
    const isUserCorrect = this.dataReceived.userAnswer === isActualTrue;

    // Correct indicator label
    const winnerX = isActualTrue ? barX + (barWidth * truePct) / 2 : centerDivider + (barWidth * (1 - truePct)) / 2;
    const correctGlow = this.add.circle(winnerX, barY + 50 / 2, 40, isActualTrue ? 0x00ff88 : 0xff3366, 0.4);
    correctGlow.setScale(0);

    this.tweens.add({
      targets: correctGlow,
      scale: 3.5,
      alpha: 0,
      duration: 1000,
      ease: 'Quad.easeOut'
    });

    // Reveal Text Banner
    const revealText = this.add.text(width / 2, height * 0.7, `Answer is ${isActualTrue ? 'TRUE' : 'FALSE'} ✅`, {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '28px',
      color: isActualTrue ? '#00ff88' : '#ff3366',
      fontStyle: 'bold'
    }).setOrigin(0.5).setScale(0);

    this.tweens.add({
      targets: revealText,
      scale: 1,
      duration: 500,
      ease: 'Back.easeOut'
    });

    // Animate stats below
    this.time.delayedCall(800, () => {
      this.animateConfidenceStats();

      // If user was incorrect, apply a satisfying shake/crack animation
      if (!isUserCorrect) {
        this.cameras.main.shake(400, 0.015);
        // Play crack effect
        const crack = this.add.graphics();
        crack.lineStyle(3, 0xffffff, 0.8);
        const crackX = isActualTrue ? centerDivider + 20 : barX + 20;
        const crackWidth = isActualTrue ? barWidth * (1 - truePct) : barWidth * truePct;
        
        crack.beginPath();
        crack.moveTo(crackX + crackWidth / 2, barY);
        crack.lineTo(crackX + crackWidth / 2 + (Math.random() * 20 - 10), barY + 15);
        crack.lineTo(crackX + crackWidth / 2 + (Math.random() * 20 - 10), barY + 30);
        crack.lineTo(crackX + crackWidth / 2 + (Math.random() * 20 - 10), barY + 50);
        crack.strokePath();
        
        this.tweens.add({
          targets: crack,
          alpha: 0,
          duration: 1000,
          delay: 200
        });
      }
    });
  }

  private animateConfidenceStats() {
    const { width, height } = this.scale;

    const statsContainer = this.add.container(0, height * 0.85);

    const trueAvg = this.dataReceived.trueConfidenceAvg;
    const falseAvg = this.dataReceived.falseConfidenceAvg;

    const trueText = this.add.text(width * 0.25, 0, `TRUE Voter Confidence: ⭐${trueAvg}`, {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '16px',
      color: '#00f0ff'
    }).setOrigin(0.5);

    const falseText = this.add.text(width * 0.75, 0, `FALSE Voter Confidence: ⭐${falseAvg}`, {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '16px',
      color: '#ff3366'
    }).setOrigin(0.5);

    statsContainer.add([trueText, falseText]);
    statsContainer.alpha = 0;

    this.tweens.add({
      targets: statsContainer,
      alpha: 1,
      y: height * 0.8,
      duration: 600,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.time.delayedCall(1500, () => {
          this.game.events.emit('splitComplete');
        });
      }
    });
  }
}
