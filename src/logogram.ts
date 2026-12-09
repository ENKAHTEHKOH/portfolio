// Deterministic FNV-1a 32-bit string hash -> Pseudo-Random Number Generator
function createSeededRng(seedText: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return (h >>> 0) / 4294967296;
  };
}

interface HarmonicParams {
  amplitudes: number[];
  phases: number[];
  frequencies: number[];
  tendrilAngles: number[];
  tendrilLengths: number[];
}

export class HeptapodLogogram {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size = 240;
  private current: HarmonicParams;
  private target: HarmonicParams;
  private rotation = 0;
  public reducedMotion = false;
  private rafId: number | null = null;

  constructor(canvasId: string, initialSeed = 'BLESS // FIRST PRINCIPLES') {
    this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.setupHiDPI();

    this.current = this.generateParams(initialSeed);
    this.target = this.cloneParams(this.current);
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

  private generateParams(seedText: string): HarmonicParams {
    const rng = createSeededRng(seedText);
    const harmonics = 5;
    const amplitudes: number[] = [];
    const phases: number[] = [];
    const frequencies: number[] = [];

    for (let i = 0; i < harmonics; i++) {
      frequencies.push(i + 2);
      amplitudes.push((rng() * 11 + 3) / (i * 0.55 + 1));
      phases.push(rng() * Math.PI * 2);
    }

    const tendrilCount = 6;
    const tendrilAngles: number[] = [];
    const tendrilLengths: number[] = [];
    for (let t = 0; t < tendrilCount; t++) {
      tendrilAngles.push(rng() * Math.PI * 2);
      tendrilLengths.push(rng() * 18 + 8);
    }

    return { amplitudes, phases, frequencies, tendrilAngles, tendrilLengths };
  }

  private cloneParams(p: HarmonicParams): HarmonicParams {
    return {
      amplitudes: [...p.amplitudes],
      phases: [...p.phases],
      frequencies: [...p.frequencies],
      tendrilAngles: [...p.tendrilAngles],
      tendrilLengths: [...p.tendrilLengths],
    };
  }

  // Morph smoothly into a new project's deterministic signature
  public setSeed(seedText: string): void {
    this.target = this.generateParams(seedText);
    if (this.reducedMotion) {
      this.current = this.cloneParams(this.target);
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
      this.current = this.cloneParams(this.target);
      this.renderFrame();
    } else if (this.rafId === null) {
      this.loop();
    }
  }

  private lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  }

  private renderFrame(): void {
    const cx = this.size / 2;
    const cy = this.size / 2;
    const baseRadius = 72;
    const steps = 220;

    this.ctx.clearRect(0, 0, this.size, this.size);

    // Draw 4 concentric ink-filament rings with slight phase offsets
    for (let strand = 0; strand < 4; strand++) {
      const strandRadius = baseRadius + (strand - 1.5) * 2.4;
      const alpha = strand === 1 ? 0.9 : 0.28;

      this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      this.ctx.lineWidth = strand === 1 ? 1.8 : 0.85;
      this.ctx.beginPath();

      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        let radialOffset = 0;

        for (let k = 0; k < this.current.amplitudes.length; k++) {
          const freq = this.current.frequencies[k];
          const amp = this.current.amplitudes[k];
          const phase = this.current.phases[k] + this.rotation * (k % 2 === 0 ? 1 : -0.6) + strand * 0.25;
          radialOffset += amp * Math.sin(freq * theta + phase);
        }

        // Add localized ink-tendril spikes
        for (let t = 0; t < this.current.tendrilAngles.length; t++) {
          const tAngle = (this.current.tendrilAngles[t] + this.rotation * 0.3) % (Math.PI * 2);
          let diff = Math.abs(theta - tAngle);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < 0.22) {
            const bell = Math.cos((diff / 0.22) * (Math.PI / 2));
            radialOffset += bell * bell * this.current.tendrilLengths[t] * (strand === 1 ? 1 : 0.5);
          }
        }

        const r = strandRadius + radialOffset;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;

        if (i === 0) this.ctx.moveTo(x, y);
        else this.ctx.lineTo(x, y);
      }

      this.ctx.closePath();
      this.ctx.stroke();
    }

    // Subtle polar calibration crosshairs
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    this.ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  public exportSvg(label = 'logogram'): void {
    const cx = 120;
    const cy = 120;
    const baseRadius = 72;
    const steps = 220;
    const paths: string[] = [];

    for (let strand = 0; strand < 4; strand++) {
      const strandRadius = baseRadius + (strand - 1.5) * 2.4;
      const alpha = strand === 1 ? 0.95 : 0.3;
      const strokeWidth = strand === 1 ? 1.8 : 0.85;
      const points: string[] = [];

      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        let radialOffset = 0;

        for (let k = 0; k < this.target.amplitudes.length; k++) {
          const freq = this.target.frequencies[k];
          const amp = this.target.amplitudes[k];
          const phase = this.target.phases[k] + strand * 0.25;
          radialOffset += amp * Math.sin(freq * theta + phase);
        }

        for (let t = 0; t < this.target.tendrilAngles.length; t++) {
          let diff = Math.abs(theta - this.target.tendrilAngles[t]);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < 0.22) {
            const bell = Math.cos((diff / 0.22) * (Math.PI / 2));
            radialOffset += bell * bell * this.target.tendrilLengths[t] * (strand === 1 ? 1 : 0.5);
          }
        }

        const r = strandRadius + radialOffset;
        const x = (cx + Math.cos(theta) * r).toFixed(2);
        const y = (cy + Math.sin(theta) * r).toFixed(2);
        points.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`);
      }

      paths.push(
        `<path d="${points.join(' ')} Z" fill="none" stroke="rgba(255,255,255,${alpha})" stroke-width="${strokeWidth}" />`
      );
    }

    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480">
  <rect width="240" height="240" fill="#050505"/>
  ${paths.join('\n  ')}
  <rect x="119" y="119" width="2" height="2" fill="#FFFFFF" opacity="0.5"/>
</svg>`;

    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'heptapod-glyph'}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  }
  
  private loop = (): void => {
    const smooth = 0.08;
    for (let i = 0; i < this.current.amplitudes.length; i++) {
      this.current.amplitudes[i] = this.lerp(this.current.amplitudes[i], this.target.amplitudes[i], smooth);
      this.current.phases[i] = this.lerp(this.current.phases[i], this.target.phases[i], smooth);
    }
    for (let t = 0; t < this.current.tendrilLengths.length; t++) {
      this.current.tendrilLengths[t] = this.lerp(
        this.current.tendrilLengths[t],
        this.target.tendrilLengths[t],
        smooth
      );
      this.current.tendrilAngles[t] = this.lerp(
        this.current.tendrilAngles[t],
        this.target.tendrilAngles[t],
        smooth
      );
    }

    this.rotation += 0.004;
    this.renderFrame();

    if (!this.reducedMotion) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };
}