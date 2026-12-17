import {
  BOKEH_DUST_FRAGMENT,
  BOKEH_DUST_VERTEX,
  FLOOR_RING_FRAGMENT,
  FLOOR_RING_VERTEX,
  SPARK_PARTICLE_FRAGMENT,
  SPARK_PARTICLE_VERTEX,
  STAGE_BACKDROP_FRAGMENT,
  STAGE_BACKDROP_VERTEX,
  VOLUMETRIC_BEAM_FRAGMENT,
  VOLUMETRIC_BEAM_VERTEX,
} from './arenaShaders';

export type ArenaStageMode = 'court' | 'vault';

export interface Arena3DState {
  mode: ArenaStageMode;
  intense: boolean;
  synergyActive: boolean;
  bossActive: boolean;
  accentHex: string;
  progressRatio: number;
}

interface LinearRgb {
  r: number;
  g: number;
  b: number;
}

interface EnergyParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

interface BeamRig {
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  indexCount: number;
  posX: number;
  posY: number;
  posZ: number;
  rotZ: number;
  baseRotZ: number;
  baseOpacity: number;
  color: LinearRgb;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  seed: number;
  side: -1 | 1;
  depthZ: number;
  isSecondary: boolean;
  radiusBottom: number;
  height: number;
}

interface DeviceGpuProfile {
  isMobile: boolean;
  maxDpr: number;
  dustCount: number;
  maxFxParticles: number;
  beamSegments: number;
}

interface LoadedStageTexture {
  texture: WebGLTexture;
  width: number;
  height: number;
}

const RESTING_CAMERA_Z = 7.6;
const CAMERA_FOV_RAD = (42 * Math.PI) / 180;
const TAN_HALF_FOV = Math.tan(CAMERA_FOV_RAD * 0.5);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexToLinearRgb(hex: string, out: LinearRgb): LinearRgb {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 6) {
    const n = parseInt(clean, 16);
    if (!Number.isNaN(n)) {
      out.r = srgbChannelToLinear(((n >> 16) & 255) / 255);
      out.g = srgbChannelToLinear(((n >> 8) & 255) / 255);
      out.b = srgbChannelToLinear((n & 255) / 255);
      return out;
    }
  }
  out.r = srgbChannelToLinear(245 / 255);
  out.g = srgbChannelToLinear(201 / 255);
  out.b = srgbChannelToLinear(105 / 255);
  return out;
}

function makeLinearRgb(hex: string): LinearRgb {
  return hexToLinearRgb(hex, { r: 0, g: 0, b: 0 });
}

const EMBER_PALETTE: LinearRgb[] = [
  makeLinearRgb('#fff4c8'),
  makeLinearRgb('#fbbf24'),
  makeLinearRgb('#38bdf8'),
  makeLinearRgb('#34d399'),
];

// Zero-allocation column-major 4x4 & 3x3 matrix math matching OpenGL/WebGL conventions
function mat4Perspective(out: Float32Array, fovyRad: number, aspect: number, near: number, far: number): void {
  const f = 1.0 / Math.tan(fovyRad * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(aspect, 0.01);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
}

function mat4LookAt(
  out: Float32Array,
  ex: number,
  ey: number,
  ez: number,
  tx: number,
  ty: number,
  tz: number
): void {
  let zx = ex - tx;
  let zy = ey - ty;
  let zz = ez - tz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;

  // up = (0, 1, 0): x = cross(up, z) = (zz, 0, -zx)
  let xx = zz;
  let xy = 0;
  let xz = -zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len;
  xy /= len;
  xz /= len;

  // y = cross(z, x)
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
}

function mat4Multiply(out: Float32Array, a: Float32Array, b: Float32Array): void {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let col = 0; col < 4; col += 1) {
    const o = col * 4;
    const b0 = b[o], b1 = b[o + 1], b2 = b[o + 2], b3 = b[o + 3];
    out[o] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[o + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[o + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[o + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
}

function mat4ComposeTRS(
  out: Float32Array,
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number
): void {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cz = Math.cos(rz), szr = Math.sin(rz);
  // R = Rz * Rx, then scale columns by (sx, sy, sz)
  out[0] = cz * sx;
  out[1] = szr * sx;
  out[2] = 0;
  out[3] = 0;

  out[4] = -szr * cx * sy;
  out[5] = cz * cx * sy;
  out[6] = sxr * sy;
  out[7] = 0;

  out[8] = szr * sxr * sz;
  out[9] = -cz * sxr * sz;
  out[10] = cx * sz;
  out[11] = 0;

  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
}

function mat3NormalFromUpperMat4(out: Float32Array, m: Float32Array): void {
  // For uniform-scale orthonormal modelView (beams have scale=1), upper 3x3 is exact normal matrix
  out[0] = m[0]; out[1] = m[1]; out[2] = m[2];
  out[3] = m[4]; out[4] = m[5]; out[5] = m[6];
  out[6] = m[8]; out[7] = m[9]; out[8] = m[10];
}

function detectDeviceGpuProfile(): DeviceGpuProfile {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      maxDpr: 1.5,
      dustCount: 220,
      maxFxParticles: 440,
      beamSegments: 20,
    };
  }
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isMobile =
    coarsePointer ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.innerWidth < 1024) ||
    window.innerWidth < 768;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 6 : 6;
  const memGB =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 6
      : 6;
  // WebKit on iPhone 14 Pro / iPad clamps hardwareConcurrency to 4 for anti-fingerprinting; keep <= 2 so Apple Silicon devices get full fidelity
  const isLowEnd = cores <= 2 || memGB <= 3;

  if (isMobile) {
    return {
      isMobile: true,
      maxDpr: isLowEnd ? 1.0 : 1.25,
      dustCount: isLowEnd ? 85 : 135,
      maxFxParticles: isLowEnd ? 180 : 260,
      beamSegments: 16,
    };
  }

  return {
    isMobile: false,
    maxDpr: isLowEnd ? 1.25 : 1.5,
    dustCount: isLowEnd ? 140 : 220,
    maxFxParticles: isLowEnd ? 280 : 440,
    beamSegments: 20,
  };
}

function compileProgram(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string
): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  gl.shaderSource(vs, vertSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.shaderSource(fs, fragSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function buildOpenCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number
): { vertices: Float32Array; indices: Uint16Array } {
  // Interleaved: position(3), normal(3), uv(2) = 8 floats/vertex
  // Top apex sits at y = 0 (v = 1), bottom sits at y = -height (v = 0)
  const stride = 8;
  const cols = radialSegments + 1;
  const vertices = new Float32Array(cols * 2 * stride);
  const slope = (radiusBottom - radiusTop) / height;

  for (let row = 0; row < 2; row += 1) {
    const v = 1 - row; // row 0 -> top (v=1, y=0); row 1 -> bottom (v=0, y=-height)
    const y = row === 0 ? 0 : -height;
    const radius = row === 0 ? radiusTop : radiusBottom;
    for (let x = 0; x <= radialSegments; x += 1) {
      const u = x / radialSegments;
      const theta = u * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const nLen = Math.hypot(sinT, slope, cosT) || 1;
      const idx = (row * cols + x) * stride;
      vertices[idx] = radius * sinT;
      vertices[idx + 1] = y;
      vertices[idx + 2] = radius * cosT;
      vertices[idx + 3] = sinT / nLen;
      vertices[idx + 4] = slope / nLen;
      vertices[idx + 5] = cosT / nLen;
      vertices[idx + 6] = u;
      vertices[idx + 7] = v;
    }
  }

  const indices = new Uint16Array(radialSegments * 6);
  let ptr = 0;
  for (let x = 0; x < radialSegments; x += 1) {
    const a = x;
    const b = cols + x;
    const c = cols + x + 1;
    const d = x + 1;
    // CCW outward-facing triangles
    indices[ptr++] = a;
    indices[ptr++] = b;
    indices[ptr++] = d;
    indices[ptr++] = b;
    indices[ptr++] = c;
    indices[ptr++] = d;
  }

  return { vertices, indices };
}

export class Arena3DEngine {
  private canvas: HTMLCanvasElement;
  private profile: DeviceGpuProfile;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private isWebGL2 = false;

  // Pre-compiled WebGL programs (compiled upfront — zero first-draw shader compile hitches!)
  private backdropProg: WebGLProgram | null = null;
  private beamProg: WebGLProgram | null = null;
  private ringProg: WebGLProgram | null = null;
  private dustProg: WebGLProgram | null = null;
  private sparkProg: WebGLProgram | null = null;

  // Cached uniform & attribute locations
  private backdropLoc: Record<string, WebGLUniformLocation | null> = {};
  private backdropAttr = { pos: -1, uv: -1 };
  private beamLoc: Record<string, WebGLUniformLocation | null> = {};
  private beamAttr = { pos: -1, norm: -1, uv: -1 };
  private ringLoc: Record<string, WebGLUniformLocation | null> = {};
  private ringAttr = { pos: -1, uv: -1 };
  private dustLoc: Record<string, WebGLUniformLocation | null> = {};
  private dustAttr = { pos: -1, size: -1, phase: -1, speed: -1, color: -1 };
  private sparkLoc: Record<string, WebGLUniformLocation | null> = {};
  private sparkAttr = { pos: -1, size: -1, alpha: -1, color: -1 };

  // GPU buffers & textures
  private quadVbo: WebGLBuffer | null = null;
  private dustVbo: WebGLBuffer | null = null;
  private sparkVbo: WebGLBuffer | null = null;
  private placeholderTex: WebGLTexture | null = null;
  private textures: Partial<Record<ArenaStageMode, LoadedStageTexture>> = {};
  private cachedImages: Partial<Record<ArenaStageMode, HTMLImageElement>> = {};
  private loadingModes = new Set<ArenaStageMode>();

  private beams: BeamRig[] = [];
  private dustData: Float32Array;
  private fxParticles: EnergyParticle[] = [];
  private sparkData: Float32Array;
  private activeFxCount = 0;

  // Pre-allocated zero-GC scratch matrices
  private projMat = new Float32Array(16);
  private viewMat = new Float32Array(16);
  private modelMat = new Float32Array(16);
  private mvMat = new Float32Array(16);
  private mvpMat = new Float32Array(16);
  private normMat = new Float32Array(9);

  private width = 1;
  private height = 1;
  private dpr = 1;
  private dprScale = 1.0;
  private emaFrameMs = 16.6;
  private slowFrameStreak = 0;
  private ambientFrameIntervalMs = 0;
  private lastRenderMs = 0;
  private primaryBeamSpread = 4.5;
  private backdropPlaneW = 12;
  private backdropPlaneH = 7;

  private reducedMotion = false;
  private paused = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private contextLost = false;
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;

  // Target & damped reactive state
  private mode: ArenaStageMode = 'court';
  private targetIntense = 0;
  private currentIntense = 0;
  private targetSynergy = 0;
  private currentSynergy = 0;
  private targetBoss = 0;
  private currentBoss = 0;
  private targetProgress = 0;
  private currentProgress = 0;
  private targetAccent: LinearRgb = makeLinearRgb('#f5c969');
  private currentAccent: LinearRgb = makeLinearRgb('#f5c969');
  private scratchColor: LinearRgb = { r: 1, g: 0.75, b: 0.14 };

  // Pointer parallax & camera recoil spring
  private targetPtrX = 0.5;
  private targetPtrY = 0.48;
  private currentPtrX = 0.5;
  private currentPtrY = 0.48;
  private cameraRecoil = 0;
  private cameraRecoilVel = 0;

  // Dynamic shader pulses
  private pulseRadius = 0;
  private pulseStrength = 0;
  private haloFlare = 0;
  private floorRingRadius = 0.08;
  private floorRingOpacity = 0;
  private floorRingColor: LinearRgb = makeLinearRgb('#fbbf24');

  public readonly gpuTier: 'webgpu-ready-webgl2' | 'webgl2' | 'webgl1' | 'fallback';

  private onResizeBound: () => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onVisibilityBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onReducedMotionBound: (e: MediaQueryListEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialState: Arena3DState,
    options?: { paused?: boolean; initialImage?: HTMLImageElement | null }
  ) {
    this.canvas = canvas;
    this.mode = initialState.mode;
    this.paused = Boolean(options?.paused);
    this.profile = detectDeviceGpuProfile();
    this.reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotion = Boolean(this.reducedMotionQuery?.matches);

    // Pre-generate static bokeh dust data (9 floats/particle: pos3, size1, phase1, speed1, color3)
    const dustCount = this.profile.dustCount;
    this.dustData = new Float32Array(dustCount * 9);
    for (let i = 0; i < dustCount; i += 1) {
      const o = i * 9;
      this.dustData[o] = (Math.random() - 0.5) * 11.5;
      this.dustData[o + 1] = (Math.random() - 0.5) * 8.2;
      this.dustData[o + 2] = -2.2 + Math.random() * 3.4;
      this.dustData[o + 3] = 3.5 + Math.random() * 9.0;
      this.dustData[o + 4] = Math.random() * Math.PI * 2;
      this.dustData[o + 5] = 0.45 + Math.random() * 0.95;
      const c = EMBER_PALETTE[Math.random() < 0.18 ? 2 : Math.floor(Math.random() * 2)];
      this.dustData[o + 6] = c.r;
      this.dustData[o + 7] = c.g;
      this.dustData[o + 8] = c.b;
    }

    // Pre-allocate spark particle pool (8 floats/particle: pos3, size1, alpha1, color3)
    const maxFx = this.profile.maxFxParticles;
    this.sparkData = new Float32Array(maxFx * 8);
    for (let i = 0; i < maxFx; i += 1) {
      this.fxParticles.push({
        active: false,
        age: 0,
        life: 1,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 8,
        r: 1,
        g: 0.75,
        b: 0.14,
      });
    }

    this.onResizeBound = () => this.resize();
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.reducedMotion || this.paused || this.width <= 0 || this.height <= 0) {
        return;
      }
      this.targetPtrX = clamp(e.clientX / this.width, 0, 1);
      this.targetPtrY = clamp(e.clientY / this.height, 0, 1);
    };
    this.onVisibilityBound = () => {
      if (document.hidden) {
        this.stopLoop();
      } else if (!this.reducedMotion && !this.paused && !this.disposed && !this.contextLost) {
        this.lastTs = performance.now();
        this.startLoop();
      }
    };
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.canvas.style.visibility = 'hidden';
      this.stopLoop();
    };
    this.onContextRestoredBound = () => {
      if (this.disposed) return;
      if (this.initGlResources()) {
        this.contextLost = false;
        this.canvas.style.visibility = 'visible';
        // Re-upload any verified matching cached stage images immediately after WebGL context restore
        (Object.keys(this.cachedImages) as ArenaStageMode[]).forEach((m) => {
          const img = this.cachedImages[m];
          if (img && img.complete && img.naturalWidth > 0 && this.imageMatchesMode(m, img)) {
            this.uploadImageTexture(m, img);
          }
        });
        if (!this.textures[this.mode]) {
          this.loadStageTexture(this.mode);
        }
        this.resize();
        this.renderFrame(this.reducedMotion ? 0 : 0.016);
        if (!this.reducedMotion && !this.paused && !document.hidden) {
          this.lastTs = performance.now();
          this.startLoop();
        }
      } else {
        this.contextLost = true;
        this.stopLoop();
        this.canvas.style.visibility = 'hidden';
      }
    };
    this.onReducedMotionBound = (e: MediaQueryListEvent) => {
      this.reducedMotion = e.matches;
      if (this.reducedMotion) {
        this.stopLoop();
        this.cameraRecoil = 0;
        this.cameraRecoilVel = 0;
        this.targetPtrX = 0.5;
        this.targetPtrY = 0.48;
        this.currentPtrX = 0.5;
        this.currentPtrY = 0.48;
        this.pulseStrength = 0;
        this.pulseRadius = 0;
        this.haloFlare = 0;
        this.floorRingOpacity = 0;
        this.activeFxCount = 0;
        for (let i = 0; i < this.fxParticles.length; i += 1) {
          this.fxParticles[i].active = false;
          this.sparkData[i * 8 + 4] = 0;
        }
        this.renderFrame(0);
      } else if (!this.disposed && !this.contextLost && !this.paused && !document.hidden) {
        this.lastTs = performance.now();
        this.startLoop();
      }
    };

    const ctxAttrs: WebGLContextAttributes = {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    };

    const gl2 = this.canvas.getContext('webgl2', ctxAttrs);
    const gl = gl2 ?? this.canvas.getContext('webgl', ctxAttrs);
    if (!gl) {
      this.gl = null;
      this.gpuTier = 'fallback';
      this.canvas.style.visibility = 'hidden';
      return;
    }

    this.gl = gl;
    this.isWebGL2 = Boolean(gl2);
    const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
    this.gpuTier = this.isWebGL2
      ? hasWebGPU
        ? 'webgpu-ready-webgl2'
        : 'webgl2'
      : 'webgl1';

    if (!this.initGlResources()) {
      this.gl = null;
      this.canvas.style.visibility = 'hidden';
      return;
    }

    this.updateState(initialState);
    const initialImg = options?.initialImage ?? null;
    if (initialImg && this.imageMatchesMode(initialState.mode, initialImg)) {
      if (initialImg.complete) {
        if (initialImg.naturalWidth > 0) {
          this.attachBackdropImage(initialState.mode, initialImg);
        } else {
          // Hero <img> already errored before async hydration — fall back to Texture loader immediately
          this.loadStageTexture(initialState.mode);
        }
      }
      // If still loading (!initialImg.complete), wait for Arena3DStage's <img onLoad/onError>
    } else {
      this.loadStageTexture(initialState.mode);
    }
    this.resize();

    window.addEventListener('resize', this.onResizeBound, { passive: true });
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    window.addEventListener('pointerdown', this.onPointerMoveBound, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.reducedMotionQuery?.addEventListener('change', this.onReducedMotionBound);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }

    this.renderFrame(this.reducedMotion ? 0 : 0.016);
    if (!this.reducedMotion && !this.paused && !document.hidden) {
      this.lastTs = performance.now();
      this.startLoop();
    }
  }

  private resetGlHandles(): void {
    this.textures = {};
    this.beams = [];
    this.quadVbo = null;
    this.dustVbo = null;
    this.sparkVbo = null;
    this.placeholderTex = null;
    this.backdropProg = null;
    this.beamProg = null;
    this.ringProg = null;
    this.dustProg = null;
    this.sparkProg = null;
    this.backdropLoc = {};
    this.beamLoc = {};
    this.ringLoc = {};
    this.dustLoc = {};
    this.sparkLoc = {};
  }

  private cleanupPartialGlResources(): void {
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      if (this.quadVbo) gl.deleteBuffer(this.quadVbo);
      if (this.dustVbo) gl.deleteBuffer(this.dustVbo);
      if (this.sparkVbo) gl.deleteBuffer(this.sparkVbo);
      for (const b of this.beams) {
        gl.deleteBuffer(b.vbo);
        gl.deleteBuffer(b.ibo);
      }
      if (this.placeholderTex) gl.deleteTexture(this.placeholderTex);
      Object.values(this.textures).forEach((t) => {
        if (t) gl.deleteTexture(t.texture);
      });
      if (this.backdropProg) gl.deleteProgram(this.backdropProg);
      if (this.beamProg) gl.deleteProgram(this.beamProg);
      if (this.ringProg) gl.deleteProgram(this.ringProg);
      if (this.dustProg) gl.deleteProgram(this.dustProg);
      if (this.sparkProg) gl.deleteProgram(this.sparkProg);
    }
    this.resetGlHandles();
  }

  private initGlResources(): boolean {
    const gl = this.gl;
    if (!gl || gl.isContextLost()) return false;

    this.resetGlHandles();

    this.backdropProg = compileProgram(gl, STAGE_BACKDROP_VERTEX, STAGE_BACKDROP_FRAGMENT);
    this.beamProg = compileProgram(gl, VOLUMETRIC_BEAM_VERTEX, VOLUMETRIC_BEAM_FRAGMENT);
    this.ringProg = compileProgram(gl, FLOOR_RING_VERTEX, FLOOR_RING_FRAGMENT);
    this.dustProg = compileProgram(gl, BOKEH_DUST_VERTEX, BOKEH_DUST_FRAGMENT);
    this.sparkProg = compileProgram(gl, SPARK_PARTICLE_VERTEX, SPARK_PARTICLE_FRAGMENT);

    if (
      !this.backdropProg ||
      !this.beamProg ||
      !this.ringProg ||
      !this.dustProg ||
      !this.sparkProg
    ) {
      this.cleanupPartialGlResources();
      return false;
    }

    // Cache all attribute & uniform locations upfront (zero string lookups in render loop)
    this.backdropAttr = {
      pos: gl.getAttribLocation(this.backdropProg, 'aPosition'),
      uv: gl.getAttribLocation(this.backdropProg, 'aUv'),
    };
    for (const name of [
      'uMvpMatrix',
      'uTexture',
      'uTextureReady',
      'uTexIsLinear',
      'uResolution',
      'uTextureSize',
      'uPointer',
      'uTime',
      'uIntense',
      'uSynergy',
      'uBoss',
      'uIsVault',
      'uPulseRadius',
      'uPulseStrength',
      'uHaloFlare',
      'uProgress',
      'uAccentColor',
    ]) {
      this.backdropLoc[name] = gl.getUniformLocation(this.backdropProg, name);
    }

    this.beamAttr = {
      pos: gl.getAttribLocation(this.beamProg, 'aPosition'),
      norm: gl.getAttribLocation(this.beamProg, 'aNormal'),
      uv: gl.getAttribLocation(this.beamProg, 'aUv'),
    };
    for (const name of [
      'uModelViewMatrix',
      'uProjectionMatrix',
      'uNormalMatrix',
      'uColor',
      'uOpacity',
      'uTime',
      'uSeed',
    ]) {
      this.beamLoc[name] = gl.getUniformLocation(this.beamProg, name);
    }

    this.ringAttr = {
      pos: gl.getAttribLocation(this.ringProg, 'aPosition'),
      uv: gl.getAttribLocation(this.ringProg, 'aUv'),
    };
    for (const name of ['uMvpMatrix', 'uColor', 'uRadius', 'uOpacity']) {
      this.ringLoc[name] = gl.getUniformLocation(this.ringProg, name);
    }

    this.dustAttr = {
      pos: gl.getAttribLocation(this.dustProg, 'aPosition'),
      size: gl.getAttribLocation(this.dustProg, 'aSize'),
      phase: gl.getAttribLocation(this.dustProg, 'aPhase'),
      speed: gl.getAttribLocation(this.dustProg, 'aSpeed'),
      color: gl.getAttribLocation(this.dustProg, 'aColor'),
    };
    for (const name of [
      'uModelViewMatrix',
      'uProjectionMatrix',
      'uTime',
      'uDpr',
      'uIntense',
      'uBeamSpread',
    ]) {
      this.dustLoc[name] = gl.getUniformLocation(this.dustProg, name);
    }

    this.sparkAttr = {
      pos: gl.getAttribLocation(this.sparkProg, 'aPosition'),
      size: gl.getAttribLocation(this.sparkProg, 'aSize'),
      alpha: gl.getAttribLocation(this.sparkProg, 'aAlpha'),
      color: gl.getAttribLocation(this.sparkProg, 'aColor'),
    };
    for (const name of ['uModelViewMatrix', 'uProjectionMatrix', 'uDpr']) {
      this.sparkLoc[name] = gl.getUniformLocation(this.sparkProg, name);
    }

    // Shared unit quad VBO (2 CCW triangles: x, y, z, u, v)
    const quadVerts = new Float32Array([
      -0.5, -0.5, 0, 0, 0,
       0.5, -0.5, 0, 1, 0,
      -0.5,  0.5, 0, 0, 1,
      -0.5,  0.5, 0, 0, 1,
       0.5, -0.5, 0, 1, 0,
       0.5,  0.5, 0, 1, 1,
    ]);
    this.quadVbo = gl.createBuffer();
    if (!this.quadVbo) {
      this.cleanupPartialGlResources();
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

    // 1x1 dark placeholder texture until hero WebP attaches
    this.placeholderTex = gl.createTexture();
    if (!this.placeholderTex) {
      this.cleanupPartialGlResources();
      return false;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.placeholderTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([10, 8, 6, 255])
    );

    // Volumetric spotlight cylinder buffers
    const allBeamConfigs: Array<{
      y: number;
      z: number;
      radiusBottom: number;
      height: number;
      color: string;
      opacity: number;
      swayAmp: number;
      swayFreq: number;
      phase: number;
      side: -1 | 1;
      isSecondary: boolean;
    }> = [
      {
        y: 4.55,
        z: -0.9,
        radiusBottom: 2.55,
        height: 11.4,
        color: '#ffdf94',
        opacity: 0.145,
        swayAmp: 0.038,
        swayFreq: 0.28,
        phase: 0.3,
        side: -1,
        isSecondary: false,
      },
      {
        y: 4.75,
        z: -1.35,
        radiusBottom: 1.95,
        height: 10.8,
        color: '#ffd076',
        opacity: 0.085,
        swayAmp: 0.028,
        swayFreq: 0.22,
        phase: 1.7,
        side: -1,
        isSecondary: true,
      },
      {
        y: 4.55,
        z: -0.9,
        radiusBottom: 2.55,
        height: 11.4,
        color: '#ffdf94',
        opacity: 0.145,
        swayAmp: 0.038,
        swayFreq: 0.26,
        phase: 2.6,
        side: 1,
        isSecondary: false,
      },
      {
        y: 4.75,
        z: -1.35,
        radiusBottom: 1.95,
        height: 10.8,
        color: '#7cd8ff',
        opacity: 0.075,
        swayAmp: 0.028,
        swayFreq: 0.24,
        phase: 4.1,
        side: 1,
        isSecondary: true,
      },
    ];

    // Always build all 4 volumetric rafter spotlights (gold + cyan secondary shafts, 64 triangles extra) for 100% iPhone/iPad/Desktop parity
    for (const cfg of allBeamConfigs) {
      const { vertices, indices } = buildOpenCylinder(
        0.18,
        cfg.radiusBottom,
        cfg.height,
        this.profile.beamSegments
      );
      const vbo = gl.createBuffer();
      const ibo = gl.createBuffer();
      if (!vbo || !ibo) {
        if (vbo) gl.deleteBuffer(vbo);
        if (ibo) gl.deleteBuffer(ibo);
        this.cleanupPartialGlResources();
        return false;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      this.beams.push({
        vbo,
        ibo,
        indexCount: indices.length,
        posX: cfg.side * 4.5,
        posY: cfg.y,
        posZ: cfg.z,
        rotZ: cfg.side * -0.52,
        baseRotZ: cfg.side * -0.52,
        baseOpacity: cfg.opacity,
        color: makeLinearRgb(cfg.color),
        swayAmp: cfg.swayAmp,
        swayFreq: cfg.swayFreq,
        phase: cfg.phase,
        seed: cfg.phase * 3.1,
        side: cfg.side,
        depthZ: cfg.z,
        isSecondary: cfg.isSecondary,
        radiusBottom: cfg.radiusBottom,
        height: cfg.height,
      });
    }

    // Static bokeh dust VBO
    this.dustVbo = gl.createBuffer();
    if (!this.dustVbo) {
      this.cleanupPartialGlResources();
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dustVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.dustData, gl.STATIC_DRAW);

    // Dynamic spark VBO
    this.sparkVbo = gl.createBuffer();
    if (!this.sparkVbo) {
      this.cleanupPartialGlResources();
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.sparkData, gl.DYNAMIC_DRAW);

    if (gl.isContextLost()) {
      this.cleanupPartialGlResources();
      return false;
    }

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);

    // Pre-warm GPU pipeline states (PSOs) for floorRing & sparkProg in a 1x1 viewport so the first
    // live scoring play / slam on Metal / ANGLE has 0ms shader pipeline compilation hitch!
    this.prewarmFxPipelines();

    return !gl.isContextLost();
  }

  private prewarmFxPipelines(): void {
    const gl = this.gl;
    if (!gl || !this.quadVbo || !this.ringProg || !this.sparkProg || !this.sparkVbo) return;
    gl.viewport(0, 0, 1, 1);
    // Match exact blendFuncSeparate used in renderFrame() so Apple Metal MTLRenderPipelineState key hits 100%
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
    mat4Perspective(this.projMat, CAMERA_FOV_RAD, 16 / 9, 0.1, 40);
    mat4LookAt(this.viewMat, 0, 0, RESTING_CAMERA_Z, 0, 0, 0);

    // Warm ringProg PSO
    gl.useProgram(this.ringProg);
    mat4ComposeTRS(this.modelMat, 0, -0.35, -0.7, -Math.PI * 0.37, 0, 5.6, 5.6, 1);
    mat4Multiply(this.mvMat, this.viewMat, this.modelMat);
    mat4Multiply(this.mvpMat, this.projMat, this.mvMat);
    gl.uniformMatrix4fv(this.ringLoc.uMvpMatrix, false, this.mvpMat);
    gl.uniform3f(this.ringLoc.uColor, 1, 0.75, 0.14);
    gl.uniform1f(this.ringLoc.uRadius, 0.1);
    gl.uniform1f(this.ringLoc.uOpacity, 0.0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(this.ringAttr.pos);
    gl.vertexAttribPointer(this.ringAttr.pos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(this.ringAttr.uv);
    gl.vertexAttribPointer(this.ringAttr.uv, 2, gl.FLOAT, false, 20, 12);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(this.ringAttr.pos);
    gl.disableVertexAttribArray(this.ringAttr.uv);

    // Warm sparkProg PSO (1 invisible vertex)
    gl.useProgram(this.sparkProg);
    gl.uniformMatrix4fv(this.sparkLoc.uModelViewMatrix, false, this.viewMat);
    gl.uniformMatrix4fv(this.sparkLoc.uProjectionMatrix, false, this.projMat);
    gl.uniform1f(this.sparkLoc.uDpr, 1.0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVbo);
    gl.enableVertexAttribArray(this.sparkAttr.pos);
    gl.vertexAttribPointer(this.sparkAttr.pos, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(this.sparkAttr.size);
    gl.vertexAttribPointer(this.sparkAttr.size, 1, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(this.sparkAttr.alpha);
    gl.vertexAttribPointer(this.sparkAttr.alpha, 1, gl.FLOAT, false, 32, 16);
    gl.enableVertexAttribArray(this.sparkAttr.color);
    gl.vertexAttribPointer(this.sparkAttr.color, 3, gl.FLOAT, false, 32, 20);
    gl.drawArrays(gl.POINTS, 0, 1);
    gl.disableVertexAttribArray(this.sparkAttr.pos);
    gl.disableVertexAttribArray(this.sparkAttr.size);
    gl.disableVertexAttribArray(this.sparkAttr.alpha);
    gl.disableVertexAttribArray(this.sparkAttr.color);

    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  public isActive(): boolean {
    return this.gl !== null && !this.disposed && !this.contextLost;
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.stopLoop();
    } else if (!this.reducedMotion && !this.disposed && !this.contextLost && !document.hidden) {
      this.lastTs = performance.now();
      this.lastRenderMs = 0;
      this.startLoop();
    }
  }

  private uploadImageTexture(mode: ArenaStageMode, img: HTMLImageElement): boolean {
    const gl = this.gl;
    if (!gl || this.disposed || this.contextLost) return false;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0) return false;

    const tex = gl.createTexture();
    if (!tex) return false;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const internalFormat = this.isWebGL2
      ? (gl as WebGL2RenderingContext).SRGB8_ALPHA8
      : gl.RGBA;
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    const prev = this.textures[mode];
    if (prev) gl.deleteTexture(prev.texture);
    this.textures[mode] = { texture: tex, width: w, height: h };
    this.cachedImages[mode] = img;
    this.loadingModes.delete(mode);

    if (this.mode === mode && (this.reducedMotion || this.paused)) {
      this.renderFrame(0);
    }
    return true;
  }

  private getExpectedAssetFilename(mode: ArenaStageMode): string {
    return mode === 'vault' ? 'title-vault-bg.webp' : 'arena-court-bg.webp';
  }

  private imageMatchesMode(mode: ArenaStageMode, img: HTMLImageElement): boolean {
    const src = img.currentSrc || img.src || '';
    return src.includes(this.getExpectedAssetFilename(mode));
  }

  /** Reuses an already-loaded HTMLImageElement as a WebGL2 sRGB texture (avoids duplicate fetch/decode) */
  public attachBackdropImage(mode: ArenaStageMode, img: HTMLImageElement | null): boolean {
    if (
      this.disposed ||
      !img ||
      !img.complete ||
      img.naturalWidth <= 0 ||
      img.naturalHeight <= 0 ||
      !this.imageMatchesMode(mode, img)
    ) {
      return false;
    }
    if (this.textures[mode]) {
      if (this.mode === mode && (this.reducedMotion || this.paused)) {
        this.renderFrame(0);
      }
      return true;
    }
    return this.uploadImageTexture(mode, img);
  }

  public ensureStageTexture(mode: ArenaStageMode): void {
    if (!this.textures[mode]) {
      this.loadStageTexture(mode);
    }
  }

  private getTextureUrl(mode: ArenaStageMode): string {
    return mode === 'vault' ? './assets/title-vault-bg.webp' : './assets/arena-court-bg.webp';
  }

  private loadStageTexture(mode: ArenaStageMode): void {
    if (this.textures[mode]) {
      if (this.reducedMotion || this.paused) this.renderFrame(0);
      return;
    }
    if (this.loadingModes.has(mode)) return;
    this.loadingModes.add(mode);

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.loadingModes.delete(mode);
      if (this.disposed || this.contextLost || this.textures[mode]) return;
      this.uploadImageTexture(mode, img);
    };
    img.onerror = () => {
      this.loadingModes.delete(mode);
    };
    img.src = this.getTextureUrl(mode);
  }

  private allocFxParticle(): EnergyParticle {
    let oldestIdx = 0;
    let oldestRatio = -1;
    const len = this.fxParticles.length;
    for (let i = 0; i < len; i += 1) {
      const p = this.fxParticles[i];
      if (!p.active) return p;
      const ratio = p.age / Math.max(0.01, p.life);
      if (ratio > oldestRatio) {
        oldestRatio = ratio;
        oldestIdx = i;
      }
    }
    return this.fxParticles[oldestIdx];
  }

  public updateState(state: Arena3DState): void {
    if (this.mode !== state.mode) {
      this.mode = state.mode;
      if (this.textures[state.mode] && (this.reducedMotion || this.paused)) {
        this.renderFrame(0);
      }
    }
    this.targetIntense = state.intense ? 1 : 0;
    this.targetSynergy = state.synergyActive ? 1 : 0;
    this.targetBoss = state.bossActive ? 1 : 0;
    this.targetProgress = clamp(state.progressRatio, 0, 1);
    hexToLinearRgb(state.accentHex || '#f5c969', this.targetAccent);

    if (this.reducedMotion && this.gl) {
      this.currentIntense = this.targetIntense;
      this.currentSynergy = this.targetSynergy;
      this.currentBoss = this.targetBoss;
      this.currentProgress = this.targetProgress;
      this.currentAccent.r = this.targetAccent.r;
      this.currentAccent.g = this.targetAccent.g;
      this.currentAccent.b = this.targetAccent.b;
      this.renderFrame(0);
    }
  }

  /** Synchronizes 3D floor shockwave + Halo back-glow when a foreground score arc launches */
  public triggerScorePulse(accentHex = '#fbbf24'): void {
    if (this.reducedMotion || this.paused || !this.isActive()) return;
    hexToLinearRgb(accentHex, this.scratchColor);
    this.pulseRadius = 0.04;
    this.pulseStrength = Math.max(this.pulseStrength, 0.72);
    this.haloFlare = Math.min(1.0, this.haloFlare + 0.45);
    this.floorRingRadius = 0.14;
    this.floorRingOpacity = Math.max(this.floorRingOpacity, 0.44);
    this.floorRingColor.r = this.scratchColor.r;
    this.floorRingColor.g = this.scratchColor.g;
    this.floorRingColor.b = this.scratchColor.b;
  }

  /** Fires a tasteful 3D floor shockwave ring when selecting a high-tier combo */
  public triggerComboPulse(accentHex = '#38bdf8'): void {
    if (this.reducedMotion || this.paused || !this.isActive()) return;
    this.pulseRadius = 0.02;
    this.pulseStrength = 0.56;
    this.floorRingRadius = 0.12;
    this.floorRingOpacity = 0.34;
    hexToLinearRgb(accentHex, this.floorRingColor);
  }

  /** Fires 3D backdrop embers, floor shockwave, Jumbotron flare & gentle camera micro-recoil */
  public triggerSlam(bigScore = false, targetYNorm = 0.2, targetXNorm = 0.5): void {
    if (this.reducedMotion || this.paused || !this.isActive()) return;
    const spawnDist = RESTING_CAMERA_Z - 0.3;
    const visibleH = 2 * TAN_HALF_FOV * spawnDist;
    const visibleW = visibleH * (this.width / Math.max(1, this.height));
    const haloX = (clamp(targetXNorm, 0.12, 0.88) - 0.5) * visibleW;
    const haloY = (0.5 - clamp(targetYNorm, 0.08, 0.45)) * visibleH;

    const burstCount = this.profile.isMobile ? (bigScore ? 34 : 18) : bigScore ? 56 : 28;
    this.spawnHaloBurst(haloX, haloY, burstCount);
    this.pulseRadius = 0.03;
    this.pulseStrength = bigScore ? 1.0 : 0.72;
    this.haloFlare = bigScore ? 1.0 : 0.68;
    this.floorRingRadius = 0.1;
    this.floorRingOpacity = bigScore ? 0.68 : 0.46;
    hexToLinearRgb(bigScore ? '#fde047' : '#38bdf8', this.floorRingColor);
    this.cameraRecoilVel = bigScore ? 1.35 : 0.7;
  }

  private spawnHaloBurst(cx: number, cy: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.allocFxParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 3.4;
      if (!p.active) this.activeFxCount += 1;
      p.active = true;
      p.age = 0;
      p.life = 0.65 + Math.random() * 0.75;
      p.x = cx + (Math.random() - 0.5) * 0.9;
      p.y = cy + (Math.random() - 0.5) * 0.28;
      p.z = 0.3 + (Math.random() - 0.5) * 0.5;
      p.vx = Math.cos(angle) * speed * 1.25;
      p.vy = Math.sin(angle) * speed * 0.72 + 0.35;
      p.vz = (Math.random() - 0.5) * 1.1;
      p.size = 7 + Math.random() * 11;
      const col = EMBER_PALETTE[Math.floor(Math.random() * EMBER_PALETTE.length)];
      p.r = col.r;
      p.g = col.g;
      p.b = col.b;
    }
  }

  private applyPixelRatio(): void {
    const gl = this.gl;
    if (!gl || this.disposed) return;
    const rawDpr = Math.min(window.devicePixelRatio || 1, this.profile.maxDpr);
    this.dpr = Math.max(0.75, +(rawDpr * this.dprScale).toFixed(2));
    const pw = Math.max(1, Math.round(this.width * this.dpr));
    const ph = Math.max(1, Math.round(this.height * this.dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    gl.viewport(0, 0, pw, ph);
  }

  private resize(): void {
    if (!this.gl || this.disposed || this.contextLost) return;
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.width = w;
    this.height = h;
    this.applyPixelRatio();

    const aspect = w / h;
    mat4Perspective(this.projMat, CAMERA_FOV_RAD, aspect, 0.1, 40);

    // Scale backdrop plane cleanly from constant resting camera Z so mid-recoil resizes never drift
    const backdropDist = RESTING_CAMERA_Z - -2.5;
    this.backdropPlaneH = 2 * TAN_HALF_FOV * backdropDist * 1.06;
    this.backdropPlaneW = this.backdropPlaneH * aspect;

    // Derive spotlight rafter positions from actual frustum halfW/halfH at each beam's Z depth
    const isPortrait = w < 640;
    let primarySpread = 4.5;
    for (const b of this.beams) {
      const dist = RESTING_CAMERA_Z - b.depthZ;
      const halfH = TAN_HALF_FOV * dist;
      const halfW = halfH * aspect;
      const apexY = halfH + (b.isSecondary ? 1.35 : 1.15);
      const spreadX = b.isSecondary
        ? halfW * (isPortrait ? 0.92 : 0.72)
        : halfW * (isPortrait ? 1.12 : 0.98);
      if (!b.isSecondary) primarySpread = spreadX;

      b.posX = b.side * spreadX;
      b.posY = apexY;
      b.baseRotZ =
        b.side * (isPortrait ? (b.isSecondary ? -0.18 : -0.28) : b.isSecondary ? -0.34 : -0.52);
      b.rotZ = b.baseRotZ;
    }
    this.primaryBeamSpread = primarySpread;
    if (this.reducedMotion || this.paused) this.renderFrame(0);
  }

  private hasActiveReactiveFx(): boolean {
    return (
      this.targetIntense > 0 ||
      this.pulseStrength > 0.01 ||
      this.haloFlare > 0.04 ||
      this.floorRingOpacity > 0.01 ||
      this.activeFxCount > 0 ||
      Math.abs(this.cameraRecoilVel) > 0.01 ||
      Math.abs(this.cameraRecoil) > 0.005
    );
  }

  private startLoop(): void {
    if (this.rafId || this.disposed || this.contextLost || this.paused) return;
    const tick = (now: number) => {
      if (this.disposed || this.contextLost || this.paused || document.hidden) {
        this.rafId = 0;
        return;
      }

      const rawMs = now - this.lastTs;
      this.lastTs = now;

      // Adaptive GPU frame-time governor: silently scale pixel ratio & idle cadence on slow/throttled GPUs
      if (rawMs > 4 && rawMs < 250) {
        this.emaFrameMs = this.emaFrameMs * 0.88 + rawMs * 0.12;
        if (this.emaFrameMs > 28) {
          this.slowFrameStreak += 1;
          if (this.slowFrameStreak === 10 && this.dprScale > 0.8) {
            this.dprScale = 0.8;
            this.applyPixelRatio();
          } else if (this.slowFrameStreak === 20 && this.dprScale > 0.65) {
            this.dprScale = 0.65;
            this.applyPixelRatio();
          } else if (this.slowFrameStreak >= 26 && this.ambientFrameIntervalMs === 0) {
            // 29ms gives vsync jitter headroom so 60Hz (33.33ms = 2 vsyncs) & iOS 30Hz Low Power Mode never alias to 20/15fps
            this.ambientFrameIntervalMs = 29;
          }
        } else if (this.emaFrameMs < 20 && this.slowFrameStreak > 0) {
          this.slowFrameStreak = Math.max(0, this.slowFrameStreak - 1);
        }
      }

      const reactive = this.hasActiveReactiveFx();
      const targetInterval =
        this.ambientFrameIntervalMs > 0
          ? reactive
            ? 24
            : this.ambientFrameIntervalMs
          : 0;
      if (
        targetInterval > 0 &&
        this.lastRenderMs > 0 &&
        now - this.lastRenderMs < targetInterval
      ) {
        this.rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(
        0.05,
        Math.max(0.001, (this.lastRenderMs > 0 ? now - this.lastRenderMs : rawMs) / 1000)
      );
      this.lastRenderMs = now;
      this.renderFrame(dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private renderFrame(dt: number): void {
    const gl = this.gl;
    if (!gl || this.disposed || this.contextLost) return;

    this.elapsed += dt;
    const damp = dt > 0 ? 1 - Math.exp(-5.5 * dt) : 1;
    const fastDamp = dt > 0 ? 1 - Math.exp(-8.5 * dt) : 1;

    this.currentIntense += (this.targetIntense - this.currentIntense) * damp;
    this.currentSynergy += (this.targetSynergy - this.currentSynergy) * damp;
    this.currentBoss += (this.targetBoss - this.currentBoss) * damp;
    this.currentProgress += (this.targetProgress - this.currentProgress) * damp;
    this.currentAccent.r += (this.targetAccent.r - this.currentAccent.r) * damp;
    this.currentAccent.g += (this.targetAccent.g - this.currentAccent.g) * damp;
    this.currentAccent.b += (this.targetAccent.b - this.currentAccent.b) * damp;
    this.currentPtrX += (this.targetPtrX - this.currentPtrX) * fastDamp;
    this.currentPtrY += (this.targetPtrY - this.currentPtrY) * fastDamp;

    let camX = 0;
    let camY = 0;
    let camZ = RESTING_CAMERA_Z;
    let lookX = 0;
    let lookY = 0;

    if (!this.reducedMotion && dt > 0) {
      const springK = 140;
      const springDamp = 15;
      const accel = -springK * this.cameraRecoil - springDamp * this.cameraRecoilVel;
      this.cameraRecoilVel += accel * dt;
      this.cameraRecoil += this.cameraRecoilVel * dt;

      const px = (this.currentPtrX - 0.5) * 0.2;
      const py = (0.5 - this.currentPtrY) * 0.13;
      const breathY = Math.sin(this.elapsed * 0.42) * 0.022;
      camX = px;
      camY = py + breathY + this.cameraRecoil * 0.07;
      camZ = RESTING_CAMERA_Z - this.cameraRecoil * 0.22;
      lookX = px * 0.25;
      lookY = py * 0.25;
    }

    mat4LookAt(this.viewMat, camX, camY, camZ, lookX, lookY, 0);

    if (this.pulseStrength > 0.002) {
      this.pulseRadius += dt * 0.72;
      this.pulseStrength *= Math.exp(-2.8 * dt);
    } else {
      this.pulseStrength = 0;
      this.pulseRadius = 0;
    }
    this.haloFlare *= Math.exp(-3.4 * dt);

    if (this.floorRingOpacity > 0.004) {
      this.floorRingRadius += dt * 1.15;
      this.floorRingOpacity *= Math.exp(-2.7 * dt);
    } else {
      this.floorRingOpacity = 0;
    }

    gl.clear(gl.COLOR_BUFFER_BIT);

    // === PASS 1: Reflective Lacquer & Brushed-Brass Stage Backdrop ===
    const loadedTex = this.textures[this.mode];
    if (loadedTex && this.backdropProg && this.quadVbo) {
      gl.disable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.backdropProg);

      mat4ComposeTRS(
        this.modelMat,
        0,
        0,
        -2.5,
        0,
        0,
        this.backdropPlaneW,
        this.backdropPlaneH,
        1
      );
      mat4Multiply(this.mvMat, this.viewMat, this.modelMat);
      mat4Multiply(this.mvpMat, this.projMat, this.mvMat);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, loadedTex.texture);

      const u = this.backdropLoc;
      gl.uniformMatrix4fv(u.uMvpMatrix, false, this.mvpMat);
      gl.uniform1i(u.uTexture, 0);
      gl.uniform1f(u.uTextureReady, 1.0);
      gl.uniform1f(u.uTexIsLinear, this.isWebGL2 ? 1.0 : 0.0);
      gl.uniform2f(u.uResolution, this.width, this.height);
      gl.uniform2f(u.uTextureSize, loadedTex.width, loadedTex.height);
      gl.uniform2f(u.uPointer, this.currentPtrX, this.currentPtrY);
      gl.uniform1f(u.uTime, this.elapsed);
      gl.uniform1f(u.uIntense, this.currentIntense);
      gl.uniform1f(u.uSynergy, this.currentSynergy);
      gl.uniform1f(u.uBoss, this.currentBoss);
      gl.uniform1f(u.uIsVault, this.mode === 'vault' ? 1.0 : 0.0);
      gl.uniform1f(u.uPulseRadius, this.pulseRadius);
      gl.uniform1f(u.uPulseStrength, this.pulseStrength);
      gl.uniform1f(u.uHaloFlare, this.haloFlare);
      gl.uniform1f(u.uProgress, this.currentProgress);
      gl.uniform3f(u.uAccentColor, this.currentAccent.r, this.currentAccent.g, this.currentAccent.b);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      gl.enableVertexAttribArray(this.backdropAttr.pos);
      gl.vertexAttribPointer(this.backdropAttr.pos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(this.backdropAttr.uv);
      gl.vertexAttribPointer(this.backdropAttr.uv, 2, gl.FLOAT, false, 20, 12);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disableVertexAttribArray(this.backdropAttr.pos);
      gl.disableVertexAttribArray(this.backdropAttr.uv);
    }

    // Switch to premultiplied-alpha-safe additive blending (preserves destination alpha = 0 over static <img> before texture arrives,
    // and avoids extra compositor premultiply pass on Apple Metal / iOS Safari)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);

    // === PASS 2: Off-Screen Rafter 3D Volumetric Spotlight Cones ===
    if (this.beamProg && this.beams.length > 0) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.useProgram(this.beamProg);
      const u = this.beamLoc;
      gl.uniformMatrix4fv(u.uProjectionMatrix, false, this.projMat);
      gl.uniform1f(u.uTime, this.elapsed);

      gl.enableVertexAttribArray(this.beamAttr.pos);
      gl.enableVertexAttribArray(this.beamAttr.norm);
      gl.enableVertexAttribArray(this.beamAttr.uv);

      for (const b of this.beams) {
        const sway = this.reducedMotion ? 0 : Math.sin(this.elapsed * b.swayFreq + b.phase) * b.swayAmp;
        const focusPull = b.side * -0.075 * this.currentIntense;
        b.rotZ = b.baseRotZ + sway + focusPull;

        mat4ComposeTRS(this.modelMat, b.posX, b.posY, b.posZ, 0, b.rotZ, 1, 1, 1);
        mat4Multiply(this.mvMat, this.viewMat, this.modelMat);
        mat3NormalFromUpperMat4(this.normMat, this.mvMat);

        gl.uniformMatrix4fv(u.uModelViewMatrix, false, this.mvMat);
        gl.uniformMatrix3fv(u.uNormalMatrix, false, this.normMat);
        gl.uniform3f(u.uColor, b.color.r, b.color.g, b.color.b);
        gl.uniform1f(
          u.uOpacity,
          b.baseOpacity * (1.0 + 0.28 * this.currentIntense + 0.2 * this.haloFlare)
        );
        gl.uniform1f(u.uSeed, b.seed);

        gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo);
        gl.vertexAttribPointer(this.beamAttr.pos, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(this.beamAttr.norm, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(this.beamAttr.uv, 2, gl.FLOAT, false, 32, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ibo);
        gl.drawElements(gl.TRIANGLES, b.indexCount, gl.UNSIGNED_SHORT, 0);
      }

      gl.disableVertexAttribArray(this.beamAttr.pos);
      gl.disableVertexAttribArray(this.beamAttr.norm);
      gl.disableVertexAttribArray(this.beamAttr.uv);
      gl.disable(gl.CULL_FACE);
    }

    // === PASS 3: Perspective Hardwood Floor Shockwave Ring (Zero-cost skip when idle) ===
    if (this.floorRingOpacity > 0.004 && this.ringProg && this.quadVbo) {
      gl.useProgram(this.ringProg);
      mat4ComposeTRS(this.modelMat, 0, -0.35, -0.7, -Math.PI * 0.37, 0, 5.6, 5.6, 1);
      mat4Multiply(this.mvMat, this.viewMat, this.modelMat);
      mat4Multiply(this.mvpMat, this.projMat, this.mvMat);

      const u = this.ringLoc;
      gl.uniformMatrix4fv(u.uMvpMatrix, false, this.mvpMat);
      gl.uniform3f(u.uColor, this.floorRingColor.r, this.floorRingColor.g, this.floorRingColor.b);
      gl.uniform1f(u.uRadius, this.floorRingRadius);
      gl.uniform1f(u.uOpacity, this.floorRingOpacity);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      gl.enableVertexAttribArray(this.ringAttr.pos);
      gl.vertexAttribPointer(this.ringAttr.pos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(this.ringAttr.uv);
      gl.vertexAttribPointer(this.ringAttr.uv, 2, gl.FLOAT, false, 20, 12);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disableVertexAttribArray(this.ringAttr.pos);
      gl.disableVertexAttribArray(this.ringAttr.uv);
    }

    // === PASS 4: 3D Atmospheric Bokeh Dust Motes ===
    if (this.dustProg && this.dustVbo) {
      gl.useProgram(this.dustProg);
      const u = this.dustLoc;
      gl.uniformMatrix4fv(u.uModelViewMatrix, false, this.viewMat);
      gl.uniformMatrix4fv(u.uProjectionMatrix, false, this.projMat);
      gl.uniform1f(u.uTime, this.elapsed);
      gl.uniform1f(u.uDpr, this.dpr);
      gl.uniform1f(u.uIntense, this.currentIntense);
      gl.uniform1f(u.uBeamSpread, this.primaryBeamSpread);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.dustVbo);
      gl.enableVertexAttribArray(this.dustAttr.pos);
      gl.vertexAttribPointer(this.dustAttr.pos, 3, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(this.dustAttr.size);
      gl.vertexAttribPointer(this.dustAttr.size, 1, gl.FLOAT, false, 36, 12);
      gl.enableVertexAttribArray(this.dustAttr.phase);
      gl.vertexAttribPointer(this.dustAttr.phase, 1, gl.FLOAT, false, 36, 16);
      gl.enableVertexAttribArray(this.dustAttr.speed);
      gl.vertexAttribPointer(this.dustAttr.speed, 1, gl.FLOAT, false, 36, 20);
      gl.enableVertexAttribArray(this.dustAttr.color);
      gl.vertexAttribPointer(this.dustAttr.color, 3, gl.FLOAT, false, 36, 24);
      gl.drawArrays(gl.POINTS, 0, this.profile.dustCount);
      gl.disableVertexAttribArray(this.dustAttr.pos);
      gl.disableVertexAttribArray(this.dustAttr.size);
      gl.disableVertexAttribArray(this.dustAttr.phase);
      gl.disableVertexAttribArray(this.dustAttr.speed);
      gl.disableVertexAttribArray(this.dustAttr.color);
    }

    // === PASS 5: Pooled 3D Jumbotron Burst Embers (Zero-cost skip when activeFxCount === 0) ===
    if (this.activeFxCount > 0 && this.sparkProg && this.sparkVbo) {
      let remaining = 0;
      const len = this.fxParticles.length;
      const drag = Math.exp(-1.6 * dt);
      for (let i = 0; i < len; i += 1) {
        const p = this.fxParticles[i];
        const o = i * 8;
        if (!p.active) {
          this.sparkData[o + 4] = 0;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          this.sparkData[o + 4] = 0;
          continue;
        }

        remaining += 1;
        const t = p.age / p.life;
        p.vx *= drag;
        p.vy = p.vy * drag - 1.9 * dt;
        p.vz *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        this.sparkData[o] = p.x;
        this.sparkData[o + 1] = p.y;
        this.sparkData[o + 2] = p.z;
        this.sparkData[o + 3] = p.size * (1.0 - t * 0.45);
        this.sparkData[o + 4] = Math.pow(1 - t, 1.45);
        this.sparkData[o + 5] = p.r;
        this.sparkData[o + 6] = p.g;
        this.sparkData[o + 7] = p.b;
      }
      this.activeFxCount = remaining;

      if (remaining > 0) {
        gl.useProgram(this.sparkProg);
        const u = this.sparkLoc;
        gl.uniformMatrix4fv(u.uModelViewMatrix, false, this.viewMat);
        gl.uniformMatrix4fv(u.uProjectionMatrix, false, this.projMat);
        gl.uniform1f(u.uDpr, this.dpr);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sparkData);
        gl.enableVertexAttribArray(this.sparkAttr.pos);
        gl.vertexAttribPointer(this.sparkAttr.pos, 3, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(this.sparkAttr.size);
        gl.vertexAttribPointer(this.sparkAttr.size, 1, gl.FLOAT, false, 32, 12);
        gl.enableVertexAttribArray(this.sparkAttr.alpha);
        gl.vertexAttribPointer(this.sparkAttr.alpha, 1, gl.FLOAT, false, 32, 16);
        gl.enableVertexAttribArray(this.sparkAttr.color);
        gl.vertexAttribPointer(this.sparkAttr.color, 3, gl.FLOAT, false, 32, 20);
        gl.drawArrays(gl.POINTS, 0, len);
        gl.disableVertexAttribArray(this.sparkAttr.pos);
        gl.disableVertexAttribArray(this.sparkAttr.size);
        gl.disableVertexAttribArray(this.sparkAttr.alpha);
        gl.disableVertexAttribArray(this.sparkAttr.color);
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerdown', this.onPointerMoveBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.reducedMotionQuery?.removeEventListener('change', this.onReducedMotionBound);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    const gl = this.gl;
    if (gl && !this.contextLost) {
      if (this.quadVbo) gl.deleteBuffer(this.quadVbo);
      if (this.dustVbo) gl.deleteBuffer(this.dustVbo);
      if (this.sparkVbo) gl.deleteBuffer(this.sparkVbo);
      for (const b of this.beams) {
        gl.deleteBuffer(b.vbo);
        gl.deleteBuffer(b.ibo);
      }
      if (this.placeholderTex) gl.deleteTexture(this.placeholderTex);
      Object.values(this.textures).forEach((t) => {
        if (t) gl.deleteTexture(t.texture);
      });
      if (this.backdropProg) gl.deleteProgram(this.backdropProg);
      if (this.beamProg) gl.deleteProgram(this.beamProg);
      if (this.ringProg) gl.deleteProgram(this.ringProg);
      if (this.dustProg) gl.deleteProgram(this.dustProg);
      if (this.sparkProg) gl.deleteProgram(this.sparkProg);
    }

    this.beams = [];
    this.textures = {};
    this.cachedImages = {};
    this.loadingModes.clear();
    this.quadVbo = null;
    this.dustVbo = null;
    this.sparkVbo = null;
    this.placeholderTex = null;
    this.backdropProg = null;
    this.beamProg = null;
    this.ringProg = null;
    this.dustProg = null;
    this.sparkProg = null;
    this.gl = null;
  }
}
