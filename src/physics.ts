interface NodePoint {
  originX: number;
  originY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  strength: number;
}

export type ForceMode = 'SINGULARITY' | 'ORBIT' | 'ATTRACT' | 'REPEL';

export class GravityField {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private nodes: NodePoint[] = [];
  private shockwaves: Shockwave[] = [];
  private mouse = { x: -9999, y: -9999 };
  private width = 0;
  private height = 0;
  public xrayMode = false;
  public forceMode: ForceMode = 'SINGULARITY';
  public reducedMotion = false;
  private rafId: number | null = null;

  // Relativistic Time-Dilation & Telemetry State
  private lastFrameTime = performance.now();
  public currentFps = 60;
  public dilationFactor = 1.0; // 1.0 = Earth normal time; approaches 0.05 near event horizon
  public earthElapsedMs = 0;
  public horizonElapsedMs = 0;

  constructor(canvasId: string) {
    this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
    this.bindEvents();
    this.loop(performance.now());
  }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.scale(dpr, dpr);

    this.nodes = [];
    const spacing = 78;
    for (let x = spacing / 2; x < this.width; x += spacing) {
      for (let y = spacing / 2; y < this.height; y += spacing) {
        this.nodes.push({ originX: x, originY: y, x, y, vx: 0, vy: 0 });
      }
    }

    if (this.reducedMotion) {
      this.renderStaticLattice();
    }
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    this.shockwaves = [];
    this.dilationFactor = 1.0;

    if (enabled) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.renderStaticLattice();
    } else if (this.rafId === null) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  private renderStaticLattice(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (const n of this.nodes) {
      n.x = n.originX;
      n.y = n.originY;
      n.vx = 0;
      n.vy = 0;
      this.ctx.fillRect(n.x - 0.75, n.y - 0.75, 1.5, 1.5);
    }
  }

  public triggerShockwave(x: number, y: number, strength = 22): void {
    if (this.reducedMotion) return;
    this.shockwaves.push({
      x,
      y,
      radius: 1,
      maxRadius: Math.max(this.width, this.height) * 0.65,
      strength,
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    window.addEventListener('mouseleave', () => {
      this.mouse.x = -9999;
      this.mouse.y = -9999;
    });
  }

  public getNodeCount(): number {
    return this.nodes.length;
  }

  private renderSingularity(cx: number, cy: number): void {
    if (cx < 0 || cy < 0 || cx > this.width || cy > this.height) return;

    const horizonRadius = 26;

    // 1. Gravitational Lensing Halo (outer distorted Einstein ring)
    const halo = this.ctx.createRadialGradient(cx, cy, horizonRadius * 0.9, cx, cy, horizonRadius * 3.4);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    halo.addColorStop(0.35, 'rgba(255, 255, 255, 0.08)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');

    this.ctx.fillStyle = halo;
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, horizonRadius * 3.4, 0, Math.PI * 2);
    this.ctx.fill();

    // 2. Relativistic Accretion Disk (tilted elliptical photon stream)
    this.ctx.save();
    this.ctx.translate(cx, cy);
    this.ctx.rotate(-0.24); // Gargantua-style axial tilt
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    this.ctx.lineWidth = 1.25;
    this.ctx.beginPath();
    this.ctx.ellipse(0, 0, horizonRadius * 2.7, horizonRadius * 0.52, 0, 0, Math.PI * 2);
    this.ctx.stroke();

    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    this.ctx.beginPath();
    this.ctx.ellipse(0, 0, horizonRadius * 3.5, horizonRadius * 0.72, 0, 0, Math.PI * 2);
    this.ctx.stroke();
    this.ctx.restore();

    // 3. Pitch-Black Event Horizon Core + Razor Photon Ring
    this.ctx.fillStyle = '#050505';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, horizonRadius, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    this.ctx.lineWidth = 1.2;
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, horizonRadius, 0, Math.PI * 2);
    this.ctx.stroke();
  }

  private loop = (now: number): void => {
    const dt = Math.min(100, now - this.lastFrameTime);
    if (dt > 0) this.currentFps = Math.round(1000 / dt);
    this.lastFrameTime = now;

    // Compute Schwarzschild Time-Dilation Factor based on pointer proximity to viewport center
    if (this.mouse.x > 0 && this.mouse.y > 0) {
      const centerDist = Math.hypot(this.mouse.x - this.width / 2, this.mouse.y - this.height / 2);
      const maxWellDist = Math.hypot(this.width / 2, this.height / 2);
      const normalizedR = Math.min(1, centerDist / (maxWellDist * 0.75));
      // Approximates sqrt(1 - r_s / r) clamped cleanly to [0.06, 1.0]
      this.dilationFactor = Math.max(0.06, Math.sqrt(normalizedR));
    } else {
      this.dilationFactor += (1.0 - this.dilationFactor) * 0.05;
    }

    this.earthElapsedMs += dt;
    this.horizonElapsedMs += dt * this.dilationFactor;

    this.ctx.clearRect(0, 0, this.width, this.height);

    // Update & Render Expanding Shockwaves
    for (let s = this.shockwaves.length - 1; s >= 0; s--) {
      const wave = this.shockwaves[s];
      wave.radius += 16;
      const progress = wave.radius / wave.maxRadius;

      if (progress >= 1) {
        this.shockwaves.splice(s, 1);
        continue;
      }

      const alpha = (1 - progress) * 0.45;
      this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      this.ctx.lineWidth = 1.5 * (1 - progress);
      this.ctx.beginPath();
      this.ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      this.ctx.stroke();
    }

    const interactionRadius = this.forceMode === 'SINGULARITY' ? 260 : 210;
    const springK = 0.045;
    const damping = 0.86;

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];

      // 1A. Shockwave Impulse
      for (let s = 0; s < this.shockwaves.length; s++) {
        const wave = this.shockwaves[s];
        const sdx = n.x - wave.x;
        const sdy = n.y - wave.y;
        const sdist = Math.hypot(sdx, sdy);
        const band = 36;

        if (Math.abs(sdist - wave.radius) < band && sdist > 0.1) {
          const decay = 1 - wave.radius / wave.maxRadius;
          const impulse = ((band - Math.abs(sdist - wave.radius)) / band) * wave.strength * decay * 0.25;
          n.vx += (sdx / sdist) * impulse;
          n.vy += (sdy / sdist) * impulse;
        }
      }

      // 1B. Cursor Force Field
      const dx = this.mouse.x - n.x;
      const dy = this.mouse.y - n.y;
      const dist = Math.hypot(dx, dy);

      if (dist < interactionRadius && dist > 1) {
        const falloff = 1 - dist / interactionRadius;
        const nx = dx / dist;
        const ny = dy / dist;

        if (this.forceMode === 'SINGULARITY') {
          // Strong relativistic swirl outside event horizon (r = 26px), outward photon deflection inside
          if (dist < 28) {
            n.vx -= nx * 3.5;
            n.vy -= ny * 3.5;
          } else {
            n.vx += (-ny * 3.1 + nx * 1.15) * falloff;
            n.vy += (nx * 3.1 + ny * 1.15) * falloff;
          }
        } else if (this.forceMode === 'ATTRACT') {
          n.vx += nx * falloff * 1.8;
          n.vy += ny * falloff * 1.8;
        } else if (this.forceMode === 'REPEL') {
          n.vx -= nx * falloff * 2.6;
          n.vy -= ny * falloff * 2.6;
        } else if (this.forceMode === 'ORBIT') {
          n.vx += (-ny * 2.2 + nx * 0.55) * falloff;
          n.vy += (nx * 2.2 + ny * 0.55) * falloff;
        }
      }

      // 2. Hooke's Law Spring Return
      n.vx += (n.originX - n.x) * springK;
      n.vy += (n.originY - n.y) * springK;

      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx;
      n.y += n.vy;

      const speed = Math.hypot(n.vx, n.vy);
      const isExcited = dist < interactionRadius || speed > 0.6;

      // Render Node
      this.ctx.fillStyle = isExcited
        ? `rgba(255, 255, 255, ${Math.min(0.95, 0.35 + speed * 0.15)})`
        : 'rgba(255, 255, 255, 0.14)';
      const size = isExcited ? 2.5 : 1.5;
      this.ctx.fillRect(n.x - size / 2, n.y - size / 2, size, size);

      // Render Pointer Filaments (suppressed inside Singularity event horizon)
      if (dist < interactionRadius && !(this.forceMode === 'SINGULARITY' && dist < 28)) {
        const alpha = (1 - dist / interactionRadius) * 0.32;
        this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        this.ctx.lineWidth = 0.75;
        this.ctx.beginPath();
        this.ctx.moveTo(n.x, n.y);
        this.ctx.lineTo(this.mouse.x, this.mouse.y);
        this.ctx.stroke();
      }

      // X-Ray Velocity Vector Overlay
      if (this.xrayMode && speed > 0.2) {
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        this.ctx.beginPath();
        this.ctx.moveTo(n.x, n.y);
        this.ctx.lineTo(n.x + n.vx * 6, n.y + n.vy * 6);
        this.ctx.stroke();
      }
    }

    // Render Gargantua Event Horizon & Accretion Disk when in SINGULARITY mode
    if (this.forceMode === 'SINGULARITY') {
      this.renderSingularity(this.mouse.x, this.mouse.y);
    }

    if (!this.reducedMotion) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };
}