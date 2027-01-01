import * as THREE from "three";

export interface TexturePair {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

export type ProceduralSurfaceKind =
  | "grass"
  | "dirt"
  | "path"
  | "sand"
  | "stone"
  | "cobble"
  | "water"
  | "wood"
  | "plaster"
  | "ashlar"
  | "roof_tile"
  | "roof_slate"
  | "roof_thatch"
  | "bark"
  | "foliage";

const texturePairCache = new Map<ProceduralSurfaceKind, TexturePair>();
let contactShadowTexture: THREE.CanvasTexture | null = null;
let smokeTexture: THREE.CanvasTexture | null = null;

/** Deterministic pseudo-random generator for seamless procedural textures. */
function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number = 1,
  repeatY: number = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawWrappedCircle(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  r: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      const cx = x + ox * size;
      const cy = y + oy * size;
      if (cx + r >= 0 && cx - r <= size && cy + r >= 0 && cy - r <= size) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawGrainNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  rng: () => number,
  count: number,
  minR: number,
  maxR: number,
  darkAlpha: number,
  lightAlpha: number
): void {
  for (let i = 0; i < count; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = minR + rng() * (maxR - minR);
    const bright = rng() > 0.5;
    const fill = bright
      ? `rgba(255,255,255,${(lightAlpha * (0.4 + rng() * 0.6)).toFixed(3)})`
      : `rgba(0,0,0,${(darkAlpha * (0.4 + rng() * 0.6)).toFixed(3)})`;
    drawWrappedCircle(ctx, size, x, y, r, fill);
  }
}

function buildGrassPair(size: number): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rng = makeSeededRng(101);

  // Neutral bright base so material tint color drives biome variation cleanly.
  cCtx.fillStyle = "#e6ebd8";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#7a7a7a";
  bCtx.fillRect(0, 0, size, size);

  drawGrainNoise(cCtx, size, rng, 180, 3, 12, 0.08, 0.08);
  drawGrainNoise(bCtx, size, rng, 200, 2, 10, 0.16, 0.16);

  // Subtle grass blade strokes wrapped vertically/horizontally.
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 4 + rng() * 6;
    const lean = (rng() - 0.5) * 4;
    const tone = rng() > 0.45 ? "rgba(255,255,240,0.16)" : "rgba(35,55,20,0.16)";
    cCtx.strokeStyle = tone;
    cCtx.lineWidth = 1.2;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + lean, y - len);
    cCtx.stroke();

    bCtx.strokeStyle = rng() > 0.5 ? "rgba(220,220,220,0.35)" : "rgba(60,60,60,0.3)";
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + lean, y - len);
    bCtx.stroke();
  }

  return {
    map: configureTexture(colorCanvas, true),
    bumpMap: configureTexture(bumpCanvas, false)
  };
}

function buildDirtOrSandPair(size: number, seed: number, isSand: boolean): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rng = makeSeededRng(seed);

  cCtx.fillStyle = "#ece7dd";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  if (isSand) {
    // Wind ripples across sand.
    for (let y = 0; y < size; y += 8) {
      cCtx.fillStyle = y % 16 === 0 ? "rgba(255,255,245,0.1)" : "rgba(120,90,45,0.08)";
      cCtx.fillRect(0, y, size, 4);
      bCtx.fillStyle = y % 16 === 0 ? "rgba(210,210,210,0.22)" : "rgba(95,95,95,0.22)";
      bCtx.fillRect(0, y, size, 4);
    }
    drawGrainNoise(cCtx, size, rng, 260, 0.8, 2.2, 0.08, 0.1);
    drawGrainNoise(bCtx, size, rng, 260, 0.8, 2.4, 0.18, 0.18);
  } else {
    drawGrainNoise(cCtx, size, rng, 220, 2, 10, 0.11, 0.08);
    drawGrainNoise(bCtx, size, rng, 220, 2, 9, 0.22, 0.18);
    // Tiny scattered pebbles.
    for (let i = 0; i < 42; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 1.2 + rng() * 2.5;
      drawWrappedCircle(cCtx, size, x, y, r, "rgba(75,65,55,0.18)");
      drawWrappedCircle(bCtx, size, x, y, r, "rgba(235,235,235,0.35)");
    }
  }

  return {
    map: configureTexture(colorCanvas, true),
    bumpMap: configureTexture(bumpCanvas, false)
  };
}

function buildStoneOrCobblePair(size: number, seed: number, cobble: boolean): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rng = makeSeededRng(seed);

  cCtx.fillStyle = cobble ? "#9f9b94" : "#dcdbd8";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = cobble ? "#383838" : "#787878";
  bCtx.fillRect(0, 0, size, size);

  if (cobble) {
    const rows = 4;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4;
      const colW = size / cols;
      const offset = r % 2 === 0 ? 0 : colW / 2;
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + 2;
        const by = r * rowH + 2;
        const bw = colW - 4;
        const bh = rowH - 4;
        const shade = Math.floor(205 + (rng() - 0.5) * 42);
        cCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
        cCtx.beginPath();
        cCtx.roundRect(bx, by, bw, bh, 5);
        cCtx.fill();

        const bShade = Math.floor(185 + (rng() - 0.5) * 40);
        bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
        bCtx.beginPath();
        bCtx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, 4);
        bCtx.fill();
      }
    }
    drawGrainNoise(cCtx, size, rng, 140, 1, 3.5, 0.08, 0.06);
  } else {
    drawGrainNoise(cCtx, size, rng, 260, 2, 12, 0.12, 0.1);
    drawGrainNoise(bCtx, size, rng, 260, 2, 11, 0.24, 0.22);
    // Faint mineral cracks.
    for (let i = 0; i < 14; i++) {
      let x = rng() * size;
      let y = rng() * size;
      cCtx.strokeStyle = "rgba(40,40,42,0.16)";
      cCtx.lineWidth = 1;
      bCtx.strokeStyle = "rgba(35,35,35,0.4)";
      bCtx.lineWidth = 1.4;
      cCtx.beginPath();
      bCtx.beginPath();
      cCtx.moveTo(x, y);
      bCtx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rng() - 0.5) * 20;
        y += (rng() - 0.5) * 20;
        cCtx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
      cCtx.stroke();
      bCtx.stroke();
    }
  }

  return {
    map: configureTexture(colorCanvas, true),
    bumpMap: configureTexture(bumpCanvas, false)
  };
}

function buildWaterPair(size: number): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  const tau = Math.PI * 2;
  // Truly seamless periodic wave field (integer frequencies guarantee exact wrap on all 4 edges).
  for (let y = 0; y < size; y++) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const w1 = Math.sin(u * 2 + Math.sin(v * 2) * 0.8);
      const w2 = Math.cos(v * 3 - u * 1 + Math.cos(u * 2) * 0.6);
      const w3 = Math.sin(u * 4 + v * 3) * 0.45;
      const w4 = Math.cos(u * 1 - v * 4) * 0.35;
      const h = (w1 * 0.4 + w2 * 0.35 + w3 + w4) / 1.55; // roughly [-1, 1]
      const t = Math.max(0, Math.min(1, h * 0.5 + 0.5));

      // Gentle sunlit crest highlights against deeper translucent troughs.
      const crest = Math.pow(t, 3.2);
      const r = Math.round(182 + t * 38 + crest * 35);
      const g = Math.round(218 + t * 24 + crest * 13);
      const b = Math.round(238 + t * 14 + crest * 3);

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, r);
      cImg.data[idx + 1] = Math.min(255, g);
      cImg.data[idx + 2] = Math.min(255, b);
      cImg.data[idx + 3] = 255;

      const bVal = Math.round(Math.max(0, Math.min(255, 128 + h * 110)));
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: configureTexture(colorCanvas, true),
    bumpMap: configureTexture(bumpCanvas, false)
  };
}

function buildRoofPair(
  size: number,
  seed: number,
  style: "tile" | "slate" | "thatch"
): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rng = makeSeededRng(seed);

  if (style === "thatch") {
    cCtx.fillStyle = "#e6d8b5";
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#7a7a7a";
    bCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 340; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const len = 10 + rng() * 18;
      const lean = (rng() - 0.5) * 4;
      cCtx.strokeStyle = rng() > 0.45 ? "rgba(255,248,215,0.28)" : "rgba(110,82,35,0.22)";
      cCtx.lineWidth = 1.6;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + lean, y + len);
      cCtx.stroke();

      bCtx.strokeStyle = rng() > 0.5 ? "rgba(220,220,220,0.45)" : "rgba(55,55,55,0.35)";
      bCtx.lineWidth = 1.6;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + lean, y + len);
      bCtx.stroke();
    }
  } else {
    const rows = style === "slate" ? 8 : 6;
    const cols = style === "slate" ? 6 : 5;
    const rowH = size / rows;
    const colW = size / cols;
    cCtx.fillStyle = "#b8b8b8";
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#404040";
    bCtx.fillRect(0, 0, size, size);

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW / 2;
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + 1;
        const by = r * rowH + 1;
        const bw = colW - 2;
        const bh = rowH - 2;
        const shade = Math.floor(215 + (rng() - 0.5) * 38);
        cCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
        cCtx.beginPath();
        cCtx.roundRect(bx, by, bw, bh, style === "tile" ? [2, 2, 7, 7] : 2);
        cCtx.fill();

        const bGrad = bCtx.createLinearGradient(0, by, 0, by + bh);
        bGrad.addColorStop(0, "rgb(95,95,95)");
        bGrad.addColorStop(1, "rgb(230,230,230)");
        bCtx.fillStyle = bGrad;
        bCtx.beginPath();
        bCtx.roundRect(bx, by, bw, bh, style === "tile" ? [2, 2, 7, 7] : 2);
        bCtx.fill();
      }
    }
  }

  return {
    map: configureTexture(colorCanvas, true, 2, 2),
    bumpMap: configureTexture(bumpCanvas, false, 2, 2)
  };
}

function buildWoodOrBarkPair(size: number, seed: number, isBark: boolean): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rng = makeSeededRng(seed);

  cCtx.fillStyle = "#e8dfd2";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#7a7a7a";
  bCtx.fillRect(0, 0, size, size);

  const lines = isBark ? 95 : 65;
  for (let i = 0; i < lines; i++) {
    const x = rng() * size;
    cCtx.strokeStyle = rng() > 0.5 ? "rgba(65,42,20,0.22)" : "rgba(255,240,220,0.12)";
    cCtx.lineWidth = isBark ? 1.5 + rng() * 2.5 : 1 + rng() * 1.5;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    for (let y = 16; y <= size; y += 16) {
      cCtx.lineTo(x + (rng() - 0.5) * (isBark ? 6 : 2), y);
    }
    cCtx.stroke();

    bCtx.strokeStyle = rng() > 0.5 ? "rgba(45,45,45,0.45)" : "rgba(215,215,215,0.3)";
    bCtx.lineWidth = isBark ? 2.2 : 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x + (rng() - 0.5) * 4, size);
    bCtx.stroke();
  }

  return {
    map: configureTexture(colorCanvas, true),
    bumpMap: configureTexture(bumpCanvas, false)
  };
}

function buildAshlarPair(size: number): TexturePair {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rng = makeSeededRng(707);

  cCtx.fillStyle = "#b5b2ab";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#454545";
  bCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3;
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW / 2;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 2;
      const by = r * rowH + 2;
      const bw = colW - 4;
      const bh = rowH - 4;
      const shade = Math.floor(218 + (rng() - 0.5) * 28);
      cCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
      cCtx.fillRect(bx, by, bw, bh);

      const bShade = Math.floor(195 + (rng() - 0.5) * 25);
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bCtx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }
  drawGrainNoise(cCtx, size, rng, 150, 1, 4, 0.08, 0.06);

  return {
    map: configureTexture(colorCanvas, true),
    bumpMap: configureTexture(bumpCanvas, false)
  };
}

/**
 * Return cached seamless procedural albedo + bump maps for a surface kind.
 * Maps are tinted with neutral bright bases so Three.js `material.color`
 * controls biome, tier, and wood/stone palette cleanly.
 */
export function getSurfaceTextures(kind: ProceduralSurfaceKind): TexturePair {
  const existing = texturePairCache.get(kind);
  if (existing) return existing;

  const size = 128;
  let pair: TexturePair;
  switch (kind) {
    case "grass":
      pair = buildGrassPair(size);
      break;
    case "dirt":
    case "path":
      pair = buildDirtOrSandPair(size, kind === "path" ? 202 : 201, false);
      break;
    case "sand":
      pair = buildDirtOrSandPair(size, 205, true);
      break;
    case "cobble":
      pair = buildStoneOrCobblePair(size, 211, true);
      break;
    case "stone":
      pair = buildStoneOrCobblePair(size, 212, false);
      break;
    case "water":
      pair = buildWaterPair(size);
      break;
    case "roof_tile":
      pair = buildRoofPair(size, 401, "tile");
      break;
    case "roof_slate":
      pair = buildRoofPair(size, 402, "slate");
      break;
    case "roof_thatch":
      pair = buildRoofPair(size, 403, "thatch");
      break;
    case "bark":
      pair = buildWoodOrBarkPair(size, 501, true);
      break;
    case "wood":
      pair = buildWoodOrBarkPair(size, 502, false);
      break;
    case "ashlar":
      pair = buildAshlarPair(size);
      break;
    case "plaster":
    case "foliage":
    default:
      pair = buildDirtOrSandPair(size, kind === "foliage" ? 601 : 602, false);
      break;
  }

  texturePairCache.set(kind, pair);
  return pair;
}

/** Soft radial disc texture for grounded character contact shadows. */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTexture) return contactShadowTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(18, 22, 16, 0.48)");
  grad.addColorStop(0.55, "rgba(18, 22, 16, 0.2)");
  grad.addColorStop(1, "rgba(18, 22, 16, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  contactShadowTexture = new THREE.CanvasTexture(canvas);
  return contactShadowTexture;
}

/** Soft translucent puff texture for campfire/chimney smoke sprites. */
export function getSmokeTexture(): THREE.CanvasTexture {
  if (smokeTexture) return smokeTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(235, 232, 226, 0.55)");
  grad.addColorStop(0.5, "rgba(210, 206, 200, 0.25)");
  grad.addColorStop(1, "rgba(200, 198, 192, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  smokeTexture = new THREE.CanvasTexture(canvas);
  return smokeTexture;
}

/**
 * Lightweight gradient sky dome shader material (zenith -> horizon -> ground haze)
 * that replaces a flat solid background color.
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x4f88c2) },
      horizonColor: { value: new THREE.Color(0xcce2f2) },
      bottomColor: { value: new THREE.Color(0x8fa899) }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = position;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(h, 0.55))
          : mix(horizonColor, bottomColor, pow(-h, 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}
