// Core Pixel Art Rasterizer, Palette Shader & Arcade Bitmap Font
// Designed for crisp 1:1 CPS2 / Hyper Dragon Ball Z MUGEN style pixel art.

window.JJK = window.JJK || {};

(function (JJK) {
  'use strict';

  function hexToAbgr(hex) {
    if (!hex || hex === 'transparent') return 0;
    let h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    const r = parseInt(h.slice(0, 2), 16) & 0xff;
    const g = parseInt(h.slice(2, 4), 16) & 0xff;
    const b = parseInt(h.slice(4, 6), 16) & 0xff;
    const a = h.length === 8 ? (parseInt(h.slice(6, 8), 16) & 0xff) : 255;
    return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }

  class PixelBuffer {
    constructor(width, height) {
      this.width = width | 0;
      this.height = height | 0;
      this.pixels = new Uint32Array(this.width * this.height);
    }

    clear() {
      this.pixels.fill(0);
    }

    clone() {
      const copy = new PixelBuffer(this.width, this.height);
      copy.pixels.set(this.pixels);
      return copy;
    }

    set(x, y, abgr) {
      const ix = x | 0;
      const iy = y | 0;
      if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height || abgr === 0) return;
      this.pixels[iy * this.width + ix] = abgr;
    }

    get(x, y) {
      const ix = x | 0;
      const iy = y | 0;
      if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return 0;
      return this.pixels[iy * this.width + ix];
    }

    rect(x, y, w, h, abgr) {
      const x0 = Math.max(0, x | 0);
      const y0 = Math.max(0, y | 0);
      const x1 = Math.min(this.width, (x + w) | 0);
      const y1 = Math.min(this.height, (y + h) | 0);
      for (let py = y0; py < y1; py++) {
        const row = py * this.width;
        for (let px = x0; px < x1; px++) {
          this.pixels[row + px] = abgr;
        }
      }
    }

    disc(cx, cy, r, abgr) {
      const r2 = r * r;
      const x0 = Math.floor(cx - r);
      const x1 = Math.ceil(cx + r);
      const y0 = Math.floor(cy - r);
      const y1 = Math.ceil(cy + r);
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const dx = px - cx;
          const dy = py - cy;
          if (dx * dx + dy * dy <= r2) {
            this.set(px, py, abgr);
          }
        }
      }
    }

    ellipse(cx, cy, rx, ry, abgr) {
      if (rx <= 0 || ry <= 0) return;
      const x0 = Math.floor(cx - rx);
      const x1 = Math.ceil(cx + rx);
      const y0 = Math.floor(cy - ry);
      const y1 = Math.ceil(cy + ry);
      const invRx2 = 1 / (rx * rx);
      const invRy2 = 1 / (ry * ry);
      for (let py = y0; py <= y1; py++) {
        const dy = py - cy;
        for (let px = x0; px <= x1; px++) {
          const dx = px - cx;
          if (dx * dx * invRx2 + dy * dy * invRy2 <= 1) {
            this.set(px, py, abgr);
          }
        }
      }
    }

    triangle(x1, y1, x2, y2, x3, y3, abgr) {
      const minX = Math.max(0, Math.floor(Math.min(x1, x2, x3)));
      const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x1, x2, x3)));
      const minY = Math.max(0, Math.floor(Math.min(y1, y2, y3)));
      const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y1, y2, y3)));

      const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);
      const area = edge(x1, y1, x2, y2, x3, y3);
      if (Math.abs(area) < 0.001) return;
      const s = area > 0 ? 1 : -1;

      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const w0 = edge(x2, y2, x3, y3, px + 0.5, py + 0.5) * s;
          const w1 = edge(x3, y3, x1, y1, px + 0.5, py + 0.5) * s;
          const w2 = edge(x1, y1, x2, y2, px + 0.5, py + 0.5) * s;
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
            this.pixels[py * this.width + px] = abgr;
          }
        }
      }
    }

    // Draws a HDBZ-style cel-shaded tapered capsule (muscular limbs, torso folds, belts)
    shadedCapsule(x1, y1, x2, y2, r1, r2, palette) {
      // palette: { hi, base, shadow } as ABGR ints
      const minX = Math.max(0, Math.floor(Math.min(x1 - r1, x2 - r2) - 1));
      const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x1 + r1, x2 + r2) + 1));
      const minY = Math.max(0, Math.floor(Math.min(y1 - r1, y2 - r2) - 1));
      const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y1 + r1, y2 + r2) + 1));

      const vx = x2 - x1;
      const vy = y2 - y1;
      const len2 = vx * vx + vy * vy;

      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          let t = 0;
          if (len2 > 0.0001) {
            t = ((px - x1) * vx + (py - y1) * vy) / len2;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
          }
          const cx = x1 + vx * t;
          const cy = y1 + vy * t;
          const r = r1 + (r2 - r1) * t;
          const dx = px - cx;
          const dy = py - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 <= r * r) {
            // Top-left directional cel shading (-0.65, -0.75)
            const nx = r > 0 ? dx / r : 0;
            const ny = r > 0 ? dy / r : 0;
            const light = nx * -0.62 + ny * -0.78;
            let col = palette.base;
            if (light > 0.34 && palette.hi) col = palette.hi;
            else if (light < -0.22 && palette.shadow) col = palette.shadow;
            this.pixels[py * this.width + px] = col;
          }
        }
      }
    }

    // Draws a shaded polygon/quad with directional 4-tone cel shading
    shadedQuad(p1, p2, p3, p4, palette) {
      return this.shadedPoly([p1, p2, p3, p4], palette);
    }

    // Draws any convex/concave polygon with crisp HDBZ 4-tone cel shading
    shadedPoly(pts, palette) {
      let minX = this.width, maxX = 0, minY = this.height, maxY = 0;
      let cx = 0, cy = 0;
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0];
        const py = pts[i][1];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        cx += px;
        cy += py;
      }
      cx /= pts.length;
      cy /= pts.length;
      minX = Math.max(0, Math.floor(minX));
      maxX = Math.min(this.width - 1, Math.ceil(maxX));
      minY = Math.max(0, Math.floor(minY));
      maxY = Math.min(this.height - 1, Math.ceil(maxY));
      const rx = Math.max(1, (maxX - minX) * 0.5);
      const ry = Math.max(1, (maxY - minY) * 0.5);

      const n = pts.length;
      for (let py = minY; py <= maxY; py++) {
        const sy = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const sx = px + 0.5;
          let inside = false;
          for (let i = 0, j = n - 1; i < n; j = i++) {
            const xi = pts[i][0], yi = pts[i][1];
            const xj = pts[j][0], yj = pts[j][1];
            if (((yi > sy) !== (yj > sy)) && (sx < (xj - xi) * (sy - yi) / (yj - yi + 1e-7) + xi)) {
              inside = !inside;
            }
          }
          if (inside) {
            const nx = (px - cx) / rx;
            const ny = (py - cy) / ry;
            const light = nx * -0.58 + ny * -0.81;
            let col = palette.base;
            if (light > 0.36 && palette.hi) col = palette.hi;
            else if (light < -0.45 && palette.deep) col = palette.deep;
            else if (light < -0.15 && palette.shadow) col = palette.shadow;
            this.pixels[py * this.width + px] = col;
          }
        }
      }
    }

    // Pixel-snapped 1px line for cloth folds, muscle definition & creases
    line(x0, y0, x1, y1, abgr) {
      let ix0 = Math.round(x0), iy0 = Math.round(y0);
      const ix1 = Math.round(x1), iy1 = Math.round(y1);
      const dx = Math.abs(ix1 - ix0), sx = ix0 < ix1 ? 1 : -1;
      const dy = -Math.abs(iy1 - iy0), sy = iy0 < iy1 ? 1 : -1;
      let err = dx + dy;
      while (true) {
        this.set(ix0, iy0, abgr);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; ix0 += sx; }
        if (e2 <= dx) { err += dx; iy0 += sy; }
      }
    }

    // Blits an ASCII pixel matrix with color map
    drawMatrix(rows, colorMap, ox, oy, scale = 1, flipX = false) {
      const h = rows.length;
      if (!h) return;
      const w = rows[0].length;
      for (let r = 0; r < h; r++) {
        const line = rows[r];
        for (let c = 0; c < line.length; c++) {
          const ch = line[c];
          if (ch === '.' || ch === ' ') continue;
          const col = colorMap[ch];
          if (!col) continue;
          const dc = flipX ? (w - 1 - c) : c;
          if (scale === 1) {
            this.set(ox + dc, oy + r, col);
          } else {
            this.rect(ox + dc * scale, oy + r * scale, scale, scale, col);
          }
        }
      }
    }

    // Adds a crisp 1px dark outline around non-transparent pixels (signature CPS2/HDBZ look)
    applyOutline(outlineAbgr, includeDiagonals = false) {
      const w = this.width;
      const h = this.height;
      const src = new Uint32Array(this.pixels);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (src[idx] !== 0) continue;
          const up = y > 0 && src[(y - 1) * w + x] !== 0;
          const down = y < h - 1 && src[(y + 1) * w + x] !== 0;
          const left = x > 0 && src[y * w + (x - 1)] !== 0;
          const right = x < w - 1 && src[y * w + (x + 1)] !== 0;
          let hit = up || down || left || right;
          if (!hit && includeDiagonals) {
            const ul = x > 0 && y > 0 && src[(y - 1) * w + (x - 1)] !== 0;
            const ur = x < w - 1 && y > 0 && src[(y - 1) * w + (x + 1)] !== 0;
            const dl = x > 0 && y < h - 1 && src[(y + 1) * w + (x - 1)] !== 0;
            const dr = x < w - 1 && y < h - 1 && src[(y + 1) * w + (x + 1)] !== 0;
            hit = ul || ur || dl || dr;
          }
          if (hit) {
            this.pixels[idx] = outlineAbgr;
          }
        }
      }
    }

    // Adds an outer aura glow / cursed energy rim
    applyAuraRim(rimAbgr) {
      const w = this.width;
      const h = this.height;
      const src = new Uint32Array(this.pixels);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (src[idx] !== 0) continue;
          if (
            (y > 0 && src[(y - 1) * w + x] !== 0) ||
            (y < h - 1 && src[(y + 1) * w + x] !== 0) ||
            (x > 0 && src[y * w + (x - 1)] !== 0) ||
            (x < w - 1 && src[y * w + (x + 1)] !== 0)
          ) {
            this.pixels[idx] = rimAbgr;
          }
        }
      }
    }

    toAuraCanvas(auraAbgr, flipX = false) {
      const c = document.createElement('canvas');
      c.width = this.width;
      c.height = this.height;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(this.width, this.height);
      const dst32 = new Uint32Array(img.data.buffer);
      const w = this.width;
      const h = this.height;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const sx = flipX ? (w - 1 - x) : x;
          if (this.pixels[row + sx] !== 0) {
            dst32[row + x] = auraAbgr;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    toCanvas(flipX = false) {
      const c = document.createElement('canvas');
      c.width = this.width;
      c.height = this.height;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(this.width, this.height);
      const dst32 = new Uint32Array(img.data.buffer);
      if (!flipX) {
        dst32.set(this.pixels);
      } else {
        const w = this.width;
        const h = this.height;
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            dst32[row + (w - 1 - x)] = this.pixels[row + x];
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }
  }

  // Crisp 5x7 Arcade Pixel Font (supports A-Z, 0-9, punctuation, Portuguese accents mapped cleanly)
  const FONT_5X7 = {
    'A': ['01110','10001','10001','11111','10001','10001','10001'],
    'B': ['11110','10001','10001','11110','10001','10001','11110'],
    'C': ['01111','10000','10000','10000','10000','10000','01111'],
    'D': ['11110','10001','10001','10001','10001','10001','11110'],
    'E': ['11111','10000','10000','11110','10000','10000','11111'],
    'F': ['11111','10000','10000','11110','10000','10000','10000'],
    'G': ['01111','10000','10000','10111','10001','10001','01110'],
    'H': ['10001','10001','10001','11111','10001','10001','10001'],
    'I': ['11111','00100','00100','00100','00100','00100','11111'],
    'J': ['00111','00010','00010','00010','10010','10010','01100'],
    'K': ['10001','10010','10100','11000','10100','10010','10001'],
    'L': ['10000','10000','10000','10000','10000','10000','11111'],
    'M': ['10001','11011','10101','10101','10001','10001','10001'],
    'N': ['10001','11001','10101','10011','10001','10001','10001'],
    'O': ['01110','10001','10001','10001','10001','10001','01110'],
    'P': ['11110','10001','10001','11110','10000','10000','10000'],
    'Q': ['01110','10001','10001','10001','10101','10010','01101'],
    'R': ['11110','10001','10001','11110','10100','10010','10001'],
    'S': ['01111','10000','10000','01110','00001','00001','11110'],
    'T': ['11111','00100','00100','00100','00100','00100','00100'],
    'U': ['10001','10001','10001','10001','10001','10001','01110'],
    'V': ['10001','10001','10001','10001','10001','01010','00100'],
    'W': ['10001','10001','10001','10101','10101','11011','10001'],
    'X': ['10001','10001','01010','00100','01010','10001','10001'],
    'Y': ['10001','10001','01010','00100','00100','00100','00100'],
    'Z': ['11111','00001','00010','00100','01000','10000','11111'],
    '0': ['01110','10011','10101','10101','11001','10001','01110'],
    '1': ['00100','01100','00100','00100','00100','00100','01110'],
    '2': ['01110','10001','00001','00110','01000','10000','11111'],
    '3': ['11110','00001','00001','01110','00001','00001','11110'],
    '4': ['00010','00110','01010','10010','11111','00010','00010'],
    '5': ['11111','10000','11110','00001','00001','10001','01110'],
    '6': ['01110','10000','10000','11110','10001','10001','01110'],
    '7': ['11111','00001','00010','00100','01000','01000','01000'],
    '8': ['01110','10001','10001','01110','10001','10001','01110'],
    '9': ['01110','10001','10001','01111','00001','00001','01110'],
    ':': ['00000','00100','00100','00000','00100','00100','00000'],
    '!': ['00100','00100','00100','00100','00100','00000','00100'],
    '?': ['01110','10001','00010','00100','00100','00000','00100'],
    '.': ['00000','00000','00000','00000','00000','00000','00100'],
    ',': ['00000','00000','00000','00000','00000','00100','01000'],
    '-': ['00000','00000','00000','11111','00000','00000','00000'],
    '+': ['00000','00100','00100','11111','00100','00100','00000'],
    '/': ['00001','00010','00010','00100','01000','01000','10000'],
    '[': ['01110','01000','01000','01000','01000','01000','01110'],
    ']': ['01110','00010','00010','00010','00010','00010','01110'],
    '(': ['00010','00100','01000','01000','01000','00100','00010'],
    ')': ['01000','00100','00010','00010','00010','00100','01000'],
    '>': ['10000','01000','00100','00010','00100','01000','10000'],
    '<': ['00001','00010','00100','01000','00100','00010','00001'],
    '%': ['11001','11010','00010','00100','01000','01011','10011'],
    ' ': ['00000','00000','00000','00000','00000','00000','00000'],
  };

  function normalizeText(str) {
    return String(str)
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function measurePixelText(text, scale = 1, spacing = 1) {
    const clean = normalizeText(text);
    if (!clean.length) return 0;
    return clean.length * (5 * scale) + (clean.length - 1) * spacing * scale;
  }

  function drawPixelText(ctx, text, x, y, opts = {}) {
    const {
      scale = 1,
      color = '#ffffff',
      shadow = '#090612',
      outline = null,
      align = 'left',
      spacing = 1,
      gradientTop = null,
      gradientBottom = null,
    } = opts;

    const clean = normalizeText(text);
    const totalW = measurePixelText(clean, scale, spacing);
    let dx = Math.round(x);
    if (align === 'center') dx = Math.round(x - totalW / 2);
    else if (align === 'right') dx = Math.round(x - totalW);
    const dy = Math.round(y);

    const drawGlyphs = (ox, oy, fillCol) => {
      ctx.fillStyle = fillCol;
      let cx = ox;
      for (let i = 0; i < clean.length; i++) {
        const glyph = FONT_5X7[clean[i]] || FONT_5X7[' '];
        for (let r = 0; r < 7; r++) {
          const row = glyph[r];
          for (let c = 0; c < 5; c++) {
            if (row[c] === '1') {
              ctx.fillRect(cx + c * scale, oy + r * scale, scale, scale);
            }
          }
        }
        cx += (5 + spacing) * scale;
      }
    };

    if (outline) {
      drawGlyphs(dx - scale, dy, outline);
      drawGlyphs(dx + scale, dy, outline);
      drawGlyphs(dx, dy - scale, outline);
      drawGlyphs(dx, dy + scale, outline);
      drawGlyphs(dx - scale, dy - scale, outline);
      drawGlyphs(dx + scale, dy + scale, outline);
    } else if (shadow) {
      drawGlyphs(dx + scale, dy + scale, shadow);
    }

    if (gradientTop && gradientBottom) {
      let cx = dx;
      for (let i = 0; i < clean.length; i++) {
        const glyph = FONT_5X7[clean[i]] || FONT_5X7[' '];
        for (let r = 0; r < 7; r++) {
          ctx.fillStyle = r < 3 ? gradientTop : (r === 3 ? color : gradientBottom);
          const row = glyph[r];
          for (let c = 0; c < 5; c++) {
            if (row[c] === '1') {
              ctx.fillRect(cx + c * scale, dy + r * scale, scale, scale);
            }
          }
        }
        cx += (5 + spacing) * scale;
      }
    } else {
      drawGlyphs(dx, dy, color);
    }
  }

  JJK.hexToAbgr = hexToAbgr;
  JJK.PixelBuffer = PixelBuffer;
  JJK.drawPixelText = drawPixelText;
  JJK.measurePixelText = measurePixelText;
})(window.JJK);
