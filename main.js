// Entry point: Asset baking, fixed 60fps game loop, keyboard & button wiring.

window.JJK = window.JJK || {};

(function (JJK) {
  'use strict';

  function boot() {
    const canvas = document.getElementById('game');
    const btnMoves = document.getElementById('btn-moves');
    const btnMute = document.getElementById('btn-mute');
    const btnFullscreen = document.getElementById('btn-fullscreen');

    const assets = JJK.bakeAssets();
    const engine = new JJK.GameEngine(canvas, assets, JJK.sound);

    window.addEventListener('keydown', (e) => {
      const prevent = [
        'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
        'Space', 'Tab',
      ];
      if (prevent.includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyM') {
        const muted = JJK.sound.toggleMute();
        btnMute.textContent = muted ? 'SOM: OFF [M]' : 'SOM: ON [M]';
        return;
      }
      if (e.repeat) return;
      engine.handleKeyDown(e.code);
    });

    window.addEventListener('keyup', (e) => {
      engine.handleKeyUp(e.code);
    });

    btnMoves.addEventListener('click', () => {
      if (engine.screen === 'match') {
        engine.showMoveList = !engine.showMoveList;
        engine.paused = engine.showMoveList;
        JJK.sound.playMenuConfirm();
      }
      canvas.focus();
    });

    btnMute.addEventListener('click', () => {
      const muted = JJK.sound.toggleMute();
      btnMute.textContent = muted ? 'SOM: OFF [M]' : 'SOM: ON [M]';
    });

    btnFullscreen.addEventListener('click', () => {
      const shell = document.getElementById('arcade-shell');
      if (!document.fullscreenElement) {
        shell.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    // Fixed 60fps accumulator loop
    const STEP = 1000 / 60;
    let last = performance.now();
    let acc = 0;

    function loop(now) {
      const dt = Math.min(50, now - last);
      last = now;
      acc += dt;
      while (acc >= STEP) {
        engine.tick();
        acc -= STEP;
      }
      engine.render();
      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.JJK);
