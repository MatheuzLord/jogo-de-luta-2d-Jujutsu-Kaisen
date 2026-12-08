// 60FPS 2D Arcade Fighting Engine (MUGEN / Hyper Dragon Ball Z style)
// Handles state machine, combat physics, hitboxes, cancels, Black Flash,
// Domain Expansions, particles, HUD, CPU AI, and pixel-perfect rendering.

window.JJK = window.JJK || {};

(function (JJK) {
  'use strict';

  const W = 426;
  const H = 240;
  const FLOOR_Y = 212;
  const STAGE_LEFT = 34;
  const STAGE_RIGHT = 392;

  const VICTORY_QUOTES = {
    yuji: 'EU NAO VOU PERDER! VOU SALVAR TODOS!',
    megumi: 'MINHAS SOMBRAS SEMPRE ENCONTRAM UM CAMINHO.',
    gojo: 'NAO SE PREOCUPE... EU SOU O MAIS FORTE.',
    nobara: 'EU SOU NOBARA KUGISAKI! NAO ME SUBESTIME!',
    sukuna: 'CONHECA O SEU LUGAR, INSETO.',
  };

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  class InputTracker {
    constructor(keymap) {
      this.keymap = keymap;
      this.down = {};
      this.prev = {};
      this.dirHistory = []; // last 18 frames of numpad-style directions relative to facing
      this.tapTimer = { left: 0, right: 0 };
      this.doubleTapDir = 0;
    }

    update(rawKeys, facing) {
      this.prev = Object.assign({}, this.down);
      const km = this.keymap;
      this.down = {
        up: !!rawKeys[km.up],
        down: !!rawKeys[km.down],
        left: !!rawKeys[km.left],
        right: !!rawKeys[km.right],
        light: !!rawKeys[km.light],
        heavy: !!rawKeys[km.heavy],
        sp1: !!rawKeys[km.sp1],
        sp2: !!rawKeys[km.sp2],
        dash: !!rawKeys[km.dash],
        super: !!rawKeys[km.super],
      };

      // Double-tap dash detection
      this.doubleTapDir = 0;
      if (this.tapTimer.left > 0) this.tapTimer.left--;
      if (this.tapTimer.right > 0) this.tapTimer.right--;

      if (this.justPressed('left')) {
        if (this.tapTimer.left > 0) {
          this.doubleTapDir = -1;
          this.tapTimer.left = 0;
        } else {
          this.tapTimer.left = 13;
        }
      }
      if (this.justPressed('right')) {
        if (this.tapTimer.right > 0) {
          this.doubleTapDir = 1;
          this.tapTimer.right = 0;
        } else {
          this.tapTimer.right = 13;
        }
      }

      // Compute relative direction (2=down, 6=forward, 4=back, 3=down-forward)
      const fwd = facing === 1 ? this.down.right : this.down.left;
      const back = facing === 1 ? this.down.left : this.down.right;
      let rel = 5;
      if (this.down.down && fwd) rel = 3;
      else if (this.down.down && back) rel = 1;
      else if (this.down.down) rel = 2;
      else if (fwd) rel = 6;
      else if (back) rel = 4;
      else if (this.down.up) rel = 8;

      this.dirHistory.push(rel);
      if (this.dirHistory.length > 18) this.dirHistory.shift();
    }

    justPressed(action) {
      return !!this.down[action] && !this.prev[action];
    }

    hasQCF() {
      // Checks for 2 -> (3) -> 6 in recent 16 frames
      const h = this.dirHistory;
      let stage = 0;
      for (let i = Math.max(0, h.length - 16); i < h.length; i++) {
        const d = h[i];
        if (stage === 0 && (d === 2 || d === 1)) stage = 1;
        else if (stage === 1 && (d === 3 || d === 6)) stage = d === 6 ? 3 : 2;
        else if (stage === 2 && d === 6) stage = 3;
      }
      return stage === 3;
    }

    clearHistory() {
      this.dirHistory.length = 0;
    }
  }

  class Fighter {
    constructor(slot, charId, variant, assets) {
      this.slot = slot; // 1 or 2
      this.charId = charId;
      this.variant = variant;
      this.spec = JJK.FIGHTER_SPECS[charId];
      this.art = assets.fighters[charId];
      this.sprites = this.art.variants[variant];

      this.reset(slot === 1 ? 128 : 298, slot === 1 ? 1 : -1);
      this.wins = 0;
      this.meter = 0; // persists across rounds! (0..300)
    }

    reset(x, facing) {
      this.x = x;
      this.y = FLOOR_Y;
      this.vx = 0;
      this.vy = 0;
      this.facing = facing;
      this.hp = this.spec.maxHp;
      this.trailHp = this.spec.maxHp;
      this.state = 'idle'; // idle, walk, crouch, jump, dash, block, hit, knockdown, attack, win
      this.stateTimer = 0;
      this.animName = 'idle';
      this.animTick = 0;
      this.hitstun = 0;
      this.blockstun = 0;
      this.invuln = 0;
      this.dashCooldown = 0;
      this.crouching = false;

      this.currentMove = null;
      this.moveFrame = 0;
      this.moveHit = false;
      this.projSpawned = false;

      this.comboCount = 0;
      this.comboDamage = 0;
      this.comboDisplayTimer = 0;
      this.juggleHits = 0;
      this.flashFrames = 0;
    }

    get grounded() {
      return this.y >= FLOOR_Y - 0.5;
    }

    getHurtbox() {
      if (this.state === 'knockdown' && !this.grounded) {
        return { x: this.x - 24, y: this.y - 64, w: 48, h: 52 };
      }
      if (this.state === 'knockdown') {
        return { x: this.x - 28, y: this.y - 20, w: 56, h: 20 };
      }
      if (this.crouching) {
        return { x: this.x - 20, y: this.y - 68, w: 40, h: 68 };
      }
      return { x: this.x - 19, y: this.y - 102, w: 38, h: 102 };
    }

    getPushbox() {
      return { x: this.x - 18, y: this.y - 92, w: 36, h: 92 };
    }
  }

  class GameEngine {
    constructor(canvas, assets, sound) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;
      this.assets = assets;
      this.sound = sound;

      this.screen = 'title'; // 'title' | 'select' | 'vs' | 'match'
      this.mode = 'cpu'; // 'cpu' | 'pvp' | 'training'
      this.difficulty = 'normal'; // 'easy' | 'normal' | 'hard'
      this.paused = false;
      this.showMoveList = false;

      this.titleCursor = 0;
      this.selectStep = 0; // 0: P1 char, 1: P2/CPU char, 2: Stage
      this.p1Pick = 0;
      this.p2Pick = 4; // Sukuna default opponent
      this.stagePick = 0;
      this.stageIds = ['valley', 'shibuya', 'shrine'];

      this.vsTimer = 0;
      this.frame = 0;

      // Raw keyboard map
      this.rawKeys = {};
      this.p1Input = new InputTracker({
        up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD',
        light: 'KeyU', heavy: 'KeyI', sp1: 'KeyJ', sp2: 'KeyK',
        dash: 'KeyL', super: 'KeyO',
      });
      this.p2Input = new InputTracker({
        up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
        light: 'Numpad1', heavy: 'Numpad2', sp1: 'Numpad4', sp2: 'Numpad5',
        dash: 'Numpad6', super: 'Numpad3',
      });
      // Alternative P2 keys on main keyboard if user has no Numpad (7/8/9/0/minus/P or Comma/Period/Slash)
      this.p2AltMap = {
        Numpad1: ['Numpad1', 'Comma'],
        Numpad2: ['Numpad2', 'Period'],
        Numpad4: ['Numpad4', 'Slash'],
        Numpad5: ['Numpad5', 'Semicolon'],
        Numpad6: ['Numpad6', 'Quote'],
        Numpad3: ['Numpad3', 'BracketRight'],
      };

      // Match state
      this.f1 = null;
      this.f2 = null;
      this.stageId = 'valley';
      this.round = 1;
      this.timer = 99;
      this.timerFrames = 0;
      this.matchPhase = 'intro'; // 'intro' | 'fight' | 'ko' | 'victory'
      this.phaseTimer = 0;
      this.winner = null;

      // Juice / VFX state
      this.hitstop = 0;
      this.superFreeze = 0;
      this.superCutIn = null;
      this.blackFlashTimer = 0;
      this.shake = 0;
      this.projectiles = [];
      this.delayedHits = [];
      this.particles = [];
      this.afterimages = [];
      this.slashEffects = [];
      this.ambientParticles = [];
      this.domain = null; // { ownerSlot, id, timer, maxTimer }

      // AI state
      this.aiTimer = 0;
      this.aiAction = 'idle';
      this.aiVirtualKeys = {};

      this.initAmbientParticles();
    }

    initAmbientParticles() {
      this.ambientParticles = [];
      for (let i = 0; i < 24; i++) {
        this.ambientParticles.push({
          x: Math.random() * W,
          y: Math.random() * (FLOOR_Y - 10),
          vx: -0.25 - Math.random() * 0.4,
          vy: 0.2 + Math.random() * 0.45,
          size: Math.random() > 0.6 ? 2 : 1,
        });
      }
    }

    handleKeyDown(code) {
      this.rawKeys[code] = true;

      // Menu shortcuts
      if (code === 'Tab') {
        if (this.screen === 'match') {
          this.showMoveList = !this.showMoveList;
          this.paused = this.showMoveList;
          this.sound.playMenuConfirm();
        }
        return true;
      }

      if (code === 'Escape') {
        if (this.screen === 'match') {
          this.paused = !this.paused;
          if (!this.paused) this.showMoveList = false;
          this.sound.playMenuMove();
        } else if (this.screen === 'select') {
          if (this.selectStep > 0) {
            this.selectStep--;
            this.sound.playMenuMove();
          } else {
            this.screen = 'title';
            this.sound.playMenuMove();
          }
        }
        return true;
      }

      if (this.screen === 'title') {
        this.handleTitleKey(code);
        return true;
      }
      if (this.screen === 'select') {
        this.handleSelectKey(code);
        return true;
      }
      if (this.screen === 'vs') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyU' || code === 'KeyJ') {
          this.startMatch();
        }
        return true;
      }
      if (this.screen === 'match' && this.paused) {
        this.handlePauseKey(code);
        return true;
      }
      if (this.screen === 'match' && this.matchPhase === 'victory') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyU') {
          this.sound.playMenuConfirm();
          this.startMatch();
        } else if (code === 'KeyI' || code === 'Backspace') {
          this.sound.playMenuMove();
          this.screen = 'select';
          this.selectStep = 0;
          this.sound.setBGM('menu');
        }
        return true;
      }
      return false;
    }

    handleKeyUp(code) {
      this.rawKeys[code] = false;
    }

    handleTitleKey(code) {
      const items = 4; // VS CPU, 2P LOCAL, TREINO, DIFICULDADE
      if (code === 'ArrowUp' || code === 'KeyW') {
        this.titleCursor = (this.titleCursor + items - 1) % items;
        this.sound.playMenuMove();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.titleCursor = (this.titleCursor + 1) % items;
        this.sound.playMenuMove();
      } else if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
        if (this.titleCursor === 3) {
          const diffs = ['easy', 'normal', 'hard'];
          const dir = (code === 'ArrowRight' || code === 'KeyD') ? 1 : -1;
          const idx = (diffs.indexOf(this.difficulty) + dir + diffs.length) % diffs.length;
          this.difficulty = diffs[idx];
          this.sound.playMenuMove();
        }
      } else if (code === 'Enter' || code === 'Space' || code === 'KeyU' || code === 'KeyJ') {
        this.sound.ensure();
        this.sound.playMenuConfirm();
        this.sound.setBGM('menu');
        if (this.titleCursor === 0) {
          this.mode = 'cpu';
          this.screen = 'select';
          this.selectStep = 0;
        } else if (this.titleCursor === 1) {
          this.mode = 'pvp';
          this.screen = 'select';
          this.selectStep = 0;
        } else if (this.titleCursor === 2) {
          this.mode = 'training';
          this.screen = 'select';
          this.selectStep = 0;
        } else if (this.titleCursor === 3) {
          const diffs = ['easy', 'normal', 'hard'];
          this.difficulty = diffs[(diffs.indexOf(this.difficulty) + 1) % diffs.length];
        }
      }
    }

    handleSelectKey(code) {
      const roster = JJK.ROSTER_ORDER;
      if (this.selectStep === 0) {
        if (code === 'KeyA' || code === 'ArrowLeft') {
          this.p1Pick = (this.p1Pick + roster.length - 1) % roster.length;
          this.sound.playMenuMove();
        } else if (code === 'KeyD' || code === 'ArrowRight') {
          this.p1Pick = (this.p1Pick + 1) % roster.length;
          this.sound.playMenuMove();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyU' || code === 'KeyJ') {
          this.selectStep = 1;
          this.sound.playMenuConfirm();
        }
      } else if (this.selectStep === 1) {
        const left = this.mode === 'pvp' ? (code === 'ArrowLeft' || code === 'KeyA') : (code === 'KeyA' || code === 'ArrowLeft');
        const right = this.mode === 'pvp' ? (code === 'ArrowRight' || code === 'KeyD') : (code === 'KeyD' || code === 'ArrowRight');
        if (left) {
          this.p2Pick = (this.p2Pick + roster.length - 1) % roster.length;
          this.sound.playMenuMove();
        } else if (right) {
          this.p2Pick = (this.p2Pick + 1) % roster.length;
          this.sound.playMenuMove();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyU' || code === 'KeyJ' || code === 'Numpad1') {
          this.selectStep = 2;
          this.sound.playMenuConfirm();
        }
      } else if (this.selectStep === 2) {
        if (code === 'KeyA' || code === 'ArrowLeft') {
          this.stagePick = (this.stagePick + this.stageIds.length - 1) % this.stageIds.length;
          this.sound.playMenuMove();
        } else if (code === 'KeyD' || code === 'ArrowRight') {
          this.stagePick = (this.stagePick + 1) % this.stageIds.length;
          this.sound.playMenuMove();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyU' || code === 'KeyJ') {
          this.sound.playMenuConfirm();
          this.enterVS();
        }
      }
    }

    handlePauseKey(code) {
      if (code === 'Enter' || code === 'Space') {
        this.paused = false;
        this.showMoveList = false;
        this.sound.playMenuConfirm();
      } else if (code === 'KeyR') {
        this.paused = false;
        this.showMoveList = false;
        this.startMatch();
      } else if (code === 'KeyC') {
        this.paused = false;
        this.showMoveList = false;
        this.screen = 'select';
        this.selectStep = 0;
        this.sound.setBGM('menu');
      }
    }

    enterVS() {
      const c1 = JJK.ROSTER_ORDER[this.p1Pick];
      const c2 = JJK.ROSTER_ORDER[this.p2Pick];
      const v2 = c1 === c2 ? 'p2' : 'p1';
      this.f1 = new Fighter(1, c1, 'p1', this.assets);
      this.f2 = new Fighter(2, c2, v2, this.assets);
      this.stageId = this.stageIds[this.stagePick];
      this.screen = 'vs';
      this.vsTimer = 105;
    }

    startMatch() {
      const c1 = JJK.ROSTER_ORDER[this.p1Pick];
      const c2 = JJK.ROSTER_ORDER[this.p2Pick];
      const v2 = c1 === c2 ? 'p2' : 'p1';
      this.f1 = new Fighter(1, c1, 'p1', this.assets);
      this.f2 = new Fighter(2, c2, v2, this.assets);
      if (this.mode === 'training') {
        this.f1.meter = 300;
        this.f2.meter = 300;
      }
      this.round = 1;
      this.screen = 'match';
      this.paused = false;
      this.showMoveList = false;
      this.startRound();
    }

    startRound() {
      this.f1.reset(128, 1);
      this.f2.reset(298, -1);
      this.timer = 99;
      this.timerFrames = 0;
      this.matchPhase = 'intro';
      this.phaseTimer = 92;
      this.winner = null;
      this.projectiles = [];
      this.delayedHits = [];
      this.particles = [];
      this.afterimages = [];
      this.slashEffects = [];
      this.domain = null;
      this.hitstop = 0;
      this.superFreeze = 0;
      this.blackFlashTimer = 0;
      this.sound.setBGM('battle');
      this.sound.playRoundStart();
    }

    getEffectiveRawKeys(isP2) {
      if (!isP2) return this.rawKeys;
      if (this.mode === 'cpu') return this.aiVirtualKeys;
      if (this.mode === 'training') return {};
      // Combine Numpad + Alt keys for P2
      const out = Object.assign({}, this.rawKeys);
      Object.keys(this.p2AltMap).forEach((primary) => {
        const alts = this.p2AltMap[primary];
        out[primary] = alts.some((k) => !!this.rawKeys[k]);
      });
      return out;
    }

    tick() {
      this.frame++;
      this.updateAmbient();

      if (this.screen === 'vs') {
        this.vsTimer--;
        if (this.vsTimer <= 0) this.startMatch();
        return;
      }

      if (this.screen !== 'match' || this.paused) return;

      if (this.blackFlashTimer > 0) this.blackFlashTimer--;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.8);

      if (this.superFreeze > 0) {
        this.superFreeze--;
        this.updateParticles();
        return;
      }

      if (this.hitstop > 0) {
        this.hitstop--;
        this.updateParticles();
        return;
      }

      this.phaseTimer = Math.max(0, this.phaseTimer - 1);

      if (this.matchPhase === 'intro') {
        if (this.phaseTimer <= 0) {
          this.matchPhase = 'fight';
        }
        this.animateIdleOnly(this.f1);
        this.animateIdleOnly(this.f2);
        return;
      }

      if (this.matchPhase === 'ko') {
        this.updateFighterPhysicsOnly(this.f1);
        this.updateFighterPhysicsOnly(this.f2);
        this.updateParticles();
        if (this.phaseTimer <= 0) {
          if (this.f1.wins >= 2 || this.f2.wins >= 2) {
            this.matchPhase = 'victory';
            this.winner = this.f1.wins >= 2 ? this.f1 : this.f2;
            this.winner.state = 'win';
            this.winner.animName = 'win';
            this.sound.setBGM('menu');
          } else {
            this.round++;
            this.startRound();
          }
        }
        return;
      }

      if (this.matchPhase === 'victory') {
        if (this.winner) this.winner.animTick++;
        this.updateParticles();
        return;
      }

      // Active Fight Phase
      if (this.mode !== 'training') {
        this.timerFrames++;
        if (this.timerFrames >= 60) {
          this.timerFrames = 0;
          if (this.timer > 0) this.timer--;
          if (this.timer === 0) {
            this.resolveTimeOver();
            return;
          }
        }
      } else {
        // Training mode auto-regen when not in hitstun
        if (this.f2.hitstun === 0 && this.f2.state !== 'knockdown' && this.f2.hp < this.f2.spec.maxHp) {
          this.f2.hp = Math.min(this.f2.spec.maxHp, this.f2.hp + 8);
        }
        if (this.f1.meter < 300) this.f1.meter = Math.min(300, this.f1.meter + 1);
      }

      // Update AI & Inputs
      if (this.mode === 'cpu') {
        this.updateAI();
      }
      this.p1Input.update(this.getEffectiveRawKeys(false), this.f1.facing);
      this.p2Input.update(this.getEffectiveRawKeys(true), this.f2.facing);

      this.updateFighter(this.f1, this.f2, this.p1Input);
      this.updateFighter(this.f2, this.f1, this.p2Input);

      this.resolvePushboxes();
      this.updateProjectiles();
      this.updateDelayedHits();
      this.updateDomain();
      this.updateParticles();

      // Check KO
      if (this.mode !== 'training' && (this.f1.hp <= 0 || this.f2.hp <= 0)) {
        this.triggerKO();
      }
    }

    animateIdleOnly(f) {
      f.animTick++;
      f.animName = 'idle';
    }

    updateFighterPhysicsOnly(f) {
      f.animTick++;
      if (!f.grounded) {
        f.vy += f.spec.gravity;
        f.x += f.vx;
        f.y += f.vy;
        if (f.y >= FLOOR_Y) {
          f.y = FLOOR_Y;
          f.vy = 0;
          f.vx *= 0.4;
          this.spawnDust(f.x, FLOOR_Y, 6);
        }
      } else {
        f.vx *= 0.78;
        f.x += f.vx;
      }
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
      f.trailHp += (f.hp - f.trailHp) * 0.12;
    }

    updateFighter(f, opp, input) {
      f.animTick++;
      f.stateTimer++;
      if (f.invuln > 0) f.invuln--;
      if (f.dashCooldown > 0) f.dashCooldown--;
      if (f.flashFrames > 0) f.flashFrames--;
      if (f.comboDisplayTimer > 0) f.comboDisplayTimer--;
      f.trailHp += (f.hp - f.trailHp) * 0.1;

      // Reset opponent combo counter if defender recovered
      if (opp.comboCount > 0 && f.hitstun <= 0 && f.state !== 'knockdown' && f.grounded) {
        opp.comboCount = 0;
        opp.comboDamage = 0;
      }

      // Auto-face when idle/walk/crouch on ground
      if (f.grounded && (f.state === 'idle' || f.state === 'walk' || f.state === 'crouch')) {
        f.facing = opp.x >= f.x ? 1 : -1;
      }

      // Hitstun & Knockdown handling
      if (f.state === 'hit') {
        f.hitstun--;
        f.x += f.vx;
        if (!f.grounded) {
          f.vy += f.spec.gravity * 0.88;
          f.y += f.vy;
          if (f.y >= FLOOR_Y) {
            f.y = FLOOR_Y;
            f.vy = 0;
            f.vx *= 0.5;
            f.state = 'idle';
            f.animName = 'idle';
          }
        } else {
          f.vx *= 0.8;
        }
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
        if (f.hitstun <= 0 && f.grounded) {
          f.state = 'idle';
          f.animName = 'idle';
        }
        return;
      }

      if (f.state === 'knockdown') {
        f.x += f.vx;
        if (!f.grounded) {
          f.vy += f.spec.gravity;
          f.y += f.vy;
          // Wall bounce check
          if ((f.x <= STAGE_LEFT + 2 || f.x >= STAGE_RIGHT - 2) && f.wallBouncePending) {
            f.wallBouncePending = false;
            f.vx = -f.vx * 0.55;
            f.vy = -4.0;
            this.shake = 7;
            this.sound.playHit(true);
            this.spawnSpark(f.x, f.y - 32, '#f8fafc', 10);
          }
          if (f.y >= FLOOR_Y) {
            f.y = FLOOR_Y;
            f.vy = 0;
            f.vx *= 0.35;
            f.stateTimer = 0;
            this.shake = Math.max(this.shake, 4);
            this.spawnDust(f.x, FLOOR_Y, 8);
          }
        } else {
          f.vx *= 0.75;
          if (f.stateTimer > 28) {
            f.state = 'idle';
            f.animName = 'idle';
            f.invuln = 14;
            f.juggleHits = 0;
          }
        }
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
        return;
      }

      if (f.state === 'block') {
        f.blockstun--;
        f.x += f.vx;
        f.vx *= 0.78;
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
        f.animName = f.crouching ? 'crouch_block' : 'block';
        if (f.blockstun <= 0) {
          f.state = f.crouching ? 'crouch' : 'idle';
        }
        return;
      }

      if (f.state === 'dash') {
        f.x += f.vx;
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
        if (this.frame % 2 === 0) this.spawnAfterimage(f, f.art.theme);
        if (f.stateTimer >= 11) {
          f.vx *= 0.4;
          f.state = 'idle';
          f.animName = 'idle';
        }
        return;
      }

      // Active Attack Move Execution
      if (f.state === 'attack' && f.currentMove) {
        const m = f.currentMove;
        f.moveFrame++;
        f.animName = m.anim;

        // Motion during attack
        if (m.velX && f.moveFrame >= Math.max(1, m.startup - 2) && f.moveFrame <= m.startup + m.active) {
          f.x += m.velX * f.facing;
        }
        if (m.velY && f.moveFrame === m.startup) {
          f.vy = m.velY;
        }
        if (!f.grounded || f.vy < 0) {
          f.vy += f.spec.gravity;
          f.y += f.vy;
          if (f.y >= FLOOR_Y) {
            f.y = FLOOR_Y;
            f.vy = 0;
            if (m.anim === 'air_attack') {
              f.state = 'idle';
              f.currentMove = null;
              return;
            }
          }
        }
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));

        // Afterimage on specials/supers
        if ((m.blackFlash || m.isSuper) && f.moveFrame % 2 === 0) {
          this.spawnAfterimage(f, f.art.theme);
        }

        // Spawn projectile on first active frame
        if (m.projectile && !f.projSpawned && f.moveFrame === m.startup) {
          f.projSpawned = true;
          this.spawnProjectile(f, m.projectile);
        }

        // Domain activation on super startup
        if (m.activatesDomain && f.moveFrame === m.startup) {
          this.activateDomain(f);
        }

        // Active hitbox check
        if (m.box && !f.moveHit && f.moveFrame >= m.startup && f.moveFrame < m.startup + m.active) {
          const hb = {
            x: f.facing === 1 ? f.x + m.box.x : f.x - m.box.x - m.box.w,
            y: f.y + m.box.y,
            w: m.box.w,
            h: m.box.h,
          };
          if (rectsOverlap(hb, opp.getHurtbox()) && opp.invuln <= 0) {
            f.moveHit = true;
            this.applyHit(f, opp, m, true);
          }
        }

        // Cancel chains (Magic Series: Light -> Heavy / Sweep / Launcher / Special / Super; Heavy -> Special / Super)
        if (f.moveHit) {
          if (m.jumpCancel && input.down.up) {
            f.vy = f.spec.jumpVel * 1.08;
            f.vx = (input.down.right ? 1 : (input.down.left ? -1 : 0)) * f.spec.walkSpeed;
            f.state = 'jump';
            f.currentMove = null;
            this.spawnDust(f.x, FLOOR_Y, 5);
            return;
          }
          if (m.cancellable && this.tryAttackInputs(f, input, true)) {
            return;
          }
        }

        const total = m.startup + m.active + m.recovery;
        if (f.moveFrame >= total) {
          f.currentMove = null;
          f.state = f.grounded ? 'idle' : 'jump';
          f.animName = f.grounded ? 'idle' : 'jump';
        }
        return;
      }

      // Free Movement & Input Checks
      if (!f.grounded) {
        f.vy += f.spec.gravity;
        f.x += f.vx;
        f.y += f.vy;
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
        f.animName = 'jump';

        if (input.justPressed('light') || input.justPressed('heavy')) {
          this.startMove(f, 'air_attack');
          return;
        }

        if (f.y >= FLOOR_Y) {
          f.y = FLOOR_Y;
          f.vy = 0;
          f.vx = 0;
          f.state = 'idle';
          f.animName = 'idle';
          this.spawnDust(f.x, FLOOR_Y, 4);
        }
        return;
      }

      // Grounded checks: Super / Specials / Normals
      if (this.tryAttackInputs(f, input, false)) return;

      // Dash (L or double tap)
      const moveDir = (input.down.right ? 1 : 0) - (input.down.left ? 1 : 0);
      if ((input.justPressed('dash') || input.doubleTapDir !== 0) && f.dashCooldown <= 0) {
        const dashDir = input.doubleTapDir !== 0 ? input.doubleTapDir : (moveDir !== 0 ? moveDir : f.facing);
        f.state = 'dash';
        f.stateTimer = 0;
        f.animName = 'dash';
        f.vx = dashDir * f.spec.dashSpeed * (dashDir === f.facing ? 1 : 0.85);
        f.invuln = 6;
        f.dashCooldown = 18;
        this.sound.playDash();
        this.spawnDust(f.x, FLOOR_Y, 5);
        return;
      }

      // Jump
      if (input.down.up) {
        f.vy = f.spec.jumpVel;
        f.vx = moveDir * f.spec.walkSpeed * 1.05;
        f.state = 'jump';
        f.animName = 'jump';
        f.crouching = false;
        this.spawnDust(f.x, FLOOR_Y, 5);
        return;
      }

      // Crouch
      if (input.down.down) {
        f.crouching = true;
        f.state = 'crouch';
        f.animName = 'crouch';
        f.vx = 0;
        return;
      }
      f.crouching = false;

      // Walk
      if (moveDir !== 0) {
        const isFwd = moveDir === f.facing;
        const speedMul = (this.domain && this.domain.id === 'unlimited_void' && this.domain.ownerSlot !== f.slot) ? 0.68 : 1;
        f.vx = moveDir * (isFwd ? f.spec.walkSpeed : f.spec.backSpeed) * speedMul;
        f.x += f.vx;
        f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
        f.state = 'walk';
        f.animName = isFwd ? 'walk_f' : 'walk_b';
      } else {
        f.vx = 0;
        f.state = 'idle';
        f.animName = 'idle';
      }
    }

    tryAttackInputs(f, input, isCancel) {
      const fwd = f.facing === 1 ? input.down.right : input.down.left;
      const down = input.down.down;

      // 1. Super / Domain Expansion: O or (sp1 + sp2)
      const superPressed = input.justPressed('super') || (input.down.sp1 && input.justPressed('sp2')) || (input.down.sp2 && input.justPressed('sp1'));
      if (superPressed && f.meter >= 100) {
        f.meter -= 100;
        this.triggerSuperFreeze(f);
        this.startMove(f, 'super');
        return true;
      }

      // 2. Quarter Circle Forward + Light/Heavy (Classic MUGEN input!)
      if (input.hasQCF() && (input.justPressed('light') || input.justPressed('heavy'))) {
        input.clearHistory();
        this.startMove(f, input.justPressed('heavy') ? 'special2' : 'special1');
        return true;
      }

      // 3. Dedicated Special Keys
      if (input.justPressed('sp1')) {
        this.startMove(f, fwd ? 'special2' : 'special1');
        return true;
      }
      if (input.justPressed('sp2')) {
        if (down && !isCancel) {
          this.startMove(f, 'launcher');
        } else if (down && isCancel) {
          this.startMove(f, 'launcher');
        } else {
          this.startMove(f, 'special3');
        }
        return true;
      }

      // 4. Normals (with cancel chains)
      if (!isCancel) {
        if (input.justPressed('heavy')) {
          this.startMove(f, down ? 'crouch_kick' : 'heavy');
          return true;
        }
        if (input.justPressed('light')) {
          this.startMove(f, 'light');
          return true;
        }
      } else {
        const curAnim = f.currentMove ? f.currentMove.anim : '';
        if (curAnim === 'light' && input.justPressed('heavy')) {
          this.startMove(f, down ? 'crouch_kick' : 'heavy');
          return true;
        }
      }
      return false;
    }

    startMove(f, moveName) {
      const m = f.spec.moves[moveName];
      if (!m) return;
      f.state = 'attack';
      f.currentMove = m;
      f.moveFrame = 0;
      f.moveHit = false;
      f.projSpawned = false;
      f.crouching = moveName === 'crouch_kick';
      f.animName = m.anim;
      f.animTick = 0;
      if (m.invulnFrames) f.invuln = m.invulnFrames;

      if (m.projectile) {
        this.sound.playEnergy();
      } else if (moveName === 'special2' || moveName === 'special3') {
        this.sound.playSlash();
      } else {
        this.sound.playSwing();
      }
    }

    triggerSuperFreeze(f) {
      this.superFreeze = 34;
      this.superCutIn = {
        slot: f.slot,
        charId: f.charId,
        variant: f.variant,
        name: f.spec.domainName,
        theme: f.art.theme,
      };
      this.sound.playDomain();
      this.shake = 6;
    }

    activateDomain(f) {
      this.domain = {
        ownerSlot: f.slot,
        id: f.spec.domainId,
        name: f.spec.domainName,
        theme: f.art.theme,
        timer: 420,
        maxTimer: 420,
        tickCounter: 0,
      };
      this.sound.setBGM('domain');
    }

    spawnProjectile(f, projSpec) {
      this.projectiles.push({
        ownerSlot: f.slot,
        facing: f.facing,
        x: f.x + f.facing * 36,
        y: f.y + projSpec.yOffset,
        vx: projSpec.vx * f.facing,
        vy: projSpec.vy || 0,
        w: projSpec.w,
        h: projSpec.h,
        spec: projSpec,
        life: projSpec.life,
        hitCooldown: 0,
      });
    }

    applyHit(attacker, defender, move, isDirectMelee) {
      const defInput = defender.slot === 1 ? this.p1Input : this.p2Input;
      const holdingBack = defender.facing === 1 ? defInput.down.left : defInput.down.right;
      const holdingDown = defInput.down.down;
      const canBlock = defender.grounded &&
        (defender.state === 'idle' || defender.state === 'walk' || defender.state === 'crouch' || defender.state === 'block') &&
        holdingBack;

      let blocked = false;
      if (canBlock) {
        if (move.hitType === 'low' && holdingDown) blocked = true;
        else if (move.hitType === 'overhead' && !holdingDown) blocked = true;
        else if (move.hitType !== 'low' && move.hitType !== 'overhead') blocked = true;
      }

      const hitX = (attacker.x + defender.x) * 0.5;
      const hitY = defender.y - (defender.crouching ? 36 : 64);

      if (blocked) {
        defender.hp = Math.max(1, defender.hp - (move.chip || 0));
        defender.state = 'block';
        defender.crouching = holdingDown;
        defender.blockstun = move.blockstun || 12;
        defender.vx = -defender.facing * (move.push || 3) * 0.7;
        attacker.meter = Math.min(300, attacker.meter + Math.ceil((move.meterGain || 6) * 0.5));
        defender.meter = Math.min(300, defender.meter + 5);
        this.hitstop = Math.max(3, Math.floor((move.hitstop || 6) * 0.6));
        this.sound.playBlock();
        this.spawnSpark(hitX, hitY, '#38bdf8', 7);
        return;
      }

      // Compute damage with combo scaling + domain buff
      let dmg = move.damage;
      if (attacker.comboCount > 0) {
        const scale = Math.max(0.45, 1 - attacker.comboCount * 0.08);
        dmg = Math.round(dmg * scale);
      }
      if (this.domain && this.domain.ownerSlot === attacker.slot) {
        dmg = Math.round(dmg * 1.15);
      }

      defender.hp = Math.max(0, defender.hp - dmg);
      defender.flashFrames = 6;
      attacker.comboCount++;
      attacker.comboDamage += dmg;
      attacker.comboDisplayTimer = 90;
      attacker.meter = Math.min(300, attacker.meter + (move.meterGain || 8));
      defender.meter = Math.min(300, defender.meter + 6);

      const launchVel = move.launch || 0;
      const shouldKnockdown = !!move.knockdown || (!defender.grounded && defender.juggleHits >= 4);

      if (!defender.grounded || launchVel < -2.5 || shouldKnockdown) {
        defender.juggleHits++;
        defender.state = shouldKnockdown ? 'knockdown' : 'hit';
        defender.animName = shouldKnockdown ? 'knockdown' : 'hit';
        defender.vy = launchVel !== 0 ? launchVel : -3.4;
        defender.vx = -defender.facing * (move.push || 3.5) * 0.75;
        defender.hitstun = move.hitstun || 22;
        defender.wallBouncePending = !!move.wallBounce;
        if (defender.grounded && defender.vy < 0) defender.y -= 2;
      } else {
        defender.state = 'hit';
        defender.animName = 'hit';
        defender.hitstun = move.hitstun || 16;
        defender.vx = -defender.facing * (move.push || 3.0);
      }

      this.hitstop = move.hitstop || 7;
      this.shake = Math.max(this.shake, move.blackFlash ? 11 : (dmg >= 90 ? 7 : 3));

      if (move.blackFlash) {
        this.blackFlashTimer = 9;
        this.sound.playBlackFlash();
        this.spawnBlackFlashSparks(hitX, hitY);
      } else {
        this.sound.playHit(dmg >= 80);
        this.spawnSpark(hitX, hitY, attacker.art.theme, dmg >= 80 ? 12 : 8);
      }

      // Yuji Divergent Fist delayed second cursed impact!
      if (isDirectMelee && move.spawnsDivergent) {
        this.delayedHits.push({
          timer: 15,
          attacker,
          defender,
          x: defender.x,
          y: defender.y - 40,
        });
      }
    }

    updateDelayedHits() {
      for (let i = this.delayedHits.length - 1; i >= 0; i--) {
        const d = this.delayedHits[i];
        d.timer--;
        if (d.timer <= 0) {
          this.delayedHits.splice(i, 1);
          if (d.defender.hp > 0) {
            this.applyHit(d.attacker, d.defender, {
              damage: 52, chip: 6, hitstun: 22, blockstun: 12, hitstop: 8,
              meterGain: 10, push: 4.5, launch: -2.4, hitType: 'mid',
            }, false);
            this.spawnSpark(d.defender.x, d.defender.y - 40, '#38bdf8', 14);
          }
        }
      }
    }

    updateProjectiles() {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.hitCooldown > 0) p.hitCooldown--;

        // Trail particle
        if (this.frame % 2 === 0) {
          this.particles.push({
            x: p.x + (Math.random() - 0.5) * 8,
            y: p.y + (Math.random() - 0.5) * 8,
            vx: -p.vx * 0.2,
            vy: (Math.random() - 0.5) * 0.6,
            life: 10,
            maxLife: 10,
            size: p.spec.type === 'purple' ? 4 : 2,
            color: p.spec.color,
          });
        }

        const attacker = p.ownerSlot === 1 ? this.f1 : this.f2;
        const defender = p.ownerSlot === 1 ? this.f2 : this.f1;
        const box = { x: p.x - p.w * 0.5, y: p.y - p.h * 0.5, w: p.w, h: p.h };

        if (p.hitCooldown === 0 && defender.invuln <= 0 && rectsOverlap(box, defender.getHurtbox())) {
          this.applyHit(attacker, defender, p.spec, false);
          if (p.spec.pierce) {
            p.hitCooldown = 8;
          } else {
            this.projectiles.splice(i, 1);
            continue;
          }
        }

        if (p.life <= 0 || p.x < -40 || p.x > W + 40 || p.y > FLOOR_Y + 12) {
          this.projectiles.splice(i, 1);
        }
      }
    }

    updateDomain() {
      if (!this.domain) return;
      this.domain.timer--;
      this.domain.tickCounter++;

      const owner = this.domain.ownerSlot === 1 ? this.f1 : this.f2;
      const opp = this.domain.ownerSlot === 1 ? this.f2 : this.f1;

      // Malevolent Shrine periodic slash hazard
      if (this.domain.id === 'malevolent_shrine' && this.domain.tickCounter % 48 === 0 && opp.hp > 1 && opp.invuln <= 0) {
        this.slashEffects.push({ x: opp.x, y: opp.y - 36, life: 12, color: '#ef4444' });
        this.sound.playSlash();
        opp.hp = Math.max(1, opp.hp - 18);
        opp.flashFrames = 4;
        this.spawnSpark(opp.x, opp.y - 36, '#ef4444', 6);
      }

      // Chimera Shadow Garden periodic shadow spike
      if (this.domain.id === 'chimera_shadow' && this.domain.tickCounter % 62 === 0 && opp.grounded && opp.hp > 1 && opp.invuln <= 0) {
        this.slashEffects.push({ x: opp.x, y: FLOOR_Y - 18, life: 14, color: '#14b8a6' });
        opp.hp = Math.max(1, opp.hp - 16);
        opp.flashFrames = 4;
        this.spawnSpark(opp.x, FLOOR_Y - 16, '#14b8a6', 7);
      }

      if (this.domain.timer <= 0) {
        this.domain = null;
        if (this.matchPhase === 'fight') this.sound.setBGM('battle');
      }
    }

    resolvePushboxes() {
      if (this.f1.state === 'dash' || this.f2.state === 'dash') return;
      const b1 = this.f1.getPushbox();
      const b2 = this.f2.getPushbox();
      if (!rectsOverlap(b1, b2)) return;

      const overlapX = Math.min(b1.x + b1.w, b2.x + b2.w) - Math.max(b1.x, b2.x);
      if (overlapX > 0) {
        const half = overlapX * 0.5;
        if (this.f1.x <= this.f2.x) {
          this.f1.x -= half;
          this.f2.x += half;
        } else {
          this.f1.x += half;
          this.f2.x -= half;
        }
        this.f1.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.f1.x));
        this.f2.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.f2.x));
      }
    }

    triggerKO() {
      this.matchPhase = 'ko';
      this.phaseTimer = 115;
      this.hitstop = 14;
      this.shake = 12;
      this.domain = null;
      this.sound.playKO();

      if (this.f1.hp <= 0 && this.f2.hp <= 0) {
        this.f1.state = 'knockdown';
        this.f2.state = 'knockdown';
      } else if (this.f2.hp <= 0) {
        this.f1.wins++;
        this.f2.state = 'knockdown';
        this.f2.animName = 'knockdown';
        this.f2.vy = -5.5;
        this.f2.vx = -this.f2.facing * 4.5;
      } else {
        this.f2.wins++;
        this.f1.state = 'knockdown';
        this.f1.animName = 'knockdown';
        this.f1.vy = -5.5;
        this.f1.vx = -this.f1.facing * 4.5;
      }
    }

    resolveTimeOver() {
      this.matchPhase = 'ko';
      this.phaseTimer = 95;
      this.domain = null;
      const p1Pct = this.f1.hp / this.f1.spec.maxHp;
      const p2Pct = this.f2.hp / this.f2.spec.maxHp;
      if (p1Pct >= p2Pct) this.f1.wins++;
      else this.f2.wins++;
    }

    // Reactive CPU AI
    updateAI() {
      const ai = this.f2;
      const opp = this.f1;
      const keys = {
        ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false,
        Numpad1: false, Numpad2: false, Numpad4: false, Numpad5: false,
        Numpad6: false, Numpad3: false,
      };

      const dist = Math.abs(ai.x - opp.x);
      const towardsKey = ai.facing === 1 ? 'ArrowRight' : 'ArrowLeft';
      const awayKey = ai.facing === 1 ? 'ArrowLeft' : 'ArrowRight';

      const reactRate = this.difficulty === 'hard' ? 0.84 : (this.difficulty === 'normal' ? 0.56 : 0.28);
      const aggroRate = this.difficulty === 'hard' ? 0.82 : (this.difficulty === 'normal' ? 0.52 : 0.26);

      // Defensive block check
      const incomingThreat = (opp.state === 'attack' && dist < 105) ||
        this.projectiles.some((p) => p.ownerSlot === 1 && Math.abs(p.x - ai.x) < 90);
      if (incomingThreat && Math.random() < reactRate) {
        keys[awayKey] = true;
        if (opp.crouching) keys.ArrowDown = true;
        this.aiVirtualKeys = keys;
        return;
      }

      // Combo cancel if AI just landed a light hit
      if (ai.state === 'attack' && ai.moveHit && ai.currentMove && ai.currentMove.cancellable) {
        if (ai.currentMove.anim === 'light' && Math.random() < aggroRate) {
          keys.Numpad2 = true;
        } else if (ai.meter >= 100 && Math.random() < aggroRate * 0.65) {
          keys.Numpad3 = true;
        } else if (Math.random() < aggroRate * 0.7) {
          keys.Numpad5 = true;
        }
        this.aiVirtualKeys = keys;
        return;
      }

      if (this.aiTimer > 0) {
        this.aiTimer--;
        if (this.aiAction === 'approach') keys[towardsKey] = true;
        else if (this.aiAction === 'retreat') keys[awayKey] = true;
        this.aiVirtualKeys = keys;
        return;
      }

      this.aiTimer = this.difficulty === 'hard' ? 6 : (this.difficulty === 'normal' ? 11 : 18);

      // Super when meter full and in range
      if (ai.meter >= 100 && dist < 170 && Math.random() < aggroRate * 0.4) {
        keys.Numpad3 = true;
        this.aiVirtualKeys = keys;
        return;
      }

      if (dist > 165) {
        const r = Math.random();
        if (r < 0.45 * aggroRate) {
          keys.Numpad4 = true; // Projectile / Special 1
        } else if (r < 0.7) {
          this.aiAction = 'approach';
          if (Math.random() < 0.3) keys.Numpad6 = true; // Dash in
        } else {
          this.aiAction = 'approach';
        }
      } else if (dist > 84) {
        const r = Math.random();
        if (r < 0.35 * aggroRate) {
          keys[towardsKey] = true;
          keys.Numpad4 = true; // Special 2
        } else if (r < 0.65 * aggroRate) {
          keys.Numpad5 = true; // Special 3
        } else {
          this.aiAction = 'approach';
        }
      } else {
        // Close range melee
        const r = Math.random();
        if (r < 0.38 * aggroRate) {
          keys.Numpad1 = true; // Light
        } else if (r < 0.62 * aggroRate) {
          keys.Numpad2 = true; // Heavy
        } else if (r < 0.78 * aggroRate) {
          keys.ArrowDown = true;
          keys.Numpad2 = true; // Low sweep
        } else if (r < 0.88) {
          this.aiAction = 'retreat';
        } else {
          keys.ArrowUp = true;
          keys[towardsKey] = true;
        }
      }

      this.aiVirtualKeys = keys;
    }

    spawnSpark(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 1.6 + Math.random() * 3.4;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 10 + Math.floor(Math.random() * 8),
          maxLife: 18,
          size: Math.random() > 0.5 ? 3 : 2,
          color: i % 3 === 0 ? '#ffffff' : color,
        });
      }
    }

    spawnBlackFlashSparks(x, y) {
      this.spawnSpark(x, y, '#ef4444', 18);
      this.spawnSpark(x, y, '#090612', 12);
      this.slashEffects.push({ x, y, life: 16, color: '#ef4444', isBlackFlash: true });
    }

    spawnDust(x, y, count = 5) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y - 2,
          vx: (Math.random() - 0.5) * 2.2,
          vy: -0.4 - Math.random() * 0.9,
          life: 14,
          maxLife: 14,
          size: 3,
          color: '#94a3b8',
        });
      }
    }

    spawnAfterimage(f, color) {
      const frames = f.sprites.anims[f.animName] || f.sprites.anims.idle;
      const idx = Math.floor(f.animTick / 6) % frames.length;
      this.afterimages.push({
        img: f.facing === 1 ? frames[idx].right : frames[idx].left,
        x: Math.round(f.x - this.assets.ANCHOR_X),
        y: Math.round(f.y - this.assets.ANCHOR_Y),
        life: 8,
        color,
      });
    }

    updateParticles() {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life--;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.slashEffects.length - 1; i >= 0; i--) {
        this.slashEffects[i].life--;
        if (this.slashEffects[i].life <= 0) this.slashEffects.splice(i, 1);
      }
    }

    updateAmbient() {
      this.ambientParticles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = W;
        if (p.y > FLOOR_Y) {
          p.y = -4;
          p.x = Math.random() * W;
        }
      });
    }

    // ==================== RENDERING ====================

    render() {
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;

      if (this.screen === 'title') {
        this.renderTitle(ctx);
      } else if (this.screen === 'select') {
        this.renderSelect(ctx);
      } else if (this.screen === 'vs') {
        this.renderVS(ctx);
      } else if (this.screen === 'match') {
        this.renderMatch(ctx);
      }
    }

    renderTitle(ctx) {
      // Background stage preview
      ctx.drawImage(this.assets.stages.valley.canvas, 0, 0);
      ctx.fillStyle = 'rgba(8, 12, 24, 0.56)';
      ctx.fillRect(0, 0, W, H);

      // Dramatic anime speedlines at top/bottom
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      for (let i = 0; i < 12; i++) {
        const y = ((i * 23 + this.frame * 2) % H);
        ctx.fillRect(0, y, W, 1);
      }

      // Gojo (left) & Sukuna (right) facing off on Title Screen!
      const gFrames = this.assets.fighters.gojo.variants.p1.anims.idle;
      const sFrames = this.assets.fighters.sukuna.variants.p1.anims.idle;
      const gIdx = Math.floor(this.frame / 9) % gFrames.length;
      const sIdx = Math.floor(this.frame / 9) % sFrames.length;
      ctx.drawImage(gFrames[gIdx].right, 68 - this.assets.ANCHOR_X, FLOOR_Y - this.assets.ANCHOR_Y + 6);
      ctx.drawImage(sFrames[sIdx].left, W - 68 - this.assets.ANCHOR_X, FLOOR_Y - this.assets.ANCHOR_Y + 6);

      // Title Logo
      JJK.drawPixelText(ctx, 'JUJUTSU KAISEN', W / 2, 22, {
        scale: 3, align: 'center', outline: '#090612',
        gradientTop: '#ffffff', color: '#f43f5e', gradientBottom: '#9f1239',
      });
      JJK.drawPixelText(ctx, 'CURSED CLASH  -  MUGEN PIXEL', W / 2, 50, {
        scale: 1, align: 'center', color: '#38bdf8', outline: '#090612',
      });

      // Menu Box
      const menuX = 123;
      const menuY = 82;
      ctx.fillStyle = 'rgba(14, 10, 28, 0.9)';
      ctx.fillRect(menuX, menuY, 180, 94);
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 2;
      ctx.strokeRect(menuX, menuY, 180, 94);

      const diffPt = this.difficulty === 'easy' ? 'FACIL' : (this.difficulty === 'normal' ? 'NORMAL' : 'DIFICIL');
      const items = [
        'ARCADE  (1P VS CPU)',
        'VERSUS  (2P LOCAL)',
        'MODO TREINO',
        'CPU: ' + diffPt,
      ];

      items.forEach((label, i) => {
        const y = menuY + 14 + i * 20;
        const selected = i === this.titleCursor;
        if (selected) {
          ctx.fillStyle = '#e11d48';
          ctx.fillRect(menuX + 8, y - 3, 164, 14);
          JJK.drawPixelText(ctx, '>', menuX + 14, y, { scale: 1, color: '#fef08a' });
        }
        JJK.drawPixelText(ctx, label, W / 2, y, {
          scale: 1, align: 'center',
          color: selected ? '#ffffff' : '#cbd5e1',
          shadow: '#090612',
        });
      });

      const blink = Math.floor(this.frame / 25) % 2 === 0;
      if (blink) {
        JJK.drawPixelText(ctx, 'PRESSIONE ENTER OU U PARA INICIAR', W / 2, 194, {
          scale: 1, align: 'center', color: '#facc15', outline: '#090612',
        });
      }
      JJK.drawPixelText(ctx, 'W A S D: MOVER  |  U I J K L O: GOLPES E DOMINIO', W / 2, 222, {
        scale: 1, align: 'center', color: '#94a3b8', shadow: '#090612',
      });
    }

    renderSelect(ctx) {
      ctx.fillStyle = '#0d091a';
      ctx.fillRect(0, 0, W, H);
      // Grid pattern
      ctx.fillStyle = '#17102e';
      for (let x = 0; x < W; x += 16) ctx.fillRect(x, 0, 1, H);
      for (let y = 0; y < H; y += 16) ctx.fillRect(0, y, W, 1);

      const titles = ['ESCOLHA SEU FEITICEIRO (P1)', 'ESCOLHA O OPONENTE (P2 / CPU)', 'ESCOLHA O CENARIO'];
      JJK.drawPixelText(ctx, titles[this.selectStep], W / 2, 12, {
        scale: 2, align: 'center', color: '#facc15', outline: '#090612',
      });

      const roster = JJK.ROSTER_ORDER;
      const c1Id = roster[this.p1Pick];
      const c2Id = roster[this.p2Pick];
      const v2 = c1Id === c2Id ? 'p2' : 'p1';

      // Left P1 Animated Fighter Preview
      const p1Art = this.assets.fighters[c1Id];
      const p1Frames = p1Art.variants.p1.anims.idle;
      const p1Idx = Math.floor(this.frame / 8) % p1Frames.length;
      ctx.fillStyle = 'rgba(225, 29, 72, 0.15)';
      ctx.fillRect(10, 38, 122, 142);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 38, 122, 142);
      ctx.drawImage(p1Frames[p1Idx].right, 71 - this.assets.ANCHOR_X, 174 - this.assets.ANCHOR_Y);
      JJK.drawPixelText(ctx, p1Art.short, 71, 44, { scale: 1, align: 'center', color: '#fda4af' });
      JJK.drawPixelText(ctx, 'P1', 16, 44, { scale: 1, color: '#f43f5e' });

      // Right P2/CPU Animated Fighter Preview
      const p2Art = this.assets.fighters[c2Id];
      const p2Frames = p2Art.variants[v2].anims.idle;
      const p2Idx = Math.floor(this.frame / 8) % p2Frames.length;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.fillRect(W - 132, 38, 122, 142);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(W - 132, 38, 122, 142);
      ctx.drawImage(p2Frames[p2Idx].left, W - 71 - this.assets.ANCHOR_X, 174 - this.assets.ANCHOR_Y);
      JJK.drawPixelText(ctx, p2Art.short, W - 71, 44, { scale: 1, align: 'center', color: '#bae6fd' });
      JJK.drawPixelText(ctx, this.mode === 'pvp' ? 'P2' : 'CPU', W - 16, 44, { scale: 1, align: 'right', color: '#38bdf8' });

      // Center 5 Portrait Cards (2 top + 3 bottom or clean 5-card grid)
      roster.forEach((id, i) => {
        const isTop = i < 2;
        const cx = isTop ? (158 + i * 58) : (136 + (i - 2) * 52);
        const cy = isTop ? 44 : 110;
        const cw = isTop ? 54 : 48;
        const ch = 60;
        const art = this.assets.fighters[id];
        ctx.fillStyle = '#16112b';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.drawImage(art.variants.p1.portrait2x, cx + 4, cy + 4, cw - 8, 40);

        const isP1 = i === this.p1Pick;
        const isP2 = i === this.p2Pick && this.selectStep >= 1;
        ctx.lineWidth = 2;
        if (isP1 && isP2) {
          ctx.strokeStyle = '#facc15';
          ctx.strokeRect(cx, cy, cw, ch);
        } else if (isP1) {
          ctx.strokeStyle = '#f43f5e';
          ctx.strokeRect(cx, cy, cw, ch);
        } else if (isP2) {
          ctx.strokeStyle = '#38bdf8';
          ctx.strokeRect(cx, cy, cw, ch);
        } else {
          ctx.strokeStyle = '#3f3066';
          ctx.strokeRect(cx, cy, cw, ch);
        }

        JJK.drawPixelText(ctx, art.short, cx + cw / 2, cy + 49, { scale: 1, align: 'center', color: '#f8fafc' });
      });

      // Stage Picker Strip
      const stId = this.stageIds[this.stagePick];
      const st = this.assets.stages[stId];
      ctx.fillStyle = this.selectStep === 2 ? '#312352' : '#16112b';
      ctx.fillRect(68, 184, 290, 30);
      ctx.strokeStyle = this.selectStep === 2 ? '#facc15' : '#4a357a';
      ctx.strokeRect(68, 184, 290, 30);
      JJK.drawPixelText(ctx, 'CENARIO: < ' + st.name + ' >', W / 2, 195, {
        scale: 1, align: 'center', color: this.selectStep === 2 ? '#fef08a' : '#cbd5e1',
      });

      JJK.drawPixelText(ctx, 'A / D: TROCAR   |   ENTER / U: CONFIRMAR   |   ESC: VOLTAR', W / 2, 224, {
        scale: 1, align: 'center', color: '#94a3b8',
      });
    }

    renderVS(ctx) {
      ctx.fillStyle = '#07050f';
      ctx.fillRect(0, 0, W, H);

      // Diagonal split flash
      ctx.fillStyle = '#1e1038';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W * 0.56, 0);
      ctx.lineTo(W * 0.44, H);
      ctx.lineTo(0, H);
      ctx.fill();

      // P1 Big Portrait
      const p1Port = this.f1.sprites.portrait2x;
      ctx.drawImage(p1Port, 28, 44, 112, 88);
      JJK.drawPixelText(ctx, this.f1.art.name, 84, 148, { scale: 1, align: 'center', color: '#ffffff', outline: '#090612' });
      JJK.drawPixelText(ctx, this.f1.art.title, 84, 162, { scale: 1, align: 'center', color: '#f43f5e' });

      // P2 Big Portrait
      const p2Port = this.f2.sprites.portrait2x;
      ctx.drawImage(p2Port, W - 140, 44, 112, 88);
      JJK.drawPixelText(ctx, this.f2.art.name, W - 84, 148, { scale: 1, align: 'center', color: '#ffffff', outline: '#090612' });
      JJK.drawPixelText(ctx, this.f2.art.title, W - 84, 162, { scale: 1, align: 'center', color: '#38bdf8' });

      JJK.drawPixelText(ctx, 'VS', W / 2, 92, {
        scale: 4, align: 'center', outline: '#090612',
        gradientTop: '#fef08a', color: '#f59e0b', gradientBottom: '#dc2626',
      });
      JJK.drawPixelText(ctx, 'ROUND ' + this.round + ' - ' + this.assets.stages[this.stageId].name, W / 2, 206, {
        scale: 1, align: 'center', color: '#cbd5e1',
      });
    }

    renderMatch(ctx) {
      ctx.save();
      if (this.shake > 0) {
        const sx = Math.round((Math.random() - 0.5) * this.shake);
        const sy = Math.round((Math.random() - 0.5) * this.shake);
        ctx.translate(sx, sy);
      }

      // 1. Stage or Active Domain Expansion Backdrop
      ctx.drawImage(this.assets.stages[this.stageId].canvas, 0, 0);
      if (this.domain) {
        this.renderDomainBackdrop(ctx);
      }

      // Ambient embers / petals
      ctx.fillStyle = this.stageId === 'shrine' ? '#fda4af' : '#a855f7';
      this.ambientParticles.forEach((p) => {
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      });

      // 2. Super Freeze Darkening
      if (this.superFreeze > 0) {
        ctx.fillStyle = 'rgba(5, 3, 12, 0.72)';
        ctx.fillRect(0, 0, W, H);
      }

      // 3. Fighter Floor Shadows
      this.renderShadow(ctx, this.f1);
      this.renderShadow(ctx, this.f2);

      // 4. Afterimages
      this.afterimages.forEach((a) => {
        ctx.save();
        ctx.globalAlpha = (a.life / 8) * 0.45;
        ctx.drawImage(a.img, a.x, a.y);
        ctx.restore();
      });

      // 5. Fighters (attacker drawn on top)
      if (this.f1.state === 'attack') {
        this.renderFighter(ctx, this.f2);
        this.renderFighter(ctx, this.f1);
      } else {
        this.renderFighter(ctx, this.f1);
        this.renderFighter(ctx, this.f2);
      }

      // 6. Projectiles
      this.renderProjectiles(ctx);

      // 7. Slash & Black Flash Lightning Effects
      this.renderSlashEffects(ctx);

      // 8. Particles
      this.particles.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      });

      // 9. Black Flash Inversion / Flash Overlay
      if (this.blackFlashTimer > 0) {
        ctx.fillStyle = this.blackFlashTimer % 2 === 0 ? 'rgba(220, 38, 38, 0.38)' : 'rgba(5, 2, 10, 0.65)';
        ctx.fillRect(0, 0, W, H);
        JJK.drawPixelText(ctx, 'KOKUSEN! BLACK FLASH!', W / 2, 66, {
          scale: 2, align: 'center', color: '#ef4444', outline: '#000000',
        });
      }

      // 10. Super Freeze Cut-In Banner
      if (this.superFreeze > 0 && this.superCutIn) {
        this.renderSuperCutIn(ctx);
      }

      ctx.restore();

      // 11. HDBZ Arcade HUD (not shaken)
      this.renderHUD(ctx);

      // 12. Phase Banners (ROUND 1 / FIGHT / KO / VICTORY)
      this.renderPhaseBanners(ctx);

      // 13. Pause / Move List Overlay
      if (this.paused) {
        this.renderPauseOverlay(ctx);
      }
    }

    renderDomainBackdrop(ctx) {
      const id = this.domain.id;
      const t = this.frame;
      if (id === 'malevolent_shrine') {
        ctx.fillStyle = 'rgba(65, 5, 12, 0.72)';
        ctx.fillRect(0, 0, W, FLOOR_Y);
        // Pixel Malevolent Shrine in center background
        ctx.fillStyle = '#18080c';
        ctx.fillRect(158, 92, 110, 114);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(138, 84, 150, 10);
        ctx.fillRect(148, 72, 130, 12);
        ctx.fillRect(168, 58, 90, 14);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(194, 118, 38, 72);
        ctx.fillStyle = '#090306';
        ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      } else if (id === 'unlimited_void') {
        ctx.fillStyle = 'rgba(4, 10, 26, 0.78)';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        for (let r = 24; r < 140; r += 26) {
          ctx.beginPath();
          ctx.arc(W / 2, 112, r + ((t * 0.5) % 26), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (id === 'chimera_shadow') {
        ctx.fillStyle = 'rgba(6, 18, 20, 0.74)';
        ctx.fillRect(0, 0, W, FLOOR_Y);
        ctx.fillStyle = '#040a0d';
        ctx.fillRect(0, FLOOR_Y - 6, W, H - FLOOR_Y + 6);
        ctx.fillStyle = '#14b8a6';
        for (let x = (t * 2) % 24; x < W; x += 24) {
          ctx.fillRect(x, FLOOR_Y - 5, 10, 2);
        }
      } else {
        ctx.fillStyle = 'rgba(32, 4, 14, 0.6)';
        ctx.fillRect(0, 0, W, H);
      }
    }

    renderShadow(ctx, f) {
      const hRatio = Math.max(0.35, 1 - (FLOOR_Y - f.y) / 160);
      const rx = Math.round(32 * hRatio);
      const sx = Math.round(f.x - rx - f.facing * 6);
      ctx.fillStyle = 'rgba(6, 10, 14, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sx + rx, FLOOR_Y + 2, rx, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    renderFighter(ctx, f) {
      const frames = f.sprites.anims[f.animName] || f.sprites.anims.idle;
      let idx = 0;
      if (f.state === 'attack' && f.currentMove) {
        const m = f.currentMove;
        if (frames.length >= 3) {
          if (f.moveFrame < m.startup) idx = 0;
          else if (f.moveFrame < m.startup + m.active) idx = 1;
          else idx = 2;
        } else if (frames.length === 2) {
          idx = f.moveFrame < m.startup ? 0 : 1;
        }
      } else if (f.animName === 'knockdown') {
        idx = f.grounded ? 1 : 0;
      } else if (f.animName === 'jump') {
        idx = f.vy < 0 ? 0 : (frames.length > 1 ? 1 : 0);
      } else {
        const speed = f.animName === 'idle' ? 8 : 5;
        idx = Math.floor(f.animTick / speed) % frames.length;
      }

      const frameObj = frames[idx];
      const img = f.facing === 1 ? frameObj.right : frameObj.left;
      const auraImg = f.facing === 1 ? frameObj.auraRight : frameObj.auraLeft;
      const dx = Math.round(f.x - this.assets.ANCHOR_X);
      const dy = Math.round(f.y - this.assets.ANCHOR_Y);

      // HDBZ Flickering Rising Energy Aura Silhouette behind fighter (like Goku Black in ref!)
      if (auraImg && (f.meter >= 100 || f.state === 'attack' || f.state === 'idle')) {
        const pulse = (this.frame % 6) < 3 ? 1 : 2;
        const scaleW = 1.07;
        const scaleH = 1.08 + (this.frame % 4) * 0.012;
        const aw = Math.round(this.assets.SPRITE_W * scaleW);
        const ah = Math.round(this.assets.SPRITE_H * scaleH);
        const ax = Math.round(f.x - (this.assets.ANCHOR_X * scaleW) - f.facing * (3 + pulse));
        const ay = Math.round(f.y - (this.assets.ANCHOR_Y * scaleH) - 2);
        ctx.save();
        ctx.globalAlpha = f.meter >= 100 || f.state === 'attack' ? 0.42 : 0.24;
        ctx.drawImage(auraImg, ax, ay, aw, ah);
        ctx.restore();
      }

      if (f.flashFrames > 0 && f.flashFrames % 2 === 0) {
        ctx.save();
        ctx.filter = 'brightness(2.4) contrast(1.4)';
        ctx.drawImage(img, dx, dy);
        ctx.restore();
      } else {
        ctx.drawImage(img, dx, dy);
      }
    }

    renderProjectiles(ctx) {
      this.projectiles.forEach((p) => {
        const type = p.spec.type;
        const dir = p.facing === 1 ? 'right' : 'left';
        if (this.assets.vfx[type]) {
          const sprite = this.assets.vfx[type][dir];
          ctx.drawImage(sprite, Math.round(p.x - sprite.width / 2), Math.round(p.y - sprite.height / 2));
        } else {
          // Energy orbs: Blue, Red, Hollow Purple
          const r = p.w * 0.5;
          ctx.fillStyle = p.spec.color;
          ctx.beginPath();
          ctx.arc(Math.round(p.x), Math.round(p.y), r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(Math.round(p.x), Math.round(p.y), r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    renderSlashEffects(ctx) {
      this.slashEffects.forEach((s) => {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.isBlackFlash ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(s.x - 24, s.y - 18);
        ctx.lineTo(s.x + 24, s.y + 18);
        ctx.moveTo(s.x + 22, s.y - 20);
        ctx.lineTo(s.x - 22, s.y + 20);
        ctx.stroke();
        if (s.isBlackFlash) {
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s.x - 32, s.y);
          ctx.lineTo(s.x - 8, s.y - 12);
          ctx.lineTo(s.x + 8, s.y + 12);
          ctx.lineTo(s.x + 32, s.y);
          ctx.stroke();
        }
      });
    }

    renderSuperCutIn(ctx) {
      const c = this.superCutIn;
      const bandY = 72;
      ctx.fillStyle = c.theme;
      ctx.fillRect(0, bandY, W, 62);
      ctx.fillStyle = '#090612';
      ctx.fillRect(0, bandY + 4, W, 54);

      // Speedlines
      ctx.fillStyle = c.theme;
      for (let i = 0; i < 6; i++) {
        const y = bandY + 8 + i * 8;
        ctx.fillRect((this.frame * 14 + i * 40) % W, y, 48, 2);
      }

      const f = c.slot === 1 ? this.f1 : this.f2;
      const port = f.sprites.portrait2x;
      const px = c.slot === 1 ? 26 : W - 82;
      ctx.drawImage(port, px, bandY + 8, 56, 44);
      JJK.drawPixelText(ctx, c.name, W / 2 + (c.slot === 1 ? 24 : -24), bandY + 24, {
        scale: 1, align: 'center', color: '#ffffff', outline: '#000000',
      });
    }

    renderHUD(ctx) {
      // Exact Hyper Dragon Ball Z MUGEN Emerald/Gold Beveled HUD + Circular Medallion Timer!
      const drawHDBZPanel = (f, isLeft) => {
        const panelW = 186;
        const panelX = isLeft ? 6 : W - 6 - panelW;
        const panelY = 8;

        // Chamfered green HUD housing
        ctx.fillStyle = '#090d14';
        ctx.beginPath();
        if (isLeft) {
          ctx.moveTo(panelX, panelY);
          ctx.lineTo(panelX + panelW, panelY);
          ctx.lineTo(panelX + panelW - 10, panelY + 34);
          ctx.lineTo(panelX, panelY + 34);
        } else {
          ctx.moveTo(panelX, panelY);
          ctx.lineTo(panelX + panelW, panelY);
          ctx.lineTo(panelX + panelW, panelY + 34);
          ctx.lineTo(panelX + 10, panelY + 34);
        }
        ctx.closePath();
        ctx.fill();

        // Inner emerald plate
        ctx.fillStyle = '#1b8552';
        ctx.beginPath();
        if (isLeft) {
          ctx.moveTo(panelX + 2, panelY + 2);
          ctx.lineTo(panelX + panelW - 2, panelY + 2);
          ctx.lineTo(panelX + panelW - 11, panelY + 32);
          ctx.lineTo(panelX + 2, panelY + 32);
        } else {
          ctx.moveTo(panelX + 2, panelY + 2);
          ctx.lineTo(panelX + panelW - 2, panelY + 2);
          ctx.lineTo(panelX + panelW - 2, panelY + 32);
          ctx.lineTo(panelX + 11, panelY + 32);
        }
        ctx.closePath();
        ctx.fill();

        // Top highlight trim
        ctx.fillStyle = '#4de096';
        ctx.fillRect(panelX + 3, panelY + 2, panelW - 6, 2);

        // Portrait Box at outer edge
        const portSize = 28;
        const px = isLeft ? panelX + 4 : panelX + panelW - 4 - portSize;
        const py = panelY + 4;
        ctx.fillStyle = '#090d14';
        ctx.fillRect(px - 1, py - 1, portSize + 2, portSize + 2);
        ctx.drawImage(f.sprites.portrait, px, py + 2, portSize, 24);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, portSize, portSize);

        // Name above HUD (bold white with black outline, HDBZ style!)
        JJK.drawPixelText(ctx, f.art.short, isLeft ? panelX + 4 : panelX + panelW - 4, panelY - 6, {
          scale: 1, align: isLeft ? 'left' : 'right', color: '#ffffff', outline: '#090d14',
        });

        // Segmented Golden-Yellow HP Bar
        const barW = 140;
        const barH = 10;
        const bx = isLeft ? panelX + 36 : panelX + panelW - 36 - barW;
        const by = panelY + 6;

        ctx.fillStyle = '#0a291b';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);

        const trailW = Math.max(0, Math.round((f.trailHp / f.spec.maxHp) * barW));
        const hpW = Math.max(0, Math.round((f.hp / f.spec.maxHp) * barW));

        // Red delayed damage trail
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(isLeft ? bx : bx + (barW - trailW), by, trailW, barH);

        // Golden segmented tick HP fill
        const fillX = isLeft ? bx : bx + (barW - hpW);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(fillX, by, hpW, barH);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(fillX, by, hpW, 3);

        // Dark vertical tick dividers every 5px (authentic HDBZ segmented HP look!)
        ctx.fillStyle = '#0c3b27';
        for (let sx = bx + 4; sx < bx + barW; sx += 5) {
          ctx.fillRect(sx, by, 1, barH);
        }

        // Round Win Orbs tucked in lower green shelf
        for (let r = 0; r < 2; r++) {
          const ox = isLeft ? (bx + barW - 18 - r * 10) : (bx + 10 + r * 10);
          const oy = by + 15;
          ctx.fillStyle = '#090d14';
          ctx.beginPath();
          ctx.arc(ox, oy, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = r < f.wins ? '#facc15' : '#145235';
          ctx.beginPath();
          ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Secondary Cursed Energy / Ki pill bar below HP
        const lvl = Math.floor(f.meter / 100);
        const rem = f.meter % 100;
        const kiW = 86;
        const kx = isLeft ? bx + 2 : bx + barW - kiW - 2;
        const ky = by + 13;
        const kFill = lvl === 3 ? kiW : Math.round((rem / 100) * kiW);
        ctx.fillStyle = '#090d14';
        ctx.fillRect(kx - 1, ky - 1, kiW + 2, 6);
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(kx, ky, kiW, 4);
        ctx.fillStyle = lvl >= 1 ? '#a855f7' : '#38bdf8';
        ctx.fillRect(isLeft ? kx : kx + (kiW - kFill), ky, kFill, 4);
        JJK.drawPixelText(ctx, 'LV' + lvl, isLeft ? kx + kiW + 4 : kx - 4, ky - 1, {
          scale: 1, align: isLeft ? 'left' : 'right',
          color: lvl >= 1 && (this.frame % 16 < 8) ? '#fef08a' : '#e2e8f0',
          outline: '#090d14',
        });
      };

      drawHDBZPanel(this.f1, true);
      drawHDBZPanel(this.f2, false);

      // Center Circular HDBZ Namek-style Silver & Emerald Timer Medallion
      const cx = W / 2;
      const cy = 22;
      ctx.fillStyle = '#090d14';
      ctx.beginPath();
      ctx.arc(cx, cy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#147047';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();

      const timerTxt = this.mode === 'training' ? 'INF' : String(this.timer).padStart(2, '0');
      JJK.drawPixelText(ctx, timerTxt, cx, cy - 6, {
        scale: this.mode === 'training' ? 1 : 2,
        align: 'center',
        color: this.timer <= 15 && this.mode !== 'training' ? '#ef4444' : '#facc15',
        outline: '#090d14',
      });

      // Active Domain Timer Bar
      if (this.domain) {
        const dw = Math.round((this.domain.timer / this.domain.maxTimer) * 140);
        ctx.fillStyle = 'rgba(9, 6, 18, 0.85)';
        ctx.fillRect(W / 2 - 72, 43, 144, 12);
        ctx.fillStyle = this.domain.theme;
        ctx.fillRect(W / 2 - 70, 45, dw, 8);
        JJK.drawPixelText(ctx, 'DOMINIO ATIVO', W / 2, 46, { scale: 1, align: 'center', color: '#ffffff' });
      }

      // Combo Counters
      if (this.f1.comboDisplayTimer > 0 && this.f1.comboCount >= 2) {
        JJK.drawPixelText(ctx, this.f1.comboCount + ' HITS!', 18, 58, {
          scale: 2, color: '#facc15', outline: '#090d14',
        });
        JJK.drawPixelText(ctx, this.f1.comboDamage + ' DMG', 18, 76, {
          scale: 1, color: '#fda4af', outline: '#090d14',
        });
      }
      if (this.f2.comboDisplayTimer > 0 && this.f2.comboCount >= 2) {
        JJK.drawPixelText(ctx, this.f2.comboCount + ' HITS!', W - 18, 58, {
          scale: 2, align: 'right', color: '#38bdf8', outline: '#090d14',
        });
      }

      // Bottom subtle prompt when Level >= 1 Super / Domain is ready
      if (this.f1.meter >= 100 && this.frame % 30 < 18) {
        JJK.drawPixelText(ctx, '[O] EXPANSAO DE DOMINIO PRONTA!', 12, H - 11, {
          scale: 1, color: '#fef08a', outline: '#090d14',
        });
      }
    }

    renderPhaseBanners(ctx) {
      if (this.matchPhase === 'intro') {
        if (this.phaseTimer > 34) {
          JJK.drawPixelText(ctx, 'ROUND ' + this.round, W / 2, 92, {
            scale: 3, align: 'center', outline: '#090612',
            gradientTop: '#ffffff', color: '#38bdf8', gradientBottom: '#1d4ed8',
          });
        } else {
          JJK.drawPixelText(ctx, 'FIGHT!', W / 2, 90, {
            scale: 3, align: 'center', outline: '#090612',
            gradientTop: '#fef08a', color: '#f43f5e', gradientBottom: '#9f1239',
          });
        }
      } else if (this.matchPhase === 'ko') {
        const msg = this.timer === 0 ? 'TIME OVER!' : 'K.O.!';
        JJK.drawPixelText(ctx, msg, W / 2, 92, {
          scale: 3, align: 'center', outline: '#090612',
          gradientTop: '#fef08a', color: '#ef4444', gradientBottom: '#7f1d1d',
        });
      } else if (this.matchPhase === 'victory' && this.winner) {
        ctx.fillStyle = 'rgba(9, 6, 18, 0.86)';
        ctx.fillRect(38, 66, W - 76, 108);
        ctx.strokeStyle = this.winner.art.theme;
        ctx.lineWidth = 2;
        ctx.strokeRect(38, 66, W - 76, 108);

        JJK.drawPixelText(ctx, this.winner.art.name + ' VENCEU!', W / 2, 78, {
          scale: 2, align: 'center', color: '#facc15', outline: '#090612',
        });
        JJK.drawPixelText(ctx, VICTORY_QUOTES[this.winner.charId], W / 2, 108, {
          scale: 1, align: 'center', color: '#f8fafc',
        });
        JJK.drawPixelText(ctx, 'ENTER / U: REVANCHE   |   I: SELECIONAR PERSONAGEM', W / 2, 146, {
          scale: 1, align: 'center', color: '#38bdf8',
        });
      }
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(6, 4, 14, 0.9)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 14, W - 32, H - 28);

      JJK.drawPixelText(ctx, 'LISTA DE GOLPES - ' + this.f1.art.name, W / 2, 24, {
        scale: 1, align: 'center', color: '#facc15',
      });

      this.f1.spec.moveList.forEach((m, i) => {
        const y = 46 + i * 20;
        JJK.drawPixelText(ctx, m.input, 28, y, { scale: 1, color: '#38bdf8' });
        JJK.drawPixelText(ctx, m.name, 118, y, { scale: 1, color: '#ffffff' });
        JJK.drawPixelText(ctx, m.desc, 118, y + 9, { scale: 1, color: '#94a3b8' });
      });

      JJK.drawPixelText(ctx, 'ENTER / TAB: CONTINUAR  |  R: REINICIAR  |  C: TROCAR LUTADOR', W / 2, H - 28, {
        scale: 1, align: 'center', color: '#fda4af',
      });
    }
  }

  JJK.GameEngine = GameEngine;
})(window.JJK);
