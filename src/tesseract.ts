interface Vec4 {
  x: number;
  y: number;
  z: number;
  w: number;
}

interface Vec2 {
  x: number;
  y: number;
  depth: number;
}

export interface TimelineMilestone {
  label: string;
  phase: string;
  detail: string;
  angleW: number;
}

export const TIMELINE_MILESTONES: TimelineMilestone[] = [
  {
    label: 'EPOCH 01 // FIRST PRINCIPLES',
    phase: 'FOUNDATION',
    detail: 'Stripping away high-level abstractions to master memory, sockets, and algorithms.',
    angleW: 0.2,
  },
  {
    label: 'EPOCH 02 // OBSIDIAN ENGINE',
    phase: 'CURRENT',
    detail: 'Engineered 60fps Hookean physics, Web Audio DSP, and 4D spatial telemetry.',
    angleW: 1.55,
  },
  {
    label: 'EPOCH 03 // SYSTEMS & NETWORKS',
    phase: 'NEXT',
    detail: 'Building custom TCP/HTTP socket engines, storage trees, and distributed workers.',
    angleW: 2.9,
  },
  {
    label: 'EPOCH 04 // DISTRIBUTED SCALE',
    phase: 'HORIZON',
    detail: 'Consensus protocols, local-first CRDTs, and fault-tolerant infrastructure.',
    angleW: 4.4,
  },
];

export class TesseractEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size = 260;
  private vertices: Vec4[] = [];
  private edges: [number, number][] = [];
  private angleXY = 0.4;
  private angleZW = 0.2;
  private targetAngleZW = 0.2;
  public autoRotate = true;
  public reducedMotion = false;
  private rafId: number | null = null;

  constructor(canvasId: string) {
    this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.setupHiDPI();
    this.initGeometry();
    this.loop();
  }

  private setupHiDPI(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.size * dpr;
    this.canvas.height = this.size * dpr;
    this.canvas.style.width = `${this.size}px`;
    this.canvas.style.height = `${this.size}px`;
    this.ctx.scale(dpr, dpr);
  }

  // Generate 16 vertices and 32 edges of a 4D Hypercube
  private initGeometry(): void {
    this.vertices = [];
    for (let i = 0; i < 16; i++) {
      this.vertices.push({
        x: i & 1 ? 1 : -1,
        y: i & 2 ? 1 : -1,
        z: i & 4 ? 1 : -1,
        w: i & 8 ? 1 : -1,
      });
    }

    // Two vertices share an edge iff their binary indices differ by exactly 1 bit (Hamming distance = 1)
    this.edges = [];
    for (let i = 0; i < 16; i++) {
      for (let j = i + 1; j < 16; j++) {
        const diff = i ^ j;
        if ((diff & (diff - 1)) === 0) {
          this.edges.push([i, j]);
        }
      }
    }
  }

  public scrubToAngle(rad: number): void {
    this.autoRotate = false;
    this.targetAngleZW = rad;
    if (this.reducedMotion) {
      this.angleZW = rad;
      this.renderFrame();
    }
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.renderFrame();
    } else if (this.rafId === null) {
      this.loop();
    }
  }

  // Project 4D vertex -> 3D -> 2D screen coordinates
  private project(v: Vec4): Vec2 {
    // 1. Rotate in ZW plane (4D hyperspace rotation)
    const cosW = Math.cos(this.angleZW);
    const sinW = Math.sin(this.angleZW);
    const z1 = v.z * cosW - v.w * sinW;
    const w1 = v.z * sinW + v.w * cosW;

    // 2. Rotate in XW plane
    const x1 = v.x * cosW - w1 * sinW;
    const w2 = v.x * sinW + w1 * cosW;

    // 3. Rotate in XY plane for 3D depth clarity
    const cosXY = Math.cos(this.angleXY);
    const sinXY = Math.sin(this.angleXY);
    const x2 = x1 * cosXY - v.y * sinXY;
    const y2 = x1 * sinXY + v.y * cosXY;

    // 4. 4D -> 3D Stereographic Perspective Projection
    const distance4D = 2.8;
    const scale4D = 1 / (distance4D - w2);
    const x3 = x2 * scale4D;
    const y3 = y2 * scale4D;
    const z3 = z1 * scale4D;

    // 5. 3D -> 2D Camera Projection
    const distance3D = 2.6;
    const scale3D = 1 / (distance3D - z3);
    const fov = 145;

    return {
      x: this.size / 2 + x3 * scale3D * fov,
      y: this.size / 2 + y3 * scale3D * fov,
      depth: scale4D * scale3D,
    };
  }

  private renderFrame(): void {
    this.ctx.clearRect(0, 0, this.size, this.size);

    const projected = this.vertices.map((v) => this.project(v));

    // Render 32 Hypercube Edges with depth-modulated opacity
    for (const [a, b] of this.edges) {
      const p1 = projected[a];
      const p2 = projected[b];
      const avgDepth = (p1.depth + p2.depth) * 0.5;
      const alpha = Math.min(0.85, Math.max(0.14, avgDepth * 1.4));

      this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      this.ctx.lineWidth = avgDepth > 0.32 ? 1.35 : 0.8;
      this.ctx.beginPath();
      this.ctx.moveTo(p1.x, p1.y);
      this.ctx.lineTo(p2.x, p2.y);
      this.ctx.stroke();
    }

    // Render 16 Hyper-Vertices
    for (const p of projected) {
      const r = p.depth > 0.34 ? 2.5 : 1.5;
      this.ctx.fillStyle = p.depth > 0.34 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.45)';
      this.ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r);
    }
  }

  private loop = (): void => {
    if (this.autoRotate) {
      this.targetAngleZW += 0.008;
    }
    this.angleZW += (this.targetAngleZW - this.angleZW) * 0.1;
    this.angleXY += 0.004;

    this.renderFrame();

    if (!this.reducedMotion) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };
}