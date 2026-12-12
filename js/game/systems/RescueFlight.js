(function (GS) {
  'use strict';

  class RescueFlight {
    constructor(scene, status) {
      this.scene = scene;
      this.status = status;
    }

    get isPlaying() { return !!this.tween; }

    play(landing) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
      const scene = this.scene;
      const { depth } = scene.player;
      const x = landing ? landing.x - 36 : scene.player.x;
      const y = landing ? landing.y + 25 : scene.player.y;
      this.status.classList.remove('hidden');
      this.aircraft = scene.add.graphics().setDepth(4350);
      this.shadow = scene.add.ellipse(x + 94, y - 48, 70, 22, 0x071a19, 0.23).setDepth(depth - 1);
      this.dust = scene.add.particles(x + 36, y - 25, 'p_dust', {
        speed: { min: 24, max: 104 }, lifespan: 520, alpha: { start: 0.56, end: 0 },
        scale: { start: 0.72, end: 0.14 }, emitting: false,
      }).setDepth(4300);
      scene.audio.sfx('rescueFlight');
      const frame = { progress: 0 };
      let landed = false;
      const paint = () => {
        const t = frame.progress;
        const slide = Math.max(0, 1 - t / 0.7) ** 2;
        const g = this.aircraft;
        g.setPosition(x + 36 + slide * 210, y - 63 - slide * 167);
        g.clear();
        g.fillStyle(0x0e3334).fillRoundedRect(-29, -4, 40, 8, 3);
        g.fillStyle(0xf7c461).fillTriangle(-28, -10, -33, 2, -22, 2);
        g.lineStyle(3, 0x172d31).lineBetween(-15, -14, 23, -14).lineBetween(-15, 14, 23, 14);
        g.fillStyle(0xc56030).fillEllipse(3, 2, 41, 24);
        g.fillStyle(0xffad53).fillEllipse(5, -2, 42, 22);
        g.fillStyle(0x8bcec9).fillEllipse(15, -2, 17, 15);
        g.fillStyle(0xfff1d2).fillRect(-5, -10, 4, 18);
        const angle = t * Math.PI * 24;
        g.lineStyle(3, 0xdef7f2, 0.82);
        g.lineBetween(1 - Math.cos(angle) * 33, -2 - Math.sin(angle) * 24,
          1 + Math.cos(angle) * 33, -2 + Math.sin(angle) * 24);
        g.fillStyle(0x263d3d).fillCircle(1, -2, 4);
        this.shadow.setPosition(x + 36 + slide * 58, y - 25 - slide * 23);
        if (!landed && t >= 0.63) {
          landed = true;
          this.dust.explode(22);
        }
      };
      paint();
      return new Promise((resolve) => {
        this.resolve = resolve;
        this.tween = scene.tweens.add({
          targets: frame, progress: 1, duration: 1350, onUpdate: paint, onComplete: () => this.destroy(),
        });
      });
    }

    destroy() {
      const tween = this.tween, finish = this.resolve;
      this.tween = this.resolve = null;
      tween?.stop();
      this.aircraft?.destroy();
      this.shadow?.destroy();
      this.dust?.destroy();
      this.aircraft = this.shadow = this.dust = null;
      this.status.classList.add('hidden');
      finish?.();
    }
  }

  GS.RescueFlight = RescueFlight;
})(window.GS = window.GS || {});
