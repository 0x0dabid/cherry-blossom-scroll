import { PetalSystem, Petal } from './petals.js';
import { STORY } from './story.js';
import { prepareWithSegments, layoutNextLine } from '@chenglou/pretext';

// ─── Configuration ───────────────────────────────────────────────
const CONFIG = {
  pageWidth: 700,
  fontSize: 19,
  lineHeight: 30,
  margin: 48,
  textColor: '#2c1810',
  textColorWind: '#6b3a2a',
  paperColor: '#f5ece0',
  paperColorAlt: '#f0e5d5',
  titleFont: '700 28px "Noto Serif JP", serif',
  bodyFont: '400 19px "Noto Serif JP", serif',
  sealColor: '#c0392b',
};

// ─── Canvas Setup ────────────────────────────────────────────────
const canvas = document.getElementById('scroll');
const ctx = canvas.getContext('2d');
const dpr = window.devicePixelRatio || 1;

let W, H;
function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  petalSystem.resize(W, H);
  needsRelayout = true;
}

// ─── Petal System ────────────────────────────────────────────────
const petalSystem = new PetalSystem();

// ─── Mouse State ─────────────────────────────────────────────────
let mouseX = W / 2, mouseY = H / 2;
let prevMouseX = mouseX, prevMouseY = mouseY;
let mouseVX = 0, mouseVY = 0;

canvas.addEventListener('mousemove', e => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  mouseX = e.touches[0].clientX;
  mouseY = e.touches[0].clientY;
}, { passive: false });

// ─── Text Layout with Pretext ────────────────────────────────────
let prepared = null;
let layoutLines = [];
let needsRelayout = true;
let bodyFont = CONFIG.bodyFont;

async function initText() {
  await document.fonts.ready;
  prepared = prepareWithSegments(STORY, bodyFont);
  needsRelayout = true;
}

function getPageRect() {
  const pw = Math.min(CONFIG.pageWidth, W - 40);
  const ph = Math.min(H - 60, 900);
  return {
    x: Math.round((W - pw) / 2),
    y: Math.round(Math.max(30, (H - ph) / 2)),
    w: pw,
    h: ph,
  };
}

function computeLayout() {
  if (!prepared) return;
  layoutLines = [];

  const page = getPageRect();
  const margin = CONFIG.margin;
  const textAreaWidth = page.w - margin * 2;

  // Get obstacles from petal accumulation
  const obstacles = petalSystem.getObstacles();

  // Layout text line by line, adjusting width for obstacles
  // Leave space for title area (title + subtitle + decorative line ~90px)
  const titleSpace = 95;
  let cursor = { segmentIndex: 0, graphemeIndex: 0 };
  let y = page.y + margin + titleSpace;
  let lineIndex = 0;

  while (y + CONFIG.lineHeight <= page.y + page.h - margin) {
    // Find available horizontal spans at this y
    const lineTop = y;
    const lineBot = y + CONFIG.lineHeight;
    const spans = getAvailableSpans(lineTop, lineBot, page.x + margin, textAreaWidth, obstacles);

    if (spans.length === 0) {
      y += CONFIG.lineHeight;
      continue;
    }

    // Use the first (widest) span for now
    // For multi-span text wrapping, we'd need more complex logic
    const span = spans.reduce((a, b) => (b.w > a.w ? b : a), { w: 0 });

    if (span.w < 30) {
      y += CONFIG.lineHeight;
      continue;
    }

    const line = layoutNextLine(prepared, cursor, span.w);
    if (line === null) break;

    layoutLines.push({
      text: line.text,
      x: span.x,
      y: y,
      width: line.width,
      lineIndex: lineIndex++,
    });

    cursor = line.end;
    y += CONFIG.lineHeight;
  }
}

function getAvailableSpans(lineTop, lineBot, startX, totalWidth, obstacles) {
  // Start with full width
  let spans = [{ x: startX, w: totalWidth }];

  for (const obs of obstacles) {
    if (lineBot < obs.y || lineTop > obs.y + obs.height) continue;

    const obsLeft = obs.x;
    const obsRight = obs.x + obs.width;

    const newSpans = [];
    for (const span of spans) {
      const spanLeft = span.x;
      const spanRight = span.x + span.w;

      if (obsRight <= spanLeft || obsLeft >= spanRight) {
        newSpans.push(span);
      } else {
        if (obsLeft > spanLeft) {
          newSpans.push({ x: spanLeft, w: obsLeft - spanLeft });
        }
        if (obsRight < spanRight) {
          newSpans.push({ x: obsRight, w: spanRight - obsRight });
        }
      }
    }
    spans = newSpans;
  }

  return spans;
}

// ─── Drawing ─────────────────────────────────────────────────────

function drawPaperBackground() {
  const page = getPageRect();

  // Washi paper base
  ctx.save();
  ctx.fillStyle = CONFIG.paperColor;
  ctx.shadowColor = 'rgba(0,0,0,0.15)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, page.x, page.y, page.w, page.h, 3);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Paper fiber texture
  ctx.globalAlpha = 0.03;
  for (let i = 0; i < 300; i++) {
    const fx = page.x + Math.random() * page.w;
    const fy = page.y + Math.random() * page.h;
    const fl = Math.random() * 12 + 3;
    const fa = Math.random() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.strokeStyle = '#8b7355';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // Subtle vertical lines (like washi grain)
  ctx.globalAlpha = 0.015;
  for (let x = page.x + 20; x < page.x + page.w; x += 15 + Math.random() * 10) {
    ctx.beginPath();
    ctx.moveTo(x, page.y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, page.y + page.h);
    ctx.strokeStyle = '#a09070';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.restore();

  // Decorative border
  ctx.save();
  ctx.strokeStyle = 'rgba(139,115,85,0.2)';
  ctx.lineWidth = 1;
  const bm = CONFIG.margin - 12;
  roundRect(ctx, page.x + bm, page.y + bm, page.w - bm * 2, page.h - bm * 2, 2);
  ctx.stroke();
  ctx.restore();
}

function drawTitle() {
  const page = getPageRect();
  ctx.save();
  ctx.font = CONFIG.titleFont;
  ctx.fillStyle = CONFIG.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Title
  ctx.fillText('花 散 り', page.x + page.w / 2, page.y + CONFIG.margin + 8);

  // Subtitle
  ctx.font = '400 13px "Noto Serif JP", serif';
  ctx.fillStyle = '#8b7355';
  ctx.fillText('Cherry Blossom Scroll', page.x + page.w / 2, page.y + CONFIG.margin + 44);

  // Decorative line
  const lineY = page.y + CONFIG.margin + 70;
  const lineW = 60;
  ctx.beginPath();
  ctx.moveTo(page.x + page.w / 2 - lineW, lineY);
  ctx.lineTo(page.x + page.w / 2 + lineW, lineY);
  ctx.strokeStyle = 'rgba(139,115,85,0.3)';
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Small seal/stamp (hanko)
  const sealX = page.x + page.w - CONFIG.margin - 20;
  const sealY = page.y + CONFIG.margin + 10;
  ctx.fillStyle = CONFIG.sealColor;
  ctx.globalAlpha = 0.7;
  roundRect(ctx, sealX, sealY, 18, 18, 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.restore();
}

function drawText() {
  const page = getPageRect();
  const titleHeight = 90; // space reserved for title
  ctx.save();
  ctx.font = bodyFont;
  ctx.textBaseline = 'top';

  for (const line of layoutLines) {
    const drawY = line.y;

    // Skip if outside page bounds
    if (drawY < page.y + CONFIG.margin + 90 || drawY + CONFIG.lineHeight > page.y + page.h - CONFIG.margin) {
      continue;
    }

    // Calculate wind lean effect near mouse
    const dx = line.x + line.width / 2 - mouseX;
    const dy = drawY + CONFIG.lineHeight / 2 - mouseY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const windInfluence = Math.max(0, 1 - dist / 200);

    if (windInfluence > 0.05) {
      const lean = windInfluence * mouseVX * 0.008;
      const offsetX = windInfluence * mouseVX * 0.15;

      ctx.save();
      ctx.translate(line.x + line.width / 2 + offsetX, drawY + CONFIG.lineHeight / 2);
      ctx.rotate(lean);
      ctx.translate(-(line.x + line.width / 2 + offsetX), -(drawY + CONFIG.lineHeight / 2));

      ctx.fillStyle = CONFIG.textColorWind;
      ctx.globalAlpha = Math.max(0.5, 1 - windInfluence * 0.3);

      // Draw characters individually for wind displacement
      const chars = line.text;
      let charX = line.x + offsetX * 0.5;
      for (let i = 0; i < chars.length; i++) {
        const charDx = charX - mouseX;
        const charDy = drawY - mouseY;
        const charDist = Math.sqrt(charDx * charDx + charDy * charDy);
        const charWind = Math.max(0, 1 - charDist / 150);
        const charOffsetX = charWind * mouseVX * 0.2;
        const charOffsetY = charWind * mouseVY * 0.05;

        ctx.fillText(chars[i], charX + charOffsetX, drawY + charOffsetY);
        charX += ctx.measureText(chars[i]).width;
      }
      ctx.restore();
    } else {
      ctx.fillStyle = CONFIG.textColor;
      ctx.globalAlpha = 0.88;
      ctx.fillText(line.text, line.x, drawY);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawPetalGlow() {
  // Draw soft glow around petal accumulation
  ctx.save();
  const obstacles = petalSystem.getObstacles();
  for (const obs of obstacles) {
    const gradient = ctx.createRadialGradient(
      obs.x + obs.width / 2,
      obs.y + obs.height / 2,
      0,
      obs.x + obs.width / 2,
      obs.y + obs.height / 2,
      obs.height * 2
    );
    gradient.addColorStop(0, 'rgba(255,183,197,0.08)');
    gradient.addColorStop(1, 'rgba(255,183,197,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(obs.x - obs.height, obs.y - obs.height, obs.width + obs.height * 2, obs.height * 3);
  }
  ctx.restore();
}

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

// ─── Falling Branch Particles (small sakura twigs) ──────────────

let branchParticles = [];
function spawnBranchParticle() {
  if (Math.random() > 0.003) return; // rare
  branchParticles.push({
    x: Math.random() * W,
    y: -20,
    vx: (Math.random() - 0.5) * 0.5,
    vy: Math.random() * 0.5 + 0.3,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.02,
    length: Math.random() * 15 + 10,
    petals: Math.floor(Math.random() * 3) + 1,
  });
}

function updateBranchParticles() {
  for (let i = branchParticles.length - 1; i >= 0; i--) {
    const b = branchParticles[i];
    b.x += b.vx + petalSystem.wind.x * 0.3;
    b.y += b.vy;
    b.rotation += b.rotSpeed;
    if (b.y > H + 20) {
      branchParticles.splice(i, 1);
    }
  }
}

function drawBranchParticles() {
  ctx.save();
  for (const b of branchParticles) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rotation);

    // Branch
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(b.length, 0);
    ctx.strokeStyle = 'rgba(139,90,60,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Tiny petals on branch
    for (let j = 0; j < b.petals; j++) {
      const px = b.length * (0.5 + j * 0.2);
      const py = -3 + Math.random() * 6;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,183,197,0.7)';
      ctx.fill();
    }

    ctx.restore();
  }
  ctx.restore();
}

// ─── Main Loop ───────────────────────────────────────────────────

let lastTime = 0;
let frameCount = 0;

function mainLoop(time) {
  const dt = Math.min(32, time - lastTime);
  lastTime = time;
  frameCount++;

  // Update mouse velocity
  mouseVX = (mouseX - prevMouseX) * 0.5 + mouseVX * 0.5;
  mouseVY = (mouseY - prevMouseY) * 0.5 + mouseVY * 0.5;
  prevMouseX = mouseX;
  prevMouseY = mouseY;

  // Update petal system
  petalSystem.update(mouseX, mouseY, mouseVX, mouseVY, prevMouseX, prevMouseY);

  // Branch particles
  spawnBranchParticle();
  updateBranchParticles();

  // Relayout text every few frames when petals are moving
  if (frameCount % 3 === 0 || needsRelayout) {
    computeLayout();
    needsRelayout = false;
  }

  // ─── Draw ────────────────────────────────────────────────────
  ctx.clearRect(0, 0, W, H);

  // Full background
  ctx.fillStyle = '#e8ddd0';
  ctx.fillRect(0, 0, W, H);

  // Background atmospheric petals (behind paper)
  ctx.save();
  ctx.globalAlpha = 0.15;
  for (let i = 0; i < 8; i++) {
    const t = time / 1000;
    const bx = (Math.sin(t * 0.2 + i * 1.7) * 0.5 + 0.5) * W;
    const by = (Math.cos(t * 0.15 + i * 2.3) * 0.5 + 0.5) * H;
    ctx.beginPath();
    ctx.arc(bx, by, 40 + Math.sin(t + i) * 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,200,210,0.5)';
    ctx.fill();
  }
  ctx.restore();

  // Paper scroll
  drawPaperBackground();
  drawTitle();
  drawText();

  // Petal glow
  drawPetalGlow();

  // Branch particles
  drawBranchParticles();

  // Petals on top
  petalSystem.draw(ctx);

  requestAnimationFrame(mainLoop);
}

// ─── Init ────────────────────────────────────────────────────────

async function init() {
  resize();
  petalSystem.init(W, H);
  await initText();

  // Seed some initial petals for ambiance
  for (let i = 0; i < 30; i++) {
    const p = petalSystem.spawn(1);
  }
  // Pre-fall some petals to create initial accumulation
  for (let i = 0; i < 15; i++) {
    const x = W * 0.2 + Math.random() * W * 0.6;
    const y = H - Math.random() * 30;
    const petal = new Petal(x, y, W, H);
    petal.land(y);
    petalSystem.landedPetals.push(petal);
    const hIdx = Math.floor(x / petalSystem.heightMapRes);
    if (hIdx >= 0 && hIdx < petalSystem.heightMap.length) {
      petalSystem.heightMap[hIdx] += petal.size * 0.35;
    }
  }

  window.addEventListener('resize', resize);
  requestAnimationFrame(mainLoop);
}

init();
