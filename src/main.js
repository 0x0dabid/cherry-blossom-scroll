import { PetalSystem, Petal } from './petals.js';
import { STORY } from './story.js';
import { prepareWithSegments, layoutWithLines } from '@chenglou/pretext';

// ─── Config ──────────────────────────────────────────────────────
const FONT = '400 19px "Noto Serif JP", serif';
const TITLE_FONT = '700 28px "Noto Serif JP", serif';
const SUBTITLE_FONT = '400 13px "Noto Serif JP", serif';
const LINE_HEIGHT = 30;
const CONSTRAINT_DIST = 1.15;
const UNLOCK_THRESHOLD = 2;
const ITERATIONS = 12;
const DAMPING = 0.96;
const GRAVITY = 0.18;
const CHAR_RADIUS = 8;
const PUSH_RADIUS = 80;
const PUSH_FORCE = 2.5;
const PAGE_WIDTH = 700;
const MARGIN = 48;

// ─── Canvas ──────────────────────────────────────────────────────
const canvas = document.getElementById('scroll');
const ctx = canvas.getContext('2d');
const dpr = window.devicePixelRatio || 1;
let W, H;

// ─── Petal System ────────────────────────────────────────────────
const petalSystem = new PetalSystem();

// ─── Mouse ───────────────────────────────────────────────────────
let mouseX = -1000, mouseY = -1000;
let prevMouseX = -1000, prevMouseY = -1000;
let mouseVX = 0, mouseVY = 0;
let mouseDown = false;
let dragIdx = -1;
let dragOffsetX = 0, dragOffsetY = 0;

canvas.addEventListener('mousemove', e => {
  mouseX = e.clientX; mouseY = e.clientY;
});
canvas.addEventListener('mousedown', e => {
  mouseDown = true;
  // Find closest unlocked letter to grab
  let bestDist = 30;
  dragIdx = -1;
  for (let i = 0; i < letters.length; i++) {
    if (letters[i].locked) continue;
    const l = letters[i];
    const cx = l.x + l.w / 2, cy = l.y + LINE_HEIGHT / 2;
    const d = Math.hypot(cx - mouseX, cy - mouseY);
    if (d < bestDist) {
      bestDist = d;
      dragIdx = i;
      dragOffsetX = l.x - mouseX;
      dragOffsetY = l.y - mouseY;
    }
  }
});
canvas.addEventListener('mouseup', () => {
  mouseDown = false;
  dragIdx = -1;
});
canvas.addEventListener('mouseleave', () => {
  mouseDown = false;
  dragIdx = -1;
});
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  const t = e.touches[0];
  mouseX = t.clientX; mouseY = t.clientY;
  mouseDown = true;
  let bestDist = 40;
  dragIdx = -1;
  for (let i = 0; i < letters.length; i++) {
    if (letters[i].locked) continue;
    const l = letters[i];
    const cx = l.x + l.w / 2, cy = l.y + LINE_HEIGHT / 2;
    const d = Math.hypot(cx - mouseX, cy - mouseY);
    if (d < bestDist) {
      bestDist = d;
      dragIdx = i;
      dragOffsetX = l.x - mouseX;
      dragOffsetY = l.y - mouseY;
    }
  }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  const t = e.touches[0];
  mouseX = t.clientX; mouseY = t.clientY;
}, { passive: false });
canvas.addEventListener('touchend', () => {
  mouseDown = false;
  dragIdx = -1;
});

// ─── Text / Letters ──────────────────────────────────────────────
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const measureCtx = document.createElement('canvas').getContext('2d');
let letters = [];
let restLengths = [];
let titleLines = [];
let prepared = null;

function getPageRect() {
  const pw = Math.min(PAGE_WIDTH, W - 40);
  const ph = Math.min(H - 40, 920);
  return {
    x: Math.round((W - pw) / 2),
    y: Math.round(Math.max(20, (H - ph) / 2)),
    w: pw,
    h: ph,
  };
}

function layoutPositions(maxWidth) {
  measureCtx.font = FONT;
  const allGraphemes = [...segmenter.segment(STORY)].map(s => s.segment);
  const graphemeWidths = allGraphemes.map(g => measureCtx.measureText(g).width);

  const positions = [];
  let x = 0;
  let lineY = 0;

  for (let gi = 0; gi < allGraphemes.length; gi++) {
    const g = allGraphemes[gi];
    const w = graphemeWidths[gi];

    if (g === ' ' && x > 0) {
      let wordW = 0;
      for (let j = gi + 1; j < allGraphemes.length && allGraphemes[j] !== ' '; j++) {
        wordW += graphemeWidths[j];
      }
      if (x + w + wordW > maxWidth) {
        positions.push({ x: x + MARGIN, y: lineY, w });
        x = 0;
        lineY += LINE_HEIGHT;
        continue;
      }
    }

    positions.push({ x: x + MARGIN, y: lineY, w });
    x += w;
  }

  return { positions, allGraphemes, graphemeWidths };
}

async function initText() {
  await document.fonts.ready;
  measureCtx.font = FONT;

  const page = getPageRect();
  const textWidth = page.w - MARGIN * 2;
  const titleSpace = 95;

  const { positions, allGraphemes } = layoutPositions(textWidth);

  // Build zig-zag string order using pretext for line breaks
  prepared = prepareWithSegments(STORY, FONT);
  const { lines } = layoutWithLines(prepared, textWidth, LINE_HEIGHT);

  const lineIndices = [];
  let gi = 0;
  for (let li = 0; li < lines.length; li++) {
    const lineGraphemes = [...segmenter.segment(lines[li].text)].map(s => s.segment);
    const indices = [];
    for (let j = 0; j < lineGraphemes.length; j++) {
      indices.push(gi++);
    }
    lineIndices.push(indices);
  }

  // Zig-zag: snake so last line L->R
  const lastLineIdx = lineIndices.length - 1;
  const needFlip = lastLineIdx % 2 === 1;
  const stringOrder = [];
  for (let li = 0; li < lineIndices.length; li++) {
    const reversed = needFlip ? (li % 2 === 0) : (li % 2 === 1);
    if (reversed) {
      stringOrder.push(...[...lineIndices[li]].reverse());
    } else {
      stringOrder.push(...lineIndices[li]);
    }
  }

  // Build letters in string order
  letters = stringOrder.map(ri => {
    const p = positions[ri];
    const drawY = p.y + page.y + MARGIN + titleSpace;
    return {
      ch: allGraphemes[ri],
      w: p.w,
      x: p.x + page.x,
      y: drawY,
      ox: p.x + page.x,
      oy: drawY,
      px: p.x + page.x,
      py: drawY,
      readingIdx: ri,
      locked: true,
    };
  });

  // Compute rest lengths
  restLengths = [];
  for (let i = 0; i < letters.length - 1; i++) {
    const a = letters[i], b = letters[i + 1];
    const dist = Math.hypot(
      (b.ox + b.w / 2) - (a.ox + a.w / 2),
      (b.oy + LINE_HEIGHT / 2) - (a.oy + LINE_HEIGHT / 2)
    );
    restLengths.push(dist * CONSTRAINT_DIST);
  }

  // Unlock last few letters so user can grab them
  const last = letters.length - 1;
  for (let i = last; i > last - 6 && i >= 0; i--) {
    letters[i].locked = false;
  }
}

// ─── Physics ─────────────────────────────────────────────────────

function simulate() {
  // Unlock propagation: if next letter is unlocked and pulled far, unlock this one
  for (let i = letters.length - 2; i >= 0; i--) {
    if (letters[i].locked && !letters[i + 1].locked) {
      const a = letters[i], b = letters[i + 1];
      const dx = (b.x + b.w / 2) - (a.ox + a.w / 2);
      const dy = (b.y + LINE_HEIGHT / 2) - (a.oy + LINE_HEIGHT / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > restLengths[i] + UNLOCK_THRESHOLD) {
        a.locked = false;
        a.px = a.x;
        a.py = a.y;
      }
    }
  }

  // Mouse push on nearby unlocked letters
  if (!mouseDown) {
    for (let i = 0; i < letters.length; i++) {
      if (letters[i].locked) continue;
      const l = letters[i];
      const cx = l.x + l.w / 2, cy = l.y + LINE_HEIGHT / 2;
      const dx = cx - mouseX, dy = cy - mouseY;
      const dist = Math.hypot(dx, dy);
      if (dist < PUSH_RADIUS && dist > 0.1) {
        const force = (1 - dist / PUSH_RADIUS) * PUSH_FORCE;
        const speed = Math.hypot(mouseVX, mouseVY);
        if (speed > 2) {
          l.x += (dx / dist) * force * Math.min(speed * 0.3, 5);
          l.y += (dy / dist) * force * Math.min(speed * 0.3, 5);
        }
      }
    }
  }

  // Drag
  if (mouseDown && dragIdx >= 0 && dragIdx < letters.length) {
    const l = letters[dragIdx];
    l.x = mouseX + dragOffsetX;
    l.y = mouseY + dragOffsetY;
    l.px = l.x;
    l.py = l.y;
  }

  // Verlet integration
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (l.locked || (mouseDown && i === dragIdx)) continue;
    const vx = (l.x - l.px) * DAMPING;
    const vy = (l.y - l.py) * DAMPING;
    l.px = l.x;
    l.py = l.y;
    l.x += vx;
    l.y += vy + GRAVITY;
  }

  // Distance constraints
  for (let iter = 0; iter < ITERATIONS; iter++) {
    for (let i = 0; i < letters.length - 1; i++) {
      const a = letters[i], b = letters[i + 1];
      if (a.locked && b.locked) continue;
      const ax = a.x + a.w / 2, ay = a.y + LINE_HEIGHT / 2;
      const bx = b.x + b.w / 2, by = b.y + LINE_HEIGHT / 2;
      const dx = bx - ax, dy = by - ay;
      const dist = Math.hypot(dx, dy) || 0.001;
      const diff = (dist - restLengths[i]) / dist;
      const aFixed = a.locked || (mouseDown && i === dragIdx);
      const bFixed = b.locked || (mouseDown && i + 1 === dragIdx);
      if (aFixed && !bFixed) {
        b.x -= dx * diff; b.y -= dy * diff;
      } else if (!aFixed && bFixed) {
        a.x += dx * diff; a.y += dy * diff;
      } else if (!aFixed && !bFixed) {
        a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
      }
    }
  }

  // Letter collision
  for (let i = 0; i < letters.length; i++) {
    if (letters[i].locked) continue;
    const a = letters[i];
    const acx = a.x + a.w / 2, acy = a.y + LINE_HEIGHT / 2;
    for (let j = i + 1; j < letters.length; j++) {
      if (letters[j].locked) continue;
      if (Math.abs(i - j) === 1) continue;
      const b = letters[j];
      const bcx = b.x + b.w / 2, bcy = b.y + LINE_HEIGHT / 2;
      const dx = bcx - acx, dy = bcy - acy;
      const dist = Math.hypot(dx, dy) || 0.001;
      const minDist = CHAR_RADIUS * 2;
      if (dist < minDist) {
        const overlap = (minDist - dist) / dist * 0.5;
        const aD = mouseDown && i === dragIdx;
        const bD = mouseDown && j === dragIdx;
        if (aD) { b.x += dx * overlap; b.y += dy * overlap; }
        else if (bD) { a.x -= dx * overlap; a.y -= dy * overlap; }
        else { a.x -= dx * overlap; a.y -= dy * overlap; b.x += dx * overlap; b.y += dy * overlap; }
      }
    }
  }

  // Boundary
  const page = getPageRect();
  const bounce = 0.3;
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (l.locked || (mouseDown && i === dragIdx)) continue;
    if (l.x < 0) { l.x = 0; l.px = l.x + (l.x - l.px) * bounce; }
    if (l.x + l.w > W) { l.x = W - l.w; l.px = l.x + (l.x - l.px) * bounce; }
    if (l.y < 0) { l.y = 0; l.py = l.y + (l.y - l.py) * bounce; }
    if (l.y + LINE_HEIGHT > H) { l.y = H - LINE_HEIGHT; l.py = l.y + (l.y - l.py) * bounce; }
  }
}

// ─── Drawing ─────────────────────────────────────────────────────

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPaperBackground() {
  const page = getPageRect();

  ctx.save();
  ctx.fillStyle = '#f5ece0';
  ctx.shadowColor = 'rgba(0,0,0,0.12)';
  ctx.shadowBlur = 25;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;
  roundRect(ctx, page.x, page.y, page.w, page.h, 3);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Paper fiber texture
  ctx.globalAlpha = 0.025;
  for (let i = 0; i < 200; i++) {
    const fx = page.x + Math.random() * page.w;
    const fy = page.y + Math.random() * page.h;
    const fl = Math.random() * 10 + 3;
    const fa = Math.random() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.strokeStyle = '#8b7355';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  // Decorative border
  ctx.strokeStyle = 'rgba(139,115,85,0.18)';
  ctx.lineWidth = 1;
  const bm = MARGIN - 10;
  roundRect(ctx, page.x + bm, page.y + bm, page.w - bm * 2, page.h - bm * 2, 2);
  ctx.stroke();
  ctx.restore();
}

function drawTitle() {
  const page = getPageRect();
  ctx.save();
  ctx.font = TITLE_FONT;
  ctx.fillStyle = '#2c1810';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('花 散 り', page.x + page.w / 2, page.y + MARGIN + 8);

  ctx.font = SUBTITLE_FONT;
  ctx.fillStyle = '#8b7355';
  ctx.fillText('Cherry Blossom Scroll', page.x + page.w / 2, page.y + MARGIN + 44);

  // Decorative line
  const lineY = page.y + MARGIN + 70;
  ctx.beginPath();
  ctx.moveTo(page.x + page.w / 2 - 50, lineY);
  ctx.lineTo(page.x + page.w / 2 + 50, lineY);
  ctx.strokeStyle = 'rgba(139,115,85,0.3)';
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Hanko seal
  ctx.fillStyle = '#c0392b';
  ctx.globalAlpha = 0.7;
  const sealX = page.x + page.w - MARGIN - 18;
  const sealY = page.y + MARGIN + 10;
  roundRect(ctx, sealX, sealY, 16, 16, 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawLetters() {
  ctx.save();
  ctx.font = FONT;
  ctx.textBaseline = 'top';

  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    const isDragging = mouseDown && i === dragIdx;

    // Shadow for unlocked letters
    if (!l.locked) {
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#000';
      ctx.fillText(l.ch, l.x + 1.5, l.y + 2);
      ctx.restore();
    }

    // Color: unlocked letters get slightly warmer
    if (l.locked) {
      ctx.fillStyle = '#2c1810';
      ctx.globalAlpha = 0.85;
    } else if (isDragging) {
      ctx.fillStyle = '#c0392b';
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#3d2015';
      ctx.globalAlpha = 0.92;
    }

    ctx.fillText(l.ch, l.x, l.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ─── Branch Particles ───────────────────────────────────────────
let branchParticles = [];
function spawnBranchParticle() {
  if (Math.random() > 0.003) return;
  branchParticles.push({
    x: Math.random() * W, y: -20,
    vx: (Math.random() - 0.5) * 0.5, vy: Math.random() * 0.5 + 0.3,
    rotation: Math.random() * Math.PI * 2, rotSpeed: (Math.random() - 0.5) * 0.02,
    length: Math.random() * 12 + 8, petals: Math.floor(Math.random() * 3) + 1,
  });
}
function updateBranchParticles() {
  for (let i = branchParticles.length - 1; i >= 0; i--) {
    const b = branchParticles[i];
    b.x += b.vx + petalSystem.wind.x * 0.3;
    b.y += b.vy;
    b.rotation += b.rotSpeed;
    if (b.y > H + 20) branchParticles.splice(i, 1);
  }
}
function drawBranchParticles() {
  ctx.save();
  for (const b of branchParticles) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rotation);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(b.length, 0);
    ctx.strokeStyle = 'rgba(139,90,60,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let j = 0; j < b.petals; j++) {
      ctx.beginPath();
      ctx.arc(b.length * (0.5 + j * 0.2), -3 + Math.random() * 6, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,183,197,0.7)';
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// ─── Hint ────────────────────────────────────────────────────────
let hintAlpha = 0;
let hintTime = 0;

function drawHint() {
  if (letters.length === 0) return;
  const last = letters[letters.length - 1];
  if (last.locked) return;

  hintTime += 0.03;
  hintAlpha = Math.min(1, hintAlpha + 0.01);

  const bobY = Math.sin(hintTime) * 5;
  const hx = last.x + last.w / 2;
  const hy = last.y + LINE_HEIGHT + 10 + bobY;

  ctx.save();
  ctx.globalAlpha = hintAlpha * 0.6;
  ctx.font = '12px "Noto Serif JP", serif';
  ctx.fillStyle = '#8b7355';
  ctx.textAlign = 'center';
  ctx.fillText('← drag', hx + 30, hy);
  ctx.restore();
}

// ─── Main Loop ───────────────────────────────────────────────────
const FIXED_DT = 1 / 120;
const MAX_STEPS = 4;
let accumulator = 0;
let lastFrameTime = -1;

function mainLoop(now) {
  if (lastFrameTime < 0) { lastFrameTime = now; requestAnimationFrame(mainLoop); return; }
  const dt = Math.min((now - lastFrameTime) / 1000, MAX_STEPS * FIXED_DT);
  lastFrameTime = now;

  // Mouse velocity
  mouseVX = (mouseX - prevMouseX) * 0.5 + mouseVX * 0.5;
  mouseVY = (mouseY - prevMouseY) * 0.5 + mouseVY * 0.5;
  prevMouseX = mouseX;
  prevMouseY = mouseY;

  // Physics at fixed timestep
  accumulator += dt;
  while (accumulator >= FIXED_DT) {
    simulate();
    accumulator -= FIXED_DT;
  }

  // Petals
  petalSystem.update(mouseX, mouseY, mouseVX, mouseVY, prevMouseX, prevMouseY);
  spawnBranchParticle();
  updateBranchParticles();

  // ─── Draw ────────────────────────────────────────────────
  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = '#e8ddd0';
  ctx.fillRect(0, 0, W, H);

  // Atmospheric blobs
  ctx.save();
  ctx.globalAlpha = 0.12;
  const t = now / 1000;
  for (let i = 0; i < 6; i++) {
    const bx = (Math.sin(t * 0.2 + i * 1.7) * 0.5 + 0.5) * W;
    const by = (Math.cos(t * 0.15 + i * 2.3) * 0.5 + 0.5) * H;
    ctx.beginPath();
    ctx.arc(bx, by, 35 + Math.sin(t + i) * 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,200,210,0.5)';
    ctx.fill();
  }
  ctx.restore();

  drawPaperBackground();
  drawTitle();
  drawLetters();
  drawHint();
  drawBranchParticles();
  petalSystem.draw(ctx);

  requestAnimationFrame(mainLoop);
}

// ─── Init ────────────────────────────────────────────────────────

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  petalSystem.resize(W, H);
}

async function init() {
  resize();
  petalSystem.init(W, H);
  await initText();

  // Seed initial petals
  for (let i = 0; i < 25; i++) petalSystem.spawn(1);
  for (let i = 0; i < 12; i++) {
    const x = W * 0.2 + Math.random() * W * 0.6;
    const y = H - Math.random() * 25;
    const petal = new Petal(x, y, W, H);
    petal.land(y);
    petalSystem.landedPetals.push(petal);
    const hIdx = Math.floor(x / petalSystem.heightMapRes);
    if (hIdx >= 0 && hIdx < petalSystem.heightMap.length) {
      petalSystem.heightMap[hIdx] += petal.size * 0.35;
    }
  }

  window.addEventListener('resize', () => {
    resize();
    // Recompute rest positions on resize
    if (letters.length > 0) {
      const page = getPageRect();
      const textWidth = page.w - MARGIN * 2;
      const { positions } = layoutPositions(textWidth);
      const titleSpace = 95;
      for (let i = 0; i < letters.length; i++) {
        const ri = letters[i].readingIdx;
        if (ri < positions.length) {
          const np = positions[ri];
          const nx = np.x + page.x;
          const ny = np.y + page.y + MARGIN + titleSpace;
          if (letters[i].locked) {
            letters[i].x = nx; letters[i].y = ny;
            letters[i].ox = nx; letters[i].oy = ny;
            letters[i].px = nx; letters[i].py = ny;
          } else {
            letters[i].ox = nx; letters[i].oy = ny;
          }
        }
      }
    }
  });

  requestAnimationFrame(mainLoop);
}

init();
