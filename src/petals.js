// Cherry blossom petal particle system

const GRAVITY = 0.012;
const AIR_RESISTANCE = 0.998;
const WIND_DECAY = 0.95;

export class Petal {
  constructor(x, y, canvasWidth, canvasHeight) {
    this.x = x;
    this.y = y;
    this.canvasWidth = canvasWidth;
    this.canvasHeight = canvasHeight;
    this.vx = (Math.random() - 0.5) * 0.5;
    this.vy = Math.random() * 0.3 + 0.1;
    this.rotation = Math.random() * Math.PI * 2;
    this.rotSpeed = (Math.random() - 0.5) * 0.03;
    this.size = Math.random() * 6 + 5;
    this.wobblePhase = Math.random() * Math.PI * 2;
    this.wobbleSpeed = Math.random() * 0.02 + 0.01;
    this.wobbleAmp = Math.random() * 0.4 + 0.2;

    // Color variation: pinks and whites
    const colorType = Math.random();
    if (colorType < 0.4) {
      this.color = { r: 255, g: 183, b: 197 }; // sakura pink
    } else if (colorType < 0.7) {
      this.color = { r: 255, g: 200, b: 210 }; // light pink
    } else if (colorType < 0.9) {
      this.color = { r: 255, g: 170, b: 185 }; // deeper pink
    } else {
      this.color = { r: 255, g: 240, b: 245 }; // near white
    }
    this.alpha = Math.random() * 0.3 + 0.6;
    this.landed = false;
    this.landY = 0;
    this.age = 0;
    this.dead = false;
  }

  update(wind, dt = 1) {
    if (this.landed || this.dead) return;
    this.age++;

    // Gravity
    this.vy += GRAVITY;

    // Wobble (sinusoidal horizontal drift)
    this.wobblePhase += this.wobbleSpeed;
    this.vx += Math.sin(this.wobblePhase) * this.wobbleAmp * 0.02;

    // Wind force
    this.vx += wind.x * 0.015;
    this.vy += wind.y * 0.005;

    // Air resistance
    this.vx *= AIR_RESISTANCE;
    this.vy *= AIR_RESISTANCE;

    // Clamp velocity
    this.vx = Math.max(-4, Math.min(4, this.vx));
    this.vy = Math.max(-2, Math.min(3, this.vy));

    // Update position
    this.x += this.vx;
    this.y += this.vy;

    // Rotation
    this.rotation += this.rotSpeed + this.vx * 0.02;

    // Off-screen removal
    if (this.x < -50) this.x = this.canvasWidth + 50;
    if (this.x > this.canvasWidth + 50) this.x = -50;
    if (this.y > this.canvasHeight + 50) this.dead = true;
  }

  land(y) {
    this.landed = true;
    this.landY = y;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.rotSpeed = 0;
  }

  blow(forceX, forceY) {
    if (!this.landed) return;
    this.landed = false;
    this.vx = forceX;
    this.vy = forceY;
    this.rotSpeed = (Math.random() - 0.5) * 0.05;
  }

  draw(ctx) {
    if (this.dead) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.globalAlpha = this.alpha;

    const s = this.size;

    // Draw cherry blossom petal shape using bezier curves
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.8, -s * 0.8, s, s * 0.2, 0, s * 0.5);
    ctx.bezierCurveTo(-s, s * 0.2, -s * 0.8, -s * 0.8, 0, -s);
    ctx.closePath();

    const { r, g, b } = this.color;
    ctx.fillStyle = `rgba(${r},${g},${b},${this.alpha})`;
    ctx.fill();

    // Subtle center vein
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.6);
    ctx.quadraticCurveTo(s * 0.05, 0, 0, s * 0.3);
    ctx.strokeStyle = `rgba(${Math.max(0, r - 40)},${Math.max(0, g - 30)},${Math.max(0, b - 20)},0.3)`;
    ctx.lineWidth = 0.5;
    ctx.stroke();

    ctx.restore();
  }
}

export class PetalSystem {
  constructor() {
    this.petals = [];
    this.landedPetals = [];
    this.wind = { x: 0, y: 0 };
    this.spawnRate = 0.4; // petals per frame
    this.spawnAccum = 0;
    this.canvasWidth = 0;
    this.canvasHeight = 0;
    this.heightMap = null; // petal accumulation heightmap
    this.heightMapRes = 4; // pixels per heightmap column
  }

  init(width, height) {
    this.canvasWidth = width;
    this.canvasHeight = height;
    this.heightMap = new Float32Array(Math.ceil(width / this.heightMapRes) + 1).fill(0);
  }

  resize(width, height) {
    const oldWidth = this.canvasWidth;
    this.canvasWidth = width;
    this.canvasHeight = height;
    if (oldWidth !== width) {
      this.heightMap = new Float32Array(Math.ceil(width / this.heightMapRes) + 1).fill(0);
      // Recalculate heightmap from landed petals
      this.landedPetals.forEach(p => {
        const idx = Math.floor(p.x / this.heightMapRes);
        const bottom = this.canvasHeight - this.heightMap[idx];
        // Reset and re-land
        this.heightMap[idx] += p.size * 0.4;
      });
    }
  }

  spawn(count = 1) {
    for (let i = 0; i < count; i++) {
      const x = Math.random() * this.canvasWidth;
      const y = -Math.random() * 40 - 10;
      this.petals.push(new Petal(x, y, this.canvasWidth, this.canvasHeight));
    }
  }

  update(mouseX, mouseY, mouseVX, mouseVY, prevMouseX, prevMouseY) {
    // Spawn new petals
    this.spawnAccum += this.spawnRate;
    while (this.spawnAccum >= 1) {
      this.spawn(1);
      this.spawnAccum -= 1;
    }

    // Natural wind oscillation
    const t = performance.now() / 1000;
    this.wind.x = Math.sin(t * 0.3) * 0.3 + Math.sin(t * 0.7) * 0.15;

    // Mouse-driven wind gust
    const mouseSpeed = Math.sqrt(mouseVX * mouseVX + mouseVY * mouseVY);
    if (mouseSpeed > 2) {
      this.wind.x += mouseVX * 0.05;
    }

    // Update all petals
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i];
      p.update(this.wind);

      if (p.dead) {
        this.petals.splice(i, 1);
        continue;
      }

      // Check landing on accumulation
      if (!p.landed) {
        const hIdx = Math.floor(p.x / this.heightMapRes);
        if (hIdx >= 0 && hIdx < this.heightMap.length) {
          const pileTop = this.canvasHeight - this.heightMap[hIdx];
          if (p.y >= pileTop - 2) {
            p.land(pileTop);
            this.landedPetals.push(p);
            // Update heightmap - spread across a few columns
            const spread = Math.ceil(p.size / this.heightMapRes);
            for (let j = -spread; j <= spread; j++) {
              const idx = hIdx + j;
              if (idx >= 0 && idx < this.heightMap.length) {
                const dist = Math.abs(j) / (spread + 1);
                this.heightMap[idx] += p.size * 0.35 * (1 - dist * 0.5);
              }
            }
          }
        }
      }

      // Mouse proximity blow effect on landed petals
      if (!p.landed) {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 60) {
          const force = (60 - dist) / 60 * 0.02;
          p.vx += dx / dist * force * mouseSpeed;
          p.vy += dy / dist * force * mouseSpeed;
        }
      }
    }

    // Blow landed petals near mouse
    if (mouseSpeed > 8) {
      for (let i = this.landedPetals.length - 1; i >= 0; i--) {
        const p = this.landedPetals[i];
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 80) {
          p.blow(
            mouseVX * 0.3 + (Math.random() - 0.5) * 2,
            -Math.random() * 2 - 1
          );
          // Reduce heightmap
          const hIdx = Math.floor(p.x / this.heightMapRes);
          if (hIdx >= 0 && hIdx < this.heightMap.length) {
            this.heightMap[hIdx] = Math.max(0, this.heightMap[hIdx] - p.size * 0.3);
          }
          this.landedPetals.splice(i, 1);
          this.petals.push(p);
        }
      }
    }
  }

  draw(ctx) {
    // Draw landed petals first
    for (const p of this.landedPetals) {
      p.draw(ctx);
    }
    // Draw falling petals
    for (const p of this.petals) {
      p.draw(ctx);
    }
  }

  // Get obstacles for text layout
  getObstacles() {
    // Return heightmap as obstacle regions
    // Group contiguous raised areas into rectangular blocks
    const obstacles = [];
    let inBlock = false;
    let blockStart = 0;
    let blockMaxHeight = 0;
    const threshold = 3; // minimum height to be an obstacle

    for (let i = 0; i <= this.heightMap.length; i++) {
      const h = i < this.heightMap.length ? this.heightMap[i] : 0;
      if (h > threshold && !inBlock) {
        inBlock = true;
        blockStart = i;
        blockMaxHeight = h;
      } else if (h > threshold && inBlock) {
        blockMaxHeight = Math.max(blockMaxHeight, h);
      } else if (inBlock) {
        inBlock = false;
        const x = blockStart * this.heightMapRes;
        const w = (i - blockStart) * this.heightMapRes;
        const y = this.canvasHeight - blockMaxHeight;
        obstacles.push({ x, y, width: w, height: blockMaxHeight });
      }
    }

    return obstacles;
  }
}
