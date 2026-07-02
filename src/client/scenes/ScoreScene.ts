import { Scene } from 'phaser';

type ScoreData = {
  score: number;
};

export class ScoreScene extends Scene {
  private dataReceived!: ScoreData;

  constructor() {
    super('ScoreScene');
  }

  init(data: ScoreData) {
    this.dataReceived = data || { score: 75 };
  }

  create() {
    const { width, height } = this.scale;
    


    const scoreVal = this.dataReceived.score;
    const isPositive = scoreVal >= 0;

    // Outer glow ring
    const ring = this.add.circle(width / 2, height / 2, 80, isPositive ? 0x00ff88 : 0xff3366, 0.15);
    ring.setStrokeStyle(3, isPositive ? 0x00ff88 : 0xff3366, 0.4);

    // Points text label
    this.add.text(width / 2, height / 2 - 80, 'TOTAL SCORE', {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '20px',
      color: '#a0a0a0',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Large score number text
    const scoreText = this.add.text(width / 2, height / 2, '0', {
      fontFamily: 'Outfit, Inter, system-ui, sans-serif',
      fontSize: '96px',
      color: isPositive ? '#00ff88' : '#ff3366',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Particle setups
    const dot = this.add.graphics();
    dot.fillStyle(isPositive ? 0x00ff88 : 0xff3366, 1);
    dot.fillCircle(4, 4, 4);
    dot.generateTexture(`point_particle`, 8, 8);
    dot.destroy();

    const emitter = this.add.particles(width / 2, height / 2, 'point_particle', {
      speed: { min: 100, max: 300 },
      angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0 },
      lifespan: 1000,
      quantity: 0,
      blendMode: 'ADD',
      gravityY: 100
    });

    // Spin up tally animation
    const counter = { val: 0 };
    this.tweens.add({
      targets: counter,
      val: scoreVal,
      duration: 1000,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        const currentInt = Math.round(counter.val);
        scoreText.setText(isPositive ? `+${currentInt}` : `${currentInt}`);
        
        // Spawn small ticks of particles as the counter goes
        if (Math.random() > 0.4) {
          emitter.explode(2);
        }
      },
      onComplete: () => {
        scoreText.setText(isPositive ? `+${scoreVal}` : `${scoreVal}`);
        
        // Big final explosion of particles
        emitter.explode(25);
        
        // Final pulse tween for the text
        this.tweens.add({
          targets: [scoreText, ring],
          scale: 1.15,
          duration: 150,
          yoyo: true,
          ease: 'Quad.easeOut',
          onComplete: () => {
            this.time.delayedCall(1500, () => {
              this.game.events.emit('scoreTallyComplete');
            });
          }
        });
      }
    });
  }
}
