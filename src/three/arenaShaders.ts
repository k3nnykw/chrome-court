// Pure zero-dependency GLSL shaders for the CHROME COURT 3D WebGL2 Championship Vault Arena
// All shaders strictly obey GLSL ES 3.00 / Apple Metal safety:
// - Zero inverted smoothstep(hi, lo, x) calls (edge0 < edge1 everywhere)
// - Zero pow(<=0, y) NaN hazards (clamped positive bases + explicit squaring for Gaussians)
// - Linear-light shading with exact IEC 61966-2-1 linearToSRGB output encoding

const LINEAR_TO_SRGB_FN = /* glsl */ `
  vec3 linearToSRGB(vec3 c) {
    vec3 clamped = max(c, vec3(0.0));
    vec3 lo = clamped * 12.92;
    vec3 hi = pow(max(clamped, vec3(0.0031308)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), clamped));
  }
`;

export const STAGE_BACKDROP_VERTEX = /* glsl */ `
  attribute vec3 aPosition;
  attribute vec2 aUv;

  uniform mat4 uMvpMatrix;

  varying vec2 vUv;

  void main() {
    vUv = aUv;
    gl_Position = uMvpMatrix * vec4(aPosition, 1.0);
  }
`;

export const STAGE_BACKDROP_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexture;
  uniform float uTextureReady;
  uniform float uTexIsLinear;
  uniform vec2 uResolution;
  uniform vec2 uTextureSize;
  uniform vec2 uPointer;
  uniform float uTime;
  uniform float uIntense;
  uniform float uSynergy;
  uniform float uBoss;
  uniform float uIsVault;
  uniform float uPulseRadius;
  uniform float uPulseStrength;
  uniform float uHaloFlare;
  uniform float uProgress;
  uniform vec3 uAccentColor;

  varying vec2 vUv;

  ${LINEAR_TO_SRGB_FN}

  // Aspect-correct object-cover UV transform matching CSS object-cover object-center
  vec2 coverUv(vec2 uv, vec2 viewSize, vec2 texSize) {
    float viewAspect = viewSize.x / max(viewSize.y, 1.0);
    float texAspect = texSize.x / max(texSize.y, 1.0);
    vec2 scale = vec2(1.0);
    if (viewAspect > texAspect) {
      scale.y = texAspect / viewAspect;
    } else {
      scale.x = viewAspect / texAspect;
    }
    return (uv - 0.5) * scale + 0.5;
  }

  void main() {
    // Perspective-consistent parallax UV shift (uPointer.y is top-down while GL vUv.y is bottom-up)
    vec2 parallaxOffset = (uPointer - 0.5) * vec2(0.015, -0.009);
    vec2 baseUv = coverUv(vUv, uResolution, uTextureSize) + parallaxOffset;
    baseUv = clamp(baseUv, vec2(0.002), vec2(0.998));

    // Hardware sRGB->linear decode on WebGL2 SRGB8_ALPHA8; fast square fallback on WebGL1
    vec3 sampled = texture2D(uTexture, baseUv).rgb;
    vec3 texLinear = mix(sampled * sampled, sampled, uTexIsLinear);
    vec3 srgbTex = mix(sampled, sqrt(max(texLinear, vec3(0.0))), uTexIsLinear);

    // Mask lacquered hardwood floor band (y: 0.0 bottom to ~0.62 horizon in GL UV)
    float floorMask = (1.0 - smoothstep(0.36, 0.66, vUv.y)) * smoothstep(0.0, 0.09, vUv.y);
    float texLuma = dot(srgbTex, vec3(0.299, 0.587, 0.114));
    float warmth = max(0.0, srgbTex.r - srgbTex.b * 0.92);
    float brassLineMask = smoothstep(0.26, 0.58, texLuma) * smoothstep(0.06, 0.20, warmth) * floorMask;

    // Aspect correction so floor ellipses stay proportional on both 16:9 desktop & portrait mobile
    float viewAspect = uResolution.x / max(uResolution.y, 1.0);
    float aspectScaleX = viewAspect / 1.7778;

    vec3 color = texLinear;

    // 1. Real-time cursor-tracked overhead lacquer specular reflection (linear intensities)
    vec2 ptrFloor = vec2(mix(0.18, 0.82, uPointer.x), mix(0.20, 0.58, 1.0 - uPointer.y));
    vec2 deltaPtr = (vUv - ptrFloor) * vec2(aspectScaleX, 2.35);
    float ptrSpec = exp(-dot(deltaPtr, deltaPtr) * 7.2) * floorMask;
    float plankSheen = 0.84 + 0.16 * sin((baseUv.x * 110.0 + baseUv.y * 55.0) + uTime * 0.55);
    vec3 goldLightLin = vec3(0.95, 0.65, 0.22);
    color += goldLightLin * ptrSpec * plankSheen * (0.045 + 0.035 * uIntense) * (0.35 + texLuma * 1.1);

    // 2. Gleaming inlaid brushed-brass court line traveling shimmer
    float sweepPhase = fract(uTime * (0.14 + uIntense * 0.12));
    float sweepDist = abs((baseUv.x * 0.8 + baseUv.y * 0.35) - sweepPhase * 1.35 + 0.15);
    float brassSweep = 1.0 - smoothstep(0.0, 0.24, sweepDist);
    vec3 brassBoostLin = mix(vec3(0.98, 0.70, 0.20), uAccentColor, 0.30 * uSynergy + 0.38 * uIntense);
    color += brassBoostLin * brassLineMask * (0.045 + 0.14 * brassSweep + 0.09 * uIntense + 0.07 * uSynergy);

    // 3. Concentric floor energy wave expanding out of center court in aspect-corrected court space
    vec2 centerCourt = vec2(0.50, mix(0.42, 0.48, uIsVault));
    vec2 ellipseD = (vUv - centerCourt) * vec2(aspectScaleX, 2.25);
    float radialDist = length(ellipseD);
    float pulseDiff = (radialDist - uPulseRadius) / 0.046;
    float ringBand = exp(-(pulseDiff * pulseDiff)) * uPulseStrength * floorMask;
    vec3 ringColorLin = mix(vec3(0.95, 0.64, 0.16), uAccentColor, 0.55);
    color += ringColorLin * ringBand * (0.12 + brassLineMask * 0.36);

    // 4. Dynamic colored arena floor bounce pools under Jumbotron & Pedestal
    vec2 centerGlowD = (vUv - vec2(0.50, 0.46)) * vec2(aspectScaleX * 1.25, 2.5);
    float centerGlow = exp(-dot(centerGlowD, centerGlowD) * 4.5);
    vec3 centerPoolLin = mix(
      mix(vec3(0.05, 0.45, 0.88), vec3(0.95, 0.56, 0.10), clamp(uProgress, 0.0, 1.0)),
      uAccentColor,
      max(uIntense * 0.55, uSynergy * 0.45)
    );
    color += centerPoolLin * centerGlow * floorMask * (0.02 + 0.036 * uIntense + 0.028 * uSynergy + 0.055 * uHaloFlare);

    // Warm champagne & ice-cyan floor bounce under PSA 10 Brass Pedestal (all form factors, matching < lg side-by-side vs lg+ 3-col skyline)
    if (uIsVault < 0.5) {
      vec2 pedPos = uResolution.x >= 1024.0 ? vec2(0.83, 0.61) : vec2(0.79, 0.72);
      vec2 pedD = (vUv - pedPos) * vec2(2.4, 4.2);
      float pedPool = exp(-dot(pedD, pedD) * 3.8);
      float pedBreath = 0.85 + 0.15 * sin(uTime * 1.45);
      color += mix(vec3(0.95, 0.56, 0.11), vec3(0.08, 0.58, 0.95), 0.32) * pedPool * pedBreath * 0.032;
    }

    // Subtle Q4 Boss crimson ambient edge tension (linear)
    if (uBoss > 0.01) {
      float bossEdge = smoothstep(0.35, 0.95, length((vUv - vec2(0.5, 0.52)) * vec2(1.2, 1.0)));
      float bossPulse = 0.68 + 0.32 * sin(uTime * 2.1);
      color += vec3(0.34, 0.015, 0.025) * bossEdge * bossPulse * uBoss * 0.18;
    }

    // 5. Arena Halo Jumbotron ambient back-glow reacting to score ticks & slams (tracks < lg portrait left-flank Jumbotron vs lg+ centered)
    vec2 haloPos = uResolution.x >= 1024.0 ? vec2(0.50, 0.89) : vec2(0.30, 0.74);
    vec2 haloD = (vUv - haloPos) * vec2(aspectScaleX * 1.15, 2.2);
    float haloGlow = exp(-dot(haloD, haloD) * 3.8);
    vec3 haloColorLin = mix(vec3(0.04, 0.45, 0.92), vec3(0.96, 0.58, 0.11), 0.45 + 0.45 * uHaloFlare);
    color += haloColorLin * haloGlow * (0.03 + 0.095 * uHaloFlare + 0.035 * uIntense);

    // 6. Subtle grounding scrim at top & bottom dock edges (preserves full espresso wood midtones)
    float topScrim = smoothstep(0.84, 1.0, vUv.y) * 0.16;
    float bottomScrim = (1.0 - smoothstep(0.0, 0.22, vUv.y)) * mix(0.54, 0.36, uIsVault);
    color *= (1.0 - topScrim - bottomScrim);

    // Soft highlight shoulder to prevent harsh clipping on bright additive spikes
    color = color / (1.0 + max(color - vec3(0.88), vec3(0.0)) * 0.65);

    gl_FragColor = vec4(linearToSRGB(color), uTextureReady);
  }
`;

export const VOLUMETRIC_BEAM_VERTEX = /* glsl */ `
  attribute vec3 aPosition;
  attribute vec3 aNormal;
  attribute vec2 aUv;

  uniform mat4 uModelViewMatrix;
  uniform mat4 uProjectionMatrix;
  uniform mat3 uNormalMatrix;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = aUv;
    vec4 mvPos = uModelViewMatrix * vec4(aPosition, 1.0);
    vNormalView = normalize(uNormalMatrix * aNormal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = uProjectionMatrix * mvPos;
  }
`;

export const VOLUMETRIC_BEAM_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uSeed;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  ${LINEAR_TO_SRGB_FN}

  void main() {
    // Soft Fresnel radial edge falloff so 3D cone edges dissolve invisibly into air (fast x^2.5 via x*x*sqrt(x) — zero pow())
    float fresnelBase = max(0.0, abs(dot(normalize(vNormalView), normalize(vViewDir))));
    float fresnel = fresnelBase * fresnelBase * sqrt(fresnelBase);

    // Smooth axial attenuation from off-screen ceiling rig toward court floor (fast x^1.5 via x*sqrt(x) — zero pow())
    float topFade = 1.0 - smoothstep(0.80, 1.0, vUv.y);
    float bFadeBase = smoothstep(0.0, 0.85, vUv.y);
    float bottomFade = bFadeBase * sqrt(bFadeBase);

    // Subtle organic volumetric haze ribbons drifting inside the light shaft
    float haze1 = 0.86 + 0.14 * sin(vUv.y * 8.5 - uTime * 0.52 + uSeed);
    float haze2 = 0.90 + 0.10 * sin(vUv.x * 12.566 + uTime * 0.36 + uSeed * 1.7);

    float alpha = fresnel * topFade * bottomFade * haze1 * haze2 * uOpacity;
    gl_FragColor = vec4(linearToSRGB(uColor), alpha);
  }
`;

export const BOKEH_DUST_VERTEX = /* glsl */ `
  attribute vec3 aPosition;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;

  uniform mat4 uModelViewMatrix;
  uniform mat4 uProjectionMatrix;
  uniform float uTime;
  uniform float uDpr;
  uniform float uIntense;
  uniform float uBeamSpread;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = aPosition;
    float t = uTime * aSpeed + aPhase;

    // Gentle upward convective arena drift across [-4.2, 4.2] (well past max frustum edges)
    pos.y = mod(pos.y + uTime * (0.09 + aSpeed * 0.06) + 4.2, 8.4) - 4.2;
    pos.x += sin(t * 0.72) * 0.26 + cos(t * 0.31 + pos.y) * 0.11;
    pos.z += cos(t * 0.54) * 0.15;

    // Smooth vertical edge envelope prevents any wrap pop inside frustum
    float verticalFade = smoothstep(-4.1, -3.1, pos.y) * (1.0 - smoothstep(3.1, 4.1, pos.y));

    // Brighten motes as they drift through actual desktop/portrait spotlight corridors
    float corridorX = max(1.15, uBeamSpread * 0.62);
    float leftD = (pos.x + corridorX - (1.8 - pos.y) * 0.42) * 0.55;
    float rightD = (pos.x - corridorX + (1.8 - pos.y) * 0.42) * 0.55;
    float leftCorridor = exp(-(leftD * leftD));
    float rightCorridor = exp(-(rightD * rightD));
    float beamBoost = 0.32 + 0.85 * max(leftCorridor, rightCorridor);

    float twinkle = 0.58 + 0.42 * sin(t * 2.1);
    vColor = aColor;
    vAlpha = clamp(twinkle * beamBoost * verticalFade * (0.38 + 0.24 * uIntense), 0.0, 0.76);

    vec4 mvPos = uModelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(aSize * uDpr * (6.2 / max(-mvPos.z, 1.5)), 1.0, 28.0);
    gl_Position = uProjectionMatrix * mvPos;
  }
`;

export const BOKEH_DUST_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;

  ${LINEAR_TO_SRGB_FN}

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;

    float core = 1.0 - smoothstep(0.0, 0.24, d);
    float haloBase = 1.0 - smoothstep(0.0, 0.5, d);
    float halo = haloBase * haloBase;
    float alpha = (core * 0.52 + halo * 0.52) * vAlpha;
    vec3 col = mix(vColor, vec3(1.0, 0.96, 0.84), core * 0.52);

    gl_FragColor = vec4(linearToSRGB(col), alpha);
  }
`;

export const SPARK_PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aPosition;
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;

  uniform mat4 uModelViewMatrix;
  uniform mat4 uProjectionMatrix;
  uniform float uDpr;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (aAlpha <= 0.004) {
      vAlpha = 0.0;
      vColor = vec3(0.0);
      gl_PointSize = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPos = uModelViewMatrix * vec4(aPosition, 1.0);
    gl_PointSize = clamp(aSize * uDpr * (6.8 / max(-mvPos.z, 1.2)), 1.0, 36.0);
    gl_Position = uProjectionMatrix * mvPos;
  }
`;

export const SPARK_PARTICLE_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;

  ${LINEAR_TO_SRGB_FN}

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;

    float hotCore = 1.0 - smoothstep(0.0, 0.22, d);
    float glowBase = 1.0 - smoothstep(0.0, 0.5, d);
    float glow = glowBase * glowBase;
    vec3 col = mix(vColor, vec3(1.0, 0.96, 0.84), hotCore * 0.72);
    gl_FragColor = vec4(linearToSRGB(col), (hotCore * 0.85 + glow * 0.65) * vAlpha);
  }
`;

export const FLOOR_RING_VERTEX = /* glsl */ `
  attribute vec3 aPosition;
  attribute vec2 aUv;

  uniform mat4 uMvpMatrix;

  varying vec2 vUv;

  void main() {
    vUv = aUv;
    gl_Position = uMvpMatrix * vec4(aPosition, 1.0);
  }
`;

export const FLOOR_RING_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec3 uColor;
  uniform float uRadius;
  uniform float uOpacity;

  varying vec2 vUv;

  ${LINEAR_TO_SRGB_FN}

  void main() {
    float d = length((vUv - 0.5) * 2.0);
    float ringDiff = (d - uRadius) / 0.065;
    float haloDiff = (d - uRadius * 0.92) / 0.14;
    float ring = exp(-(ringDiff * ringDiff));
    float innerHalo = exp(-(haloDiff * haloDiff)) * 0.35;
    float edgeFade = 1.0 - smoothstep(0.78, 1.0, d);
    float alpha = (ring + innerHalo) * edgeFade * uOpacity;
    if (alpha <= 0.004) discard;
    vec3 col = mix(uColor, vec3(1.0, 0.94, 0.76), ring * 0.45);
    gl_FragColor = vec4(linearToSRGB(col), alpha);
  }
`;
