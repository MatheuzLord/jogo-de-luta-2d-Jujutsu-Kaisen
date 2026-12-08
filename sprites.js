// Exact Chunky GBA/Indie Pixel Art Sprite Baker (52x46 logical grid upscaled 3x -> 156x138)
// Matches the exact Jujutsu Kaisen pixel art style (Yuji, Megumi, Gojo, Nobara, Sukuna)
// with warm dark-purple outlines (#1b1024), chunky 2-tone cel shading, and iconic VFX props.

window.JJK = window.JJK || {};

(function (JJK) {
  'use strict';

  const { PixelBuffer, hexToAbgr } = JJK;

  const PIXEL_SCALE = 3;
  const GRID_W = 52;
  const GRID_H = 46;
  const SPRITE_W = GRID_W * PIXEL_SCALE; // 156
  const SPRITE_H = GRID_H * PIXEL_SCALE; // 138
  const ANCHOR_X = 26 * PIXEL_SCALE;     // 78
  const ANCHOR_Y = 42 * PIXEL_SCALE;     // 126

  const PALETTES = {
    yuji: {
      name: 'YUJI ITADORI',
      short: 'YUJI',
      title: 'PUNHO DIVERGENTE',
      theme: '#38bdf8',
      accent: '#f43f5e',
      p1: {
        outline: '#1b1024',
        skin: { hi: '#ffcfb8', base: '#e89d7d', shadow: '#b3624d' },
        hair: { hi: '#ffadcc', base: '#eb6c99', shadow: '#a63765', dark: '#361b33' },
        suit: { hi: '#3f457a', base: '#24274f', shadow: '#13122b' },
        hood: { hi: '#ff524f', base: '#d92626', shadow: '#8a141d' },
        shoes: { hi: '#ff524f', base: '#d92626', shadow: '#7d141b' },
        gold: '#facc15',
        eye: '#3b1824',
        cursed: { hi: '#e0f7ff', base: '#38bdf8', shadow: '#0284c7', deep: '#0c2340' },
      },
      p2: {
        outline: '#1b1024',
        skin: { hi: '#ffcfb8', base: '#e89d7d', shadow: '#b3624d' },
        hair: { hi: '#fda4af', base: '#e11d48', shadow: '#881337', dark: '#240f1e' },
        suit: { hi: '#542c44', base: '#2b1526', shadow: '#170a16' },
        hood: { hi: '#fbbf24', base: '#d97706', shadow: '#78350f' },
        shoes: { hi: '#fbbf24', base: '#b45309', shadow: '#451a03' },
        gold: '#fef08a',
        eye: '#dc2626',
        cursed: { hi: '#fecaca', base: '#ef4444', shadow: '#991b1b', deep: '#2b090d' },
      },
    },
    megumi: {
      name: 'MEGUMI FUSHIGURO',
      short: 'MEGUMI',
      title: 'DEZ SOMBRAS',
      theme: '#7c3aed',
      accent: '#34d399',
      p1: {
        outline: '#1b1024',
        skin: { hi: '#ffd7c2', base: '#eab096', shadow: '#ad725f' },
        hair: { hi: '#3a4673', base: '#1e2245', shadow: '#101026', dark: '#101026' },
        suit: { hi: '#3d4478', base: '#232652', shadow: '#141330' },
        hood: { hi: '#4b558a', base: '#2b305c', shadow: '#171836' },
        shoes: { hi: '#c97b42', base: '#8c4c26', shadow: '#4d2614' },
        gold: '#facc15',
        eye: '#14b8a6',
        cursed: { hi: '#c4b5fd', base: '#4c1d95', shadow: '#1e0b36', deep: '#0f051c' },
      },
      p2: {
        outline: '#1b1024',
        skin: { hi: '#ffd7c2', base: '#eab096', shadow: '#ad725f' },
        hair: { hi: '#5eead4', base: '#115e59', shadow: '#062c2b', dark: '#041a19' },
        suit: { hi: '#4c4687', base: '#282357', shadow: '#141133' },
        hood: { hi: '#38bdf8', base: '#0369a1', shadow: '#082f49' },
        shoes: { hi: '#64748b', base: '#334155', shadow: '#0f172a' },
        gold: '#38bdf8',
        eye: '#38bdf8',
        cursed: { hi: '#99f6e4', base: '#0d9488', shadow: '#134e4a', deep: '#042f2e' },
      },
    },
    gojo: {
      name: 'SATORU GOJO',
      short: 'GOJO',
      title: 'O MAIS FORTE',
      theme: '#f43f5e',
      accent: '#38bdf8',
      p1: {
        outline: '#1b1024',
        skin: { hi: '#ffe4d4', base: '#ebb6a0', shadow: '#b37b6b' },
        hair: { hi: '#ffffff', base: '#d9e2f2', shadow: '#8c99ba', dark: '#545f82' },
        suit: { hi: '#3c406e', base: '#212245', shadow: '#121129' },
        hood: { hi: '#2f3254', base: '#18182e', shadow: '#0b0a17' }, // blindfold
        shoes: { hi: '#2b2d4a', base: '#151529', shadow: '#0b0a17' },
        gold: '#e2e8f0',
        eye: '#38bdf8',
        cursed: { hi: '#ffffff', base: '#f43f5e', shadow: '#be123c', deep: '#4c0519' },
      },
      p2: {
        outline: '#1b1024',
        skin: { hi: '#ffe4d4', base: '#ebb6a0', shadow: '#b37b6b' },
        hair: { hi: '#ffffff', base: '#e2e8f0', shadow: '#94a3b8', dark: '#475569' },
        suit: { hi: '#f8fafc', base: '#cbd5e1', shadow: '#64748b' },
        hood: { hi: '#f1f5f9', base: '#cbd5e1', shadow: '#64748b' },
        shoes: { hi: '#475569', base: '#1e293b', shadow: '#0f172a' },
        gold: '#38bdf8',
        eye: '#38bdf8',
        cursed: { hi: '#f3e8ff', base: '#a855f7', shadow: '#6b21a8', deep: '#3b0764' },
      },
    },
    nobara: {
      name: 'NOBARA KUGISAKI',
      short: 'NOBARA',
      title: 'BONECO DE PALHA',
      theme: '#f97316',
      accent: '#38bdf8',
      p1: {
        outline: '#1b1024',
        skin: { hi: '#ffdbc7', base: '#ebb094', shadow: '#b3725d' },
        hair: { hi: '#f0a66e', base: '#c77242', shadow: '#824027', dark: '#4f2217' },
        suit: { hi: '#3c4275', base: '#21244d', shadow: '#12122e' },
        hood: { hi: '#c77242', base: '#8c4c26', shadow: '#4d2614' }, // hammer/belt brown
        shoes: { hi: '#c97b42', base: '#8c4c26', shadow: '#4d2614' },
        gold: '#facc15',
        eye: '#8c4c26',
        cursed: { hi: '#e0f7ff', base: '#38bdf8', shadow: '#0284c7', deep: '#0c2340' },
      },
      p2: {
        outline: '#1b1024',
        skin: { hi: '#ffdbc7', base: '#ebb094', shadow: '#b3725d' },
        hair: { hi: '#fde047', base: '#d97706', shadow: '#92400e', dark: '#451a03' },
        suit: { hi: '#702a4b', base: '#40142a', shadow: '#210916' },
        hood: { hi: '#94a3b8', base: '#475569', shadow: '#1e293b' },
        shoes: { hi: '#64748b', base: '#334155', shadow: '#0f172a' },
        gold: '#fef08a',
        eye: '#e11d48',
        cursed: { hi: '#fbcfe8', base: '#ec4899', shadow: '#9d174d', deep: '#500724' },
      },
    },
    sukuna: {
      name: 'RYOMEN SUKUNA',
      short: 'SUKUNA',
      title: 'REI DAS MALDICOES',
      theme: '#ef4444',
      accent: '#f97316',
      p1: {
        outline: '#1b1024',
        skin: { hi: '#ffd4c2', base: '#e39e88', shadow: '#a66050' },
        hair: { hi: '#ffb3cc', base: '#e85d8d', shadow: '#9e2b56', dark: '#4f122d' },
        suit: { hi: '#fff8eb', base: '#dfd2be', shadow: '#9c8b75' },
        hood: { hi: '#38364a', base: '#1e1c2b', shadow: '#100e1a' },
        shoes: { hi: '#38364a', base: '#1e1c2b', shadow: '#100e1a' },
        gold: '#ef4444',
        eye: '#ef4444',
        cursed: { hi: '#fecaca', base: '#ef4444', shadow: '#991b1b', deep: '#3b070c' },
      },
      p2: {
        outline: '#1b1024',
        skin: { hi: '#f2c7be', base: '#cc8980', shadow: '#8a4c47' },
        hair: { hi: '#fca5a5', base: '#dc2626', shadow: '#7f1d1d', dark: '#380909' },
        suit: { hi: '#4a475c', base: '#272536', shadow: '#13111c' },
        hood: { hi: '#f87171', base: '#b91c1c', shadow: '#7f1d1d' },
        shoes: { hi: '#272536', base: '#13111c', shadow: '#07060a' },
        gold: '#fbbf24',
        eye: '#facc15',
        cursed: { hi: '#fed7aa', base: '#f97316', shadow: '#9a3412', deep: '#431407' },
      },
    },
  };

  // Chunky 14x13 Head Pixel Matrices (matches exact square-jawed GBA/indie style in reference!)
  const HEAD_MATRICES = {
    yuji: [
      '..Hhh..HH..H..',
      '.HhhhHHhhhHh..',
      'HhhhhhhhhhhhH.',
      '.ddhhhhhhhdh..',
      '..uuSSSSSSuu..',
      '..uSSkkSkSS...',
      '...SSEeSEeS...',
      '...SSSSSSSS...',
      '...SSkTTkkS...',
      '....SSmmSS....',
      '.....SSSS.....',
    ],
    megumi: [
      '.H....HH...H..',
      'HhhH.HhhH.Hh..',
      '.HhhHHhhhHhhH.',
      'Hhhdhhhhhhdhh.',
      '.dd.dSSSSd.d..',
      '...dSSkkSkSd..',
      '...SSSEeSEeS..',
      '...SSSSSSSSS..',
      '....SSkmmkS...',
      '.....SSSSS....',
    ],
    gojo: [
      '..HH..HH..HH..',
      '.HhhHHhhHHhhH.',
      'Hhhhhhhhhhhhh.',
      '.ddhhhhhhhhd..',
      '..bbbbbbbbbb..',
      '..bBBBBBBBBb..',
      '..bbbbbbbbbb..',
      '...SSSSSSSS...',
      '...SSmmmmSS...',
      '....SSSSSS....',
    ],
    gojo_unmasked: [
      '..HH..HH..HH..',
      '.HhhHHhhHHhhH.',
      'Hhhhhhhhhhhhh.',
      '.ddhSSSSSShd..',
      '..dSSkkSSkkS..',
      '...SSEeSSEeS..',
      '...SSSSSSSSS..',
      '...SSmmmmSS...',
      '....SSSSSS....',
    ],
    nobara: [
      '...HHHHHHHH...',
      '..HhhhhhhhhH..',
      '.HhhdSSSSdhhH.',
      '.HhdSSkkSkShH.',
      '.HhdSSEeSEehH.',
      '.HhdSSSSSSSSd.',
      '.dd.SSmmmmSS..',
      '.....SSSSSS...',
    ],
    sukuna: [
      '..HH..HH..HH..',
      '.HhhHHhhHHhhH.',
      '.dhhhhhhhhhd..',
      '...dTTTTTTd...',
      '..STSSSSSSTS..',
      '..SSEeSSSEeS..',
      '..TTeeSSSeeT..',
      '...SSTTTTSS...',
      '...SSmmmmSS...',
      '....TTTTTT....',
    ],
  };

  // Chunky 18x16 Close-up Portraits (for HDBZ HUD & Char Select)
  const PORTRAIT_MATRICES = {
    yuji: [
      '....Hhh...HHH.....',
      '..HHhhhHHHhhhHH...',
      '.HhhhhhhhhhhhhhH..',
      '..dddhhhhhhhdhdd..',
      '...uuSSSSSSSSuu...',
      '...uSSkkkSSkkS....',
      '....SSSEeSSSEeS...',
      '....SSSSSSSSSSS...',
      '....SSSTTTTTTSS...',
      '.....SSmmmmmmS....',
      '......SSSSSSS.....',
      '...RRRRCCCCCCRRR..',
      '..RRRRRRCCCCRRRRR.',
      '.RRRRRRRCCCCRRRRRR',
    ],
    megumi: [
      '..HH.....HH....H..',
      '.HhhH...HhhH..HhH.',
      '..HhhHHHhhhhHHhhH.',
      'Hhhdhhhhhhhhhhdhh.',
      '.ddd.dSSSSSSd.ddd.',
      '....dSSkkkSkSSd...',
      '....SSSEeSSSEeS...',
      '....SSSSSSSSSSS...',
      '.....SSkmmmmkS....',
      '......SSSSSSS.....',
      '....CCCCCCCCCCC...',
      '...CCCCCCCGCCCCC..',
      '..CCCCCCCCCCCCCC..',
      '..CCCCCCCCCCCCCC..',
    ],
    gojo: [
      '...HH...HH...HH...',
      '..HhhH.HhhH.HhhH..',
      '.HhhhhhhhhhhhhhhH.',
      '..ddhhhhhhhhhhdd..',
      '...bbbbbbbbbbbb...',
      '..bBBBBBBBBBBBBb..',
      '..bbbbbbbbbbbbbb..',
      '...bbbbbbbbbbbb...',
      '....SSSSSSSSSS....',
      '....SSmmmmmmSS....',
      '.....SSSSSSSS.....',
      '...CCCCCCCCCCCC...',
      '..CCCCCCCCCCCCCC..',
      '..CCCCCCCCCCCCCC..',
    ],
    nobara: [
      '....HHHHHHHHHH....',
      '..HHhhhhhhhhhhHH..',
      '.HhhhdSSSSSSdhhhH.',
      '.HhhdSSkkkSkSShhH.',
      '.HhhdSSSEeSSEeShH.',
      '.HhhdSSSSSSSSSShH.',
      '.ddh.SSSmmmmSS.dd.',
      '......SSSSSSSS....',
      '....CCCCCCCCCCC...',
      '...CCCCCCCGCCCCC..',
      '..CCCCCCCCCCCCCC..',
      '..CCCCCCCCCCCCCC..',
    ],
    sukuna: [
      '...HH...HH...HH...',
      '..HhhH.HhhH.HhhH..',
      '.HhhhhhhhhhhhhhhH.',
      '..ddTTTTTTTTTTdd..',
      '...STTTTTTTTTTS...',
      '..SSSSkkSSSkkSSS..',
      '..SSSSEeSSSEeSSS..',
      '..TTTTeeSSSeeTTT..',
      '...SSSTTTTTTSSS...',
      '....SSmmmmmmSS....',
      '....TTTmmmmTTT....',
      '..WWWWWCCCCWWWWW..',
      '.WWWWWWCCCCWWWWWW.',
      'WWWWWWWCCCCWWWWWWW',
    ],
  };

  function buildColorMap(pal, isAttack = false, isHit = false, charId = '') {
    return {
      H: hexToAbgr(pal.hair.hi),
      h: hexToAbgr(pal.hair.base),
      d: hexToAbgr(pal.hair.shadow),
      u: hexToAbgr(pal.hair.dark),
      S: hexToAbgr(pal.skin.hi),
      s: hexToAbgr(pal.skin.base),
      k: hexToAbgr(pal.skin.shadow),
      E: hexToAbgr('#ffffff'),
      e: hexToAbgr(pal.eye),
      b: hexToAbgr(pal.hood.base),
      B: hexToAbgr(pal.hood.hi),
      T: hexToAbgr('#221126'),
      m: hexToAbgr(isAttack ? '#ffffff' : (isHit ? '#591c27' : '#853d3d')),
      C: hexToAbgr(charId === 'sukuna' ? pal.hood.base : pal.suit.base),
      R: hexToAbgr(pal.hood.base),
      G: hexToAbgr(pal.gold),
      W: hexToAbgr(pal.suit.base),
    };
  }

  // Hand-pixeled VFX Prop Matrices (drawn on the same 52x46 logical grid!)
  const PROP_MATRICES = {
    // Yuji's signature black-core cyan-blue Divergent Fist flame from the reference!
    yujiFlame: [
      '...cc....',
      '..cCCc...',
      '.cCWWCc..',
      '.cCWWCc..',
      'cCWWWWCc.',
      'cCWKKWCc.',
      'cCWKKWCc.',
      '.cCKKCc..',
      '..cccc...',
    ],
    // Megumi's shadowy star-eyed Shikigami emerging behind him (exact match to left of image!)
    megumiShadow: [
      '......k....k.......',
      '....kkKKKKKkk......',
      '...kKKKrrWrrKKk....',
      '..kKKKWWWWWKKKKk...',
      '.kKKKKKrrWrrKKKk...',
      '.kKKKKKKrKrKKKKk...',
      '..kKKKKKKKKKKKK....',
      'k..kKKKKKKKKKk.....',
      'kk.kKKKKKKKKk......',
      '.kkkkkkkkkkkkk..kk.',
      '..kkkkkkkkkkkkkkkk.',
    ],
    // Gojo's spinning Red & White spiral pinwheel from the reference!
    gojoRedSpiral: [
      '....rrww...',
      '..rr...r...',
      '.w..r..r...',
      'r..rRWr..w.',
      '...rWWrr..r',
      '..r..r..r..',
      '.w...rr....',
    ],
    // Nobara's Wooden Hammer
    nobaraHammer: [
      '.bbbb.',
      'bBBBBb',
      'bBBBBb',
      '..kk..',
      '..kk..',
      '..kk..',
    ],
  };

  // Helper: draw integer chunky pixel limb segment (1px or 2px wide on logical grid)
  function drawPixelLimb(buf, x0, y0, x1, y1, thickness, col, shadowCol) {
    let ix0 = Math.round(x0), iy0 = Math.round(y0);
    const ix1 = Math.round(x1), iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0), sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0), sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      buf.rect(ix0, iy0, thickness, thickness, col);
      if (shadowCol && thickness >= 2) {
        buf.set(ix0 + thickness - 1, iy0 + thickness - 1, shadowCol);
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ix0 += sx; }
      if (e2 <= dx) { err += dx; iy0 += sy; }
    }
  }

  // Logical 52x46 Poses (anchor at (26, 42), standing ~34px tall)
  function createPose(overrides) {
    return Object.assign({
      hip: [0, -14],
      chest: [1, -23],
      head: [2, -32],
      fShoulder: [5, -22],
      fElbow: [9, -18],
      fHand: [12, -21],
      bShoulder: [-4, -22],
      bElbow: [-8, -18],
      bHand: [-10, -21],
      fHip: [3, -13],
      fKnee: [6, -7],
      fFoot: [8, -1],
      bHip: [-3, -13],
      bKnee: [-7, -7],
      bFoot: [-9, -1],
      showProp: true,
      propFrame: 0,
      smear: null,
      unmasked: false,
      attackExpr: false,
      hitExpr: false,
    }, overrides);
  }

  function buildCharacterPoses(charId) {
    // Iconic character idle poses matching media_1796572602968_7109acad.png!
    const makeIdle = (bob, pf) => {
      if (charId === 'yuji') {
        // Both fists out to sides engulfed in Divergent Fist cyan flames!
        return createPose({
          hip: [0, -14 + bob], chest: [0, -23 + bob], head: [1, -32 + bob],
          fShoulder: [5, -22 + bob], fElbow: [9, -20 + bob], fHand: [12, -23 + bob],
          bShoulder: [-5, -22 + bob], bElbow: [-9, -20 + bob], bHand: [-12, -23 + bob],
          fHip: [3, -13 + bob], fKnee: [7, -7], fFoot: [9, -1],
          bHip: [-3, -13 + bob], bKnee: [-7, -7], bFoot: [-10, -1],
          propFrame: pf,
        });
      }
      if (charId === 'megumi') {
        // Ten Shadows stance facing forward, hands in front, shadow shikigami behind!
        return createPose({
          hip: [1, -14 + bob], chest: [3, -23 + bob], head: [4, -32 + bob],
          fShoulder: [5, -22 + bob], fElbow: [9, -20 + bob], fHand: [11, -24 + bob],
          bShoulder: [-2, -22 + bob], bElbow: [4, -19 + bob], bHand: [9, -22 + bob],
          fHip: [3, -13 + bob], fKnee: [6, -7], fFoot: [7, -1],
          bHip: [-2, -13 + bob], bKnee: [-6, -7], bFoot: [-9, -1],
          propFrame: pf,
        });
      }
      if (charId === 'gojo') {
        // Leaning-back cocky stance with finger raised & spinning Reversal Red spiral!
        return createPose({
          hip: [-2, -14 + bob], chest: [-4, -23 + bob], head: [-4, -31 + bob],
          fShoulder: [1, -22 + bob], fElbow: [6, -21 + bob], fHand: [9, -26 + bob],
          bShoulder: [-7, -22 + bob], bElbow: [-9, -17 + bob], bHand: [-6, -15 + bob],
          fHip: [1, -13 + bob], fKnee: [3, -7], fFoot: [5, -1],
          bHip: [-3, -13 + bob], bKnee: [-1, -7], bFoot: [-4, -1],
          propFrame: pf,
        });
      }
      if (charId === 'nobara') {
        // Wide stance, hammer in back hand, cursed flame nail in front hand!
        return createPose({
          hip: [0, -13 + bob], chest: [0, -22 + bob], head: [0, -30 + bob],
          fShoulder: [4, -21 + bob], fElbow: [8, -20 + bob], fHand: [10, -23 + bob],
          bShoulder: [-4, -21 + bob], bElbow: [-8, -19 + bob], bHand: [-11, -22 + bob],
          fHip: [3, -12 + bob], fKnee: [6, -7], fFoot: [7, -1],
          bHip: [-3, -12 + bob], bKnee: [-6, -7], bFoot: [-8, -1],
          propFrame: pf,
        });
      }
      // Sukuna: arrogant forward lean, clawed hands
      return createPose({
        hip: [0, -15 + bob], chest: [2, -24 + bob], head: [4, -33 + bob],
        fShoulder: [6, -23 + bob], fElbow: [9, -18 + bob], fHand: [11, -15 + bob],
        bShoulder: [-4, -23 + bob], bElbow: [-8, -19 + bob], bHand: [-9, -15 + bob],
        fHip: [3, -14 + bob], fKnee: [7, -7], fFoot: [9, -1],
        bHip: [-3, -14 + bob], bKnee: [-7, -7], bFoot: [-9, -1],
        propFrame: pf,
      });
    };

    const idle = [makeIdle(0, 0), makeIdle(1, 1), makeIdle(0, 2), makeIdle(1, 3)];

    const walkF = [
      createPose({ hip: [1, -14], chest: [3, -23], head: [4, -32], fKnee: [7, -7], fFoot: [10, -1], bKnee: [-5, -7], bFoot: [-8, -2], fHand: [10, -21], bHand: [-5, -18], showProp: false }),
      createPose({ hip: [2, -13], chest: [4, -22], head: [5, -31], fKnee: [3, -7], fFoot: [3, -1], bKnee: [-1, -8], bFoot: [-3, -3], fHand: [7, -21], bHand: [3, -18], showProp: false }),
      createPose({ hip: [1, -14], chest: [3, -23], head: [4, -32], fKnee: [-4, -7], fFoot: [-7, -2], bKnee: [6, -7], bFoot: [9, -1], fHand: [5, -20], bHand: [6, -20], showProp: false }),
    ];

    const walkB = [
      createPose({ hip: [-1, -14], chest: [0, -23], head: [1, -32], fKnee: [6, -7], fFoot: [8, -1], bKnee: [-6, -7], bFoot: [-10, -1], fHand: [8, -23], bHand: [3, -21], showProp: false }),
      createPose({ hip: [-2, -13], chest: [-1, -22], head: [0, -31], fKnee: [2, -8], fFoot: [2, -2], bKnee: [-3, -7], bFoot: [-5, -1], fHand: [7, -22], bHand: [2, -20], showProp: false }),
    ];

    const crouch = [
      createPose({
        hip: [-1, -9], chest: [2, -16], head: [4, -24],
        fShoulder: [4, -15], fElbow: [8, -12], fHand: [11, -15],
        bShoulder: [-2, -15], bElbow: [-5, -12], bHand: [2, -13],
        fHip: [3, -8], fKnee: [8, -5], fFoot: [8, -1],
        bHip: [-3, -8], bKnee: [-7, -5], bFoot: [-9, -1],
        showProp: false,
      }),
    ];

    const jump = [
      createPose({
        hip: [0, -17], chest: [2, -26], head: [3, -35],
        fShoulder: [5, -25], fElbow: [8, -22], fHand: [10, -27],
        bShoulder: [-4, -25], bElbow: [-8, -21], bHand: [-6, -17],
        fHip: [3, -16], fKnee: [8, -11], fFoot: [5, -6],
        bHip: [-3, -16], bKnee: [-5, -10], bFoot: [-8, -5],
        showProp: false,
      }),
      createPose({
        hip: [0, -16], chest: [1, -25], head: [2, -34],
        fShoulder: [4, -24], fElbow: [8, -26], fHand: [11, -30],
        bShoulder: [-4, -24], bElbow: [-8, -25], bHand: [-10, -29],
        fHip: [3, -15], fKnee: [7, -9], fFoot: [8, -3],
        bHip: [-3, -15], bKnee: [-7, -9], bFoot: [-8, -3],
        showProp: false,
      }),
    ];

    const dash = [
      createPose({
        hip: [3, -13], chest: [8, -20], head: [11, -28],
        fShoulder: [9, -19], fElbow: [3, -17], fHand: [-2, -16],
        bShoulder: [5, -20], bElbow: [-2, -18], bHand: [-7, -17],
        fHip: [5, -12], fKnee: [10, -7], fFoot: [11, -1],
        bHip: [-1, -12], bKnee: [-7, -8], bFoot: [-13, -2],
        smear: { x1: -14, y1: -18, x2: 5, y2: -18 },
        showProp: false,
      }),
    ];

    const block = [
      createPose({
        hip: [-2, -14], chest: [0, -23], head: [1, -31],
        fShoulder: [4, -22], fElbow: [7, -21], fHand: [6, -28],
        bShoulder: [-2, -22], bElbow: [5, -19], bHand: [8, -26],
        showProp: false,
      }),
    ];

    const crouchBlock = [
      createPose({
        hip: [-2, -9], chest: [1, -16], head: [2, -23],
        fShoulder: [4, -15], fElbow: [7, -15], fHand: [6, -21],
        bShoulder: [-1, -15], bElbow: [5, -13], bHand: [7, -19],
        fHip: [3, -8], fKnee: [8, -5], fFoot: [8, -1],
        bHip: [-3, -8], bKnee: [-7, -5], bFoot: [-9, -1],
        showProp: false,
      }),
    ];

    const hit = [
      createPose({
        hip: [-3, -14], chest: [-6, -23], head: [-8, -31],
        fShoulder: [-2, -22], fElbow: [4, -25], fHand: [7, -28],
        bShoulder: [-7, -22], bElbow: [-12, -19], bHand: [-14, -22],
        hitExpr: true, showProp: false,
      }),
      createPose({
        hip: [-4, -13], chest: [-8, -21], head: [-10, -29],
        fShoulder: [-4, -20], fElbow: [2, -24], fHand: [5, -27],
        bShoulder: [-9, -20], bElbow: [-14, -18], bHand: [-16, -20],
        hitExpr: true, showProp: false,
      }),
    ];

    const knockdown = [
      createPose({
        hip: [-3, -17], chest: [-9, -20], head: [-15, -23],
        fShoulder: [-7, -21], fElbow: [-3, -26], fHand: [1, -30],
        bShoulder: [-10, -19], bElbow: [-14, -14], bHand: [-17, -10],
        fHip: [1, -16], fKnee: [7, -13], fFoot: [12, -11],
        bHip: [-2, -15], bKnee: [4, -9], bFoot: [8, -5],
        hitExpr: true, showProp: false,
      }),
      createPose({
        hip: [-2, -4], chest: [-9, -5], head: [-17, -6],
        fShoulder: [-8, -5], fElbow: [-5, -7], fHand: [-1, -5],
        bShoulder: [-10, -4], bElbow: [-14, -6], bHand: [-17, -4],
        fHip: [2, -4], fKnee: [9, -5], fFoot: [15, -3],
        bHip: [2, -3], bKnee: [8, -3], bFoot: [14, -2],
        hitExpr: true, showProp: false,
      }),
    ];

    const light = [
      createPose({
        hip: [-1, -14], chest: [0, -23], head: [1, -32],
        fShoulder: [3, -22], fElbow: [1, -19], fHand: [-2, -20],
        showProp: false,
      }),
      createPose({
        hip: [3, -14], chest: [6, -23], head: [7, -32],
        fShoulder: [8, -22], fElbow: [14, -23], fHand: [20, -23],
        fHip: [5, -13], fKnee: [9, -7], fFoot: [11, -1],
        smear: { x1: 10, y1: -23, x2: 22, y2: -23 },
        attackExpr: true, showProp: false,
      }),
      createPose({
        hip: [1, -14], chest: [3, -23], head: [3, -32],
        fShoulder: [5, -22], fElbow: [10, -21], fHand: [14, -22],
        showProp: false,
      }),
    ];

    const heavy = [
      createPose({
        hip: [-1, -14], chest: [-2, -23], head: [-1, -32],
        fHip: [1, -13], fKnee: [6, -17], fFoot: [3, -11],
        bHip: [-2, -14], bKnee: [-3, -8], bFoot: [-4, -1],
        showProp: false,
      }),
      createPose({
        hip: [1, -15], chest: [-3, -23], head: [-2, -32],
        fShoulder: [0, -22], fElbow: [5, -25], fHand: [9, -27],
        bShoulder: [-6, -22], bElbow: [-10, -19], bHand: [-11, -14],
        fHip: [4, -14], fKnee: [13, -20], fFoot: [21, -24],
        bHip: [-2, -14], bKnee: [-3, -8], bFoot: [-4, -1],
        smear: { x1: 10, y1: -20, x2: 23, y2: -26 },
        attackExpr: true, showProp: false,
      }),
      createPose({
        hip: [1, -14], chest: [-1, -23], head: [0, -32],
        fHip: [3, -14], fKnee: [9, -13], fFoot: [13, -9],
        bHip: [-2, -14], bKnee: [-4, -8], bFoot: [-5, -1],
        showProp: false,
      }),
    ];

    const crouchKick = [
      createPose({
        hip: [-2, -8], chest: [-3, -15], head: [-2, -23],
        fShoulder: [0, -14], fElbow: [5, -12], fHand: [8, -13],
        bShoulder: [-5, -14], bElbow: [-9, -10], bHand: [-11, -6],
        fHip: [3, -7], fKnee: [12, -4], fFoot: [20, -2],
        bHip: [-3, -7], bKnee: [-8, -5], bFoot: [-9, -1],
        smear: { x1: 9, y1: -3, x2: 22, y2: -2 },
        attackExpr: true, showProp: false,
      }),
    ];

    const launcher = [
      createPose({
        hip: [1, -11], chest: [3, -19], head: [5, -27],
        fShoulder: [5, -18], fElbow: [7, -12], fHand: [9, -9],
        showProp: false,
      }),
      createPose({
        hip: [2, -18], chest: [4, -27], head: [4, -36],
        fShoulder: [6, -26], fElbow: [9, -33], fHand: [11, -40],
        fHip: [4, -17], fKnee: [9, -11], fFoot: [6, -4],
        bHip: [-1, -17], bKnee: [-5, -9], bFoot: [-6, -1],
        smear: { x1: 8, y1: -22, x2: 12, y2: -41 },
        attackExpr: true, showProp: false,
      }),
    ];

    const airAttack = [
      createPose({
        hip: [1, -18], chest: [-2, -26], head: [-1, -34],
        fHip: [5, -17], fKnee: [13, -15], fFoot: [20, -11],
        bHip: [-2, -17], bKnee: [-7, -13], bFoot: [-11, -10],
        smear: { x1: 9, y1: -16, x2: 22, y2: -10 },
        attackExpr: true, showProp: false,
      }),
    ];

    const special1 = [
      createPose({
        hip: [-1, -14], chest: [1, -23], head: [2, -32],
        fShoulder: [4, -22], fElbow: [1, -21], fHand: [-3, -21],
        propFrame: 1,
      }),
      createPose({
        hip: [3, -13], chest: [7, -22], head: [7, -31],
        fShoulder: [9, -21], fElbow: [15, -22], fHand: [21, -22],
        bShoulder: [2, -22], bElbow: [-4, -19], bHand: [-8, -17],
        fHip: [5, -12], fKnee: [11, -7], fFoot: [13, -1],
        bHip: [-1, -12], bKnee: [-8, -7], bFoot: [-12, -1],
        smear: { x1: 11, y1: -22, x2: 23, y2: -22 },
        attackExpr: true, propFrame: 2,
      }),
    ];

    const special2 = [
      createPose({
        hip: [0, -15], chest: [1, -24], head: [1, -33],
        fShoulder: [4, -23], fElbow: [8, -27], fHand: [6, -32],
        bShoulder: [-3, -23], bElbow: [-7, -27], bHand: [-4, -32],
        attackExpr: true, propFrame: 2,
      }),
    ];

    const special3 = [
      createPose({
        hip: [4, -13], chest: [9, -21], head: [10, -29],
        fShoulder: [11, -20], fElbow: [17, -21], fHand: [22, -21],
        bShoulder: [4, -21], bElbow: [-4, -23], bHand: [-10, -24],
        fHip: [7, -12], fKnee: [13, -6], fFoot: [15, -1],
        bHip: [0, -12], bKnee: [-8, -7], bFoot: [-14, -1],
        smear: { x1: 10, y1: -21, x2: 24, y2: -21 },
        attackExpr: true, propFrame: 3,
      }),
    ];

    const superPose = [
      createPose({
        hip: [0, -15], chest: [1, -24], head: [2, -33],
        fShoulder: [4, -23], fElbow: [7, -22], fHand: [4, -27],
        bShoulder: [-3, -23], bElbow: [-6, -22], bHand: [2, -27],
        unmasked: charId === 'gojo',
        attackExpr: true, propFrame: 1,
      }),
      createPose({
        hip: [1, -16], chest: [2, -25], head: [2, -34],
        fShoulder: [5, -24], fElbow: [10, -28], fHand: [13, -33],
        bShoulder: [-3, -24], bElbow: [-8, -27], bHand: [-9, -32],
        unmasked: charId === 'gojo',
        attackExpr: true, propFrame: 2,
      }),
    ];

    const win = [makeIdle(0, 0)];
    if (charId === 'gojo') win[0].unmasked = true;

    return {
      idle, walk_f: walkF, walk_b: walkB, crouch, jump, dash, block,
      crouch_block: crouchBlock, hit, knockdown, light, heavy,
      crouch_kick: crouchKick, launcher, air_attack: airAttack,
      special1, special2, special3, super: superPose, win,
    };
  }

  function renderCharacterPose(charId, pal, pose) {
    const buf = new PixelBuffer(GRID_W, GRID_H);
    const ox = 26;
    const oy = 42;
    const p = (pt) => [Math.round(ox + pt[0]), Math.round(oy + pt[1])];

    const suitHi = hexToAbgr(pal.suit.hi);
    const suitBase = hexToAbgr(pal.suit.base);
    const suitSh = hexToAbgr(pal.suit.shadow);
    const skinHi = hexToAbgr(pal.skin.hi);
    const skinBase = hexToAbgr(pal.skin.base);
    const skinSh = hexToAbgr(pal.skin.shadow);
    const hoodBase = hexToAbgr(pal.hood.base);
    const hoodHi = hexToAbgr(pal.hood.hi);
    const shoeBase = hexToAbgr(pal.shoes.base);
    const shoeSh = hexToAbgr(pal.shoes.shadow);
    const goldCol = hexToAbgr(pal.gold);
    const tattooCol = hexToAbgr('#221126');

    const hip = p(pose.hip);
    const chest = p(pose.chest);
    const head = p(pose.head);
    const fSh = p(pose.fShoulder);
    const fEl = p(pose.fElbow);
    const fHa = p(pose.fHand);
    const bSh = p(pose.bShoulder);
    const bEl = p(pose.bElbow);
    const bHa = p(pose.bHand);
    const fHi = p(pose.fHip);
    const fKn = p(pose.fKnee);
    const fFo = p(pose.fFoot);
    const bHi = p(pose.bHip);
    const bKn = p(pose.bKnee);
    const bFo = p(pose.bFoot);

    // 1. Megumi's shadowy star-eyed Shikigami behind him (matches reference!)
    if (charId === 'megumi' && pose.showProp) {
      const shMap = {
        k: hexToAbgr('#2b1147'),
        K: hexToAbgr('#12071f'),
        W: hexToAbgr('#ffffff'),
        r: hexToAbgr('#ef4444'),
      };
      const bobY = pose.propFrame % 2;
      buf.drawMatrix(PROP_MATRICES.megumiShadow, shMap, hip[0] - 24, hip[1] - 6 + bobY, 1, false);
    }

    // 2. Back Arm
    const armCol = charId === 'sukuna' ? skinBase : suitBase;
    const armSh = charId === 'sukuna' ? skinSh : suitSh;
    drawPixelLimb(buf, bSh[0], bSh[1], bEl[0], bEl[1], 2, armCol, armSh);
    drawPixelLimb(buf, bEl[0], bEl[1], bHa[0], bHa[1], 2, armCol, armSh);
    buf.rect(bHa[0] - 1, bHa[1] - 1, 3, 3, skinBase);

    // 3. Back Leg
    const legCol = charId === 'nobara' ? hexToAbgr('#26283d') : suitBase;
    const legW = charId === 'nobara' ? 2 : 3;
    drawPixelLimb(buf, bHi[0] - 1, bHi[1], bKn[0] - 1, bKn[1], legW, legCol, suitSh);
    drawPixelLimb(buf, bKn[0] - 1, bKn[1], bFo[0] - 1, bFo[1], legW, legCol, suitSh);
    buf.rect(bFo[0] - 1, bFo[1] - 1, 4, 2, shoeBase);
    buf.set(bFo[0] + 2, bFo[1], shoeSh);

    // 4. Torso (Chunky Jujutsu jacket / Nobara dress / Sukuna kimono)
    const tx = Math.round((chest[0] + hip[0]) * 0.5);
    buf.rect(tx - 4, chest[1] - 1, 8, Math.max(6, hip[1] - chest[1] + 2), suitBase);
    buf.rect(tx - 4, chest[1] - 1, 2, Math.max(6, hip[1] - chest[1] + 2), suitHi);
    buf.rect(tx + 2, chest[1], 2, Math.max(5, hip[1] - chest[1] + 1), suitSh);

    if (charId === 'yuji') {
      // Iconic Red Hoodie Collar from reference!
      buf.rect(chest[0] - 4, chest[1] - 2, 8, 3, hoodBase);
      buf.rect(chest[0] - 3, chest[1] - 2, 5, 1, hoodHi);
      buf.set(tx + 1, chest[1] + 3, goldCol);
    } else if (charId === 'nobara') {
      // Jujutsu skirt flaring around hips + belt
      buf.rect(hip[0] - 5, hip[1] - 2, 10, 4, suitBase);
      buf.rect(hip[0] - 4, hip[1] - 3, 8, 1, hoodBase);
      buf.set(tx + 1, chest[1] + 2, goldCol);
    } else if (charId === 'sukuna') {
      // Exposed chest + black sash + kimono skirt
      buf.rect(tx - 1, chest[1], 4, 5, skinBase);
      buf.rect(hip[0] - 4, hip[1] - 2, 8, 2, hoodBase);
      buf.rect(hip[0] - 5, hip[1], 10, 4, suitBase);
    } else {
      buf.set(tx + 1, chest[1] + 2, goldCol);
      buf.set(tx + 1, chest[1] + 5, goldCol);
    }

    // 5. Front Leg
    drawPixelLimb(buf, fHi[0] - 1, fHi[1], fKn[0] - 1, fKn[1], legW, legCol, suitSh);
    drawPixelLimb(buf, fKn[0] - 1, fKn[1], fFo[0] - 1, fFo[1], legW, legCol, suitSh);
    buf.rect(fFo[0] - 1, fFo[1] - 1, 4, 2, shoeBase);
    if (charId === 'yuji') {
      buf.rect(fFo[0] - 1, fFo[1], 4, 1, hexToAbgr('#ffffff'));
    }

    // 6. Head Matrix (14x11)
    const headKey = (charId === 'gojo' && pose.unmasked) ? 'gojo_unmasked' : charId;
    const headRows = HEAD_MATRICES[headKey] || HEAD_MATRICES.yuji;
    const headMap = buildColorMap(pal, pose.attackExpr, pose.hitExpr, charId);
    buf.drawMatrix(headRows, headMap, head[0] - 7, head[1] - 6, 1, false);

    // 7. Front Arm & Hand
    drawPixelLimb(buf, fSh[0], fSh[1], fEl[0], fEl[1], 2, armCol, armSh);
    drawPixelLimb(buf, fEl[0], fEl[1], fHa[0], fHa[1], 2, armCol, armSh);
    if (charId === 'sukuna') {
      buf.set(Math.round((fEl[0] + fHa[0]) * 0.5), Math.round((fEl[1] + fHa[1]) * 0.5), tattooCol);
    }
    buf.rect(fHa[0] - 1, fHa[1] - 1, 3, 3, skinHi);

    // 8. Signature Weapons & Cursed Flames from Reference Image!
    if (pose.showProp) {
      if (charId === 'yuji') {
        const fMap = {
          c: hexToAbgr(pal.cursed.shadow),
          C: hexToAbgr(pal.cursed.base),
          W: hexToAbgr(pal.cursed.hi),
          K: hexToAbgr('#110a1a'),
        };
        const flicker = pose.propFrame % 2;
        buf.drawMatrix(PROP_MATRICES.yujiFlame, fMap, fHa[0] - 4, fHa[1] - 7 + flicker, 1, false);
        buf.drawMatrix(PROP_MATRICES.yujiFlame, fMap, bHa[0] - 4, bHa[1] - 7 + (1 - flicker), 1, true);
      } else if (charId === 'gojo') {
        const rMap = {
          r: hexToAbgr('#e11d48'),
          R: hexToAbgr('#fb7185'),
          W: hexToAbgr('#ffffff'),
          w: hexToAbgr('#fecdd3'),
        };
        buf.drawMatrix(PROP_MATRICES.gojoRedSpiral, rMap, fHa[0] - 3, fHa[1] - 8, 1, pose.propFrame % 2 === 1);
      } else if (charId === 'nobara') {
        const hMap = {
          b: hexToAbgr('#78350f'),
          B: hexToAbgr('#d97706'),
          k: hexToAbgr('#92400e'),
        };
        const fMap = {
          c: hexToAbgr(pal.cursed.shadow),
          C: hexToAbgr(pal.cursed.base),
          W: hexToAbgr(pal.cursed.hi),
          K: hexToAbgr('#110a1a'),
        };
        buf.drawMatrix(PROP_MATRICES.nobaraHammer, hMap, bHa[0] - 3, bHa[1] - 5, 1, false);
        buf.drawMatrix(PROP_MATRICES.yujiFlame, fMap, fHa[0] - 3, fHa[1] - 7, 1, false);
      }
    }

    // 9. Attack Smear
    if (pose.smear) {
      drawPixelLimb(buf, ox + pose.smear.x1, oy + pose.smear.y1, ox + pose.smear.x2, oy + pose.smear.y2, 2, hexToAbgr(pal.cursed.hi), hexToAbgr(pal.cursed.base));
    }

    // 10. Signature warm dark-purple 1px pixel outline (#1b1024)
    buf.applyOutline(hexToAbgr(pal.outline), false);

    // Upscale strictly 3x nearest-neighbor so every pixel is chunky & crisp!
    const scale3x = (srcCanvas) => {
      const c = document.createElement('canvas');
      c.width = SPRITE_W;
      c.height = SPRITE_H;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(srcCanvas, 0, 0, SPRITE_W, SPRITE_H);
      return c;
    };

    const auraR = scale3x(buf.toAuraCanvas(hexToAbgr(pal.cursed.shadow), false));
    const auraL = scale3x(buf.toAuraCanvas(hexToAbgr(pal.cursed.shadow), true));

    return {
      right: scale3x(buf.toCanvas(false)),
      left: scale3x(buf.toCanvas(true)),
      auraRight: auraR,
      auraLeft: auraL,
    };
  }

  function bakePortrait(charId, pal, scale = 2) {
    const rows = PORTRAIT_MATRICES[charId];
    const h = rows.length;
    const w = rows[0].length;
    const buf = new PixelBuffer(w, h);
    const map = buildColorMap(pal, true, false, charId);
    buf.drawMatrix(rows, map, 0, 0, 1, false);
    buf.applyOutline(hexToAbgr(pal.outline), false);

    const c = document.createElement('canvas');
    c.width = w * scale;
    c.height = h * scale;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf.toCanvas(false), 0, 0, c.width, c.height);
    return c;
  }

  const VFX_MATRICES = {
    wolf: [
      '...kk..kk.....',
      '..kKKkkKKk....',
      '.kKWWKKWWKk...',
      'kKKeKKKKeeKKk.',
      'kKKKKWWWWKKKKk',
      '.KKKKKKKKKKKK.',
      '..kKk.kKk.kKk.',
    ],
    nue: [
      '..yy......yy..',
      '.yyyy....yyyy.',
      'yyyyyWWWWyyyyy',
      '..yyyWeeWyyy..',
      '....yWWWWy....',
      '.....yyyy.....',
    ],
    slash: [
      '...CC...',
      '.CCwwC..',
      'CwwwwCC.',
      'CwwwCC..',
      '.CCCC...',
    ],
    arrow: [
      '.....FF...',
      'FFFFFyyF..',
      'yyyyyyyyF.',
      'FFFFFyyF..',
      '.....FF...',
    ],
    nail: [
      '..cc..',
      '.cWWc.',
      'cccccc',
      '..CC..',
      '..CC..',
    ],
  };

  function bakeVfxSprites() {
    const vfx = {};
    const makeMatrixSprite = (key, map, scale = 3) => {
      const rows = VFX_MATRICES[key];
      const buf = new PixelBuffer(rows[0].length, rows.length);
      buf.drawMatrix(rows, map, 0, 0, 1, false);
      buf.applyOutline(hexToAbgr('#1b1024'), false);
      const bakeDir = (flip) => {
        const c = document.createElement('canvas');
        c.width = buf.width * scale;
        c.height = buf.height * scale;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(buf.toCanvas(flip), 0, 0, c.width, c.height);
        return c;
      };
      return { right: bakeDir(false), left: bakeDir(true) };
    };

    vfx.wolf = makeMatrixSprite('wolf', {
      k: hexToAbgr('#2b1147'), K: hexToAbgr('#12071f'),
      W: hexToAbgr('#e2e8f0'), e: hexToAbgr('#ef4444'),
    }, 3);
    vfx.nue = makeMatrixSprite('nue', {
      y: hexToAbgr('#f59e0b'), W: hexToAbgr('#7c3aed'), e: hexToAbgr('#38bdf8'),
    }, 3);
    vfx.slash = makeMatrixSprite('slash', {
      C: hexToAbgr('#dc2626'), w: hexToAbgr('#fecaca'),
    }, 4);
    vfx.arrow = makeMatrixSprite('arrow', {
      F: hexToAbgr('#ea580c'), y: hexToAbgr('#fef08a'),
    }, 3);
    vfx.nail = makeMatrixSprite('nail', {
      c: hexToAbgr('#0284c7'), C: hexToAbgr('#94a3b8'), W: hexToAbgr('#e0f7ff'),
    }, 3);

    return vfx;
  }

  function bakeStage(stageId) {
    const W = 426;
    const H = 240;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    if (stageId === 'valley') {
      const sky = ['#2a8be0', '#48a6f0', '#6ec0f7', '#96d7fa', '#bee9fc'];
      sky.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * 24, W, 24);
      });
      ctx.fillStyle = '#e6f6ff';
      [[30, 34, 64, 12], [180, 26, 86, 14], [320, 42, 74, 12]].forEach(([cx, cy, cw, ch]) => {
        ctx.fillRect(cx, cy, cw, ch);
        ctx.fillRect(cx + 12, cy - 6, cw - 24, 6);
      });
      const drawRidge = (pts, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, 140);
        pts.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(W, 140);
        ctx.closePath();
        ctx.fill();
      };
      drawRidge([[55, 86], [115, 108], [185, 76], [260, 104], [335, 68], [400, 92], [426, 84]], '#8cb8b5');
      drawRidge([[35, 104], [100, 92], [160, 114], [240, 88], [315, 106], [375, 84], [426, 102]], '#649694');
      ctx.fillStyle = '#2d5c46';
      for (let x = 0; x < W; x += 6) {
        const th = 7 + ((x * 17) % 8);
        ctx.fillRect(x, 124 - th, 6, th + 4);
      }
      ctx.fillStyle = '#2294d6';
      ctx.fillRect(0, 124, W, 64);
      ctx.fillStyle = '#3cb4ed';
      ctx.fillRect(0, 124, W, 16);
      ctx.fillStyle = '#8be2ff';
      for (let y = 132; y < 182; y += 8) {
        for (let x = (y % 16) + 8; x < W; x += 38) {
          ctx.fillRect(x, y, 16, 2);
        }
      }
      ctx.fillStyle = '#529e3b';
      ctx.fillRect(14, 148, 86, 10);
      ctx.fillStyle = '#c29248';
      ctx.fillRect(16, 158, 82, 4);
      ctx.fillStyle = '#d98c45';
      ctx.fillRect(386, 134, 40, 56);
      ctx.fillStyle = '#4a9e38';
      ctx.fillRect(384, 130, 42, 6);

      ctx.fillStyle = '#3d9941';
      ctx.fillRect(0, 186, W, 54);
      ctx.fillStyle = '#5ec250';
      ctx.fillRect(0, 186, W, 6);
      ctx.fillStyle = '#286e2e';
      ctx.fillRect(0, 214, W, 26);
    } else if (stageId === 'shibuya') {
      const skyColors = ['#0c081c', '#150d2e', '#1e1240', '#291752', '#331c5e'];
      skyColors.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * 28, W, 28);
      });
      [[0, 56, 36, 134, '#110c22'], [34, 40, 44, 150, '#16102c'],
       [108, 30, 52, 160, '#181130'], [196, 24, 58, 166, '#1a1336'],
       [292, 36, 48, 154, '#171130'], [376, 42, 50, 148, '#16102c']].forEach(([x, y, w, h, col]) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
        for (let wy = y + 8; wy < 175; wy += 9) {
          for (let wx = x + 5; wx < x + w - 6; wx += 7) {
            if (((wx * 13 + wy * 7) % 11) < 3) {
              ctx.fillStyle = ((wx + wy) % 5 === 0) ? '#38bdf8' : '#fef08a';
              ctx.fillRect(wx, wy, 3, 4);
            }
          }
        }
      });
      ctx.fillStyle = '#1e1b2b';
      ctx.fillRect(0, 190, W, 50);
      ctx.fillStyle = '#2e2942';
      ctx.fillRect(0, 190, W, 4);
    } else {
      const sky = ['#070b18', '#0d152b', '#14203d', '#1c2b4f'];
      sky.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * 38, W, 38);
      });
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(325, 54, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(156, 78, 10, 112);
      ctx.fillRect(260, 78, 10, 112);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(132, 72, 162, 10);
      ctx.fillRect(144, 96, 138, 7);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, 190, W, 50);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 190, W, 4);
    }

    return c;
  }

  function bakeAll() {
    const fighters = {};
    Object.keys(PALETTES).forEach((charId) => {
      const def = PALETTES[charId];
      const poses = buildCharacterPoses(charId);
      const variants = {};
      ['p1', 'p2'].forEach((variant) => {
        const pal = def[variant];
        const anims = {};
        Object.keys(poses).forEach((animName) => {
          anims[animName] = poses[animName].map((pose) => renderCharacterPose(charId, pal, pose));
        });
        variants[variant] = {
          anims,
          portrait: bakePortrait(charId, pal, 2),
          portrait2x: bakePortrait(charId, pal, 3),
          pal,
        };
      });
      fighters[charId] = {
        id: charId,
        name: def.name,
        short: def.short,
        title: def.title,
        theme: def.theme,
        accent: def.accent,
        variants,
      };
    });

    const stages = {
      valley: { id: 'valley', name: 'VALE JUJUTSU (HDBZ)', canvas: bakeStage('valley') },
      shibuya: { id: 'shibuya', name: 'ESTACAO DE SHIBUYA', canvas: bakeStage('shibuya') },
      shrine: { id: 'shrine', name: 'TEMPLO JUJUTSU', canvas: bakeStage('shrine') },
    };

    const vfx = bakeVfxSprites();

    return {
      SPRITE_W,
      SPRITE_H,
      ANCHOR_X,
      ANCHOR_Y,
      fighters,
      stages,
      vfx,
    };
  }

  JJK.PALETTES = PALETTES;
  JJK.bakeAssets = bakeAll;
})(window.JJK);
