import { Scene } from 'phaser';

type StreakData = {
  streak: number;
};

export class StreakScene extends Scene {
  private dataReceived!: StreakData;

  constructor() {
    super('StreakScene');
  }

  init(data: StreakData) {
    this.dataReceived = data || { streak: 3 };
  }

  create() {
    const { width, height } = this.scale;
    
    // Background
    this.add.image(width / 2, height / 2, 'background');

    const streakVal = this.dataReceived.streak;
    
    // Create base flame graphic
    const flameBase = this.add.graphics();
    flameBase.fillStyle(0xff7700, 0.4);
    flameBase.fillTriangle(
      width / 2 - 40, height / 2 + 50,
      width / 2 + 40, height / 2 + 50,
      width / 2, height / 2 - 30
    );
    flameBase.fillStyle(0xffcc00, 0.6);
    flameBase.fillTriangle(
      width / 2 - 25, height / 2 + 50,
      width / 2 + 25, height / 2 + 50,
      width / 2, height / 2 - 10
    );
    
    // Animate base flame pulsing
    this.tweens.add({
      targets: flameBase,
      scaleY: 1.15,
      scaleX: 0.95,
      y: -10,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Fire particle setups
    const p = this.add.graphics();
    p.fillStyle(0xff3300, 1);
    p.fillCircle(3, 3, 3);
    p.generateTexture('fire_particle', 6, 6);
    
    const pYellow = this.add.graphics();
    pYellow.fillStyle(0xffd700, 1);
    pYellow.fillCircle(2, 2, 2);
    pYellow.generateTexture('ember_particle', 4, 4);

    p.destroy();
    pYellow.destroy();

    // Spawn rate adjusts with streak strength
    const quantity = Math.max(1, Math.min(6, Math.floor(streakVal / 3)));
    
    this.add.particles(width / 2, height / 2 + 40, 'fire_particle', {
      speedY: { min: -150, max: -50 },
      speedX: { min: -30, max: 30 },
      scale: { start: 1.5, end: 0 },
      alpha: { start: 0.8, end: 0 },
      lifespan: 1200,
      quantity,
      blendMode: 'ADD',
      frequency: 40
    });

    this.add.particles(width / 2, height / 2 + 30, 'ember_particle', {
      speedY: { min: -250, max: -100 },
      speedX: { min: -60, max: 60 },
      scale: { start: 1.2, end: 0 },
      alpha: { start: 0.9, end: 0 },
      lifespan: 800,
      quantity: quantity * 2,
      blendMode: 'ADD',
      frequency: 25
    });

    // Special spark effects for milestones
    if (streakVal >= 7) {
      const spark = this.add.graphics();
      spark.fillStyle(0xffffff, 1);
      spark.fillRect(0, 0, 4, 4);
      spark.generateTexture('sparkle_particle', 4, 4);
      spark.destroy();

      this.add.particles(width / 2, height / 2 + 30, 'sparkle_particle', {
        speed: { min: 50, max: 200 },
        angle: { min: 0, max: 360 },
        scale: { start: 1, end: 0 },
        lifespan: 1000,
        gravityY: 100,
        quantity: 2,
        blendMode: 'ADD',
        frequency: 100
      });
    }

    // Displays the streak text beautifully
    const streakEmoji = streakVal >= 14 ? '🔥🔥🔥' : streakVal >= 7 ? '🔥🔥' : '🔥';
    const textLabel = this.add.text(width / 2, height / 2 + 110, `${streakEmoji} ${streakVal} DAY STREAK`, {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '28px',
      color: '#ff7700',
      fontStyle: 'bold'
    }).setOrigin(0.5).setScale(0);

    this.tweens.add({
      targets: textLabel,
      scale: 1,
      duration: 600,
      ease: 'Back.easeOut',
      delay: 300,
      onComplete: () => {
        this.time.delayedCall(1500, () => {
          this.game.events.emit('streakComplete');
        });
      }
    });
  }
}
