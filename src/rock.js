// Bake each river stone once. Its height field controls the silhouette,
// mineral grain, surface lighting and the wet band at the waterline.
const stones = new WeakMap();
const size = 224;
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (t) => t * t * (3 - 2 * t);

function carve(seed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  let state = Math.floor(seed * 1e7);
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const grain = Float32Array.from({ length: 65536 }, () => random() - 0.5);
  function noise(x, y) {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const u = smooth(x - ix),
      v = smooth(y - iy);
    const k = (iy * 256 + ix) & 65535;
    return (
      (1 - v) * ((1 - u) * grain[k] + u * grain[(k + 1) & 65535]) +
      v * ((1 - u) * grain[(k + 256) & 65535] + u * grain[(k + 257) & 65535])
    );
  }
  const angle = random() * Math.PI,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const aspect = 0.65 + 0.25 * random(),
    warm = random() * 30 - 15,
    tone = random() * 42 - 22;
  const heights = new Float32Array(size * size);
  const radius = size * 0.425;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i - size / 2) / radius,
        y = (j - size / 2) / radius;
      const u = x * c + y * s,
        v = (y * c - x * s) / aspect;
      const d = Math.sqrt(u * u * u * u + v * v * v * v + 1.12 * u * u * v * v);
      const rough =
        0.46 * noise(x * 2, y * 2) +
        0.15 * noise(x * 5, y * 5) +
        0.047 * noise(x * 13, y * 13) +
        0.015 * noise(x * 36, y * 36);
      heights[j * size + i] = Math.sqrt(Math.max(0, 1 - d + rough));
    }
  for (let j = 1; j < size - 1; j++)
    for (let i = 1; i < size - 1; i++) {
      const k = j * size + i,
        h = heights[k];
      if (!h) continue;
      const dx = (heights[k + 1] - heights[k - 1]) * radius * 0.31;
      const dy = (heights[k + size] - heights[k - size]) * radius * 0.31;
      const light = clamp(
        (0.72 + 0.35 * dx + 0.59 * dy) / Math.hypot(dx, dy, 1)
      );
      const wet = 1 - smooth(clamp((h - 0.32) * 6));
      const seam = Math.abs(
        (i * c + j * s) * 0.053 +
          noise(i * 0.04, j * 0.04) * 0.54 +
          noise(i * 0.13, j * 0.13) * 0.13
      );
      const quartz = clamp(1 - Math.abs(seam - 4.5) * 13);
      const fleck = random();
      const texture =
        27 * noise(i * 0.055, j * 0.055) +
        32 * noise(i * 0.19, j * 0.19) +
        19 * (fleck - 0.5) +
        (fleck > 0.982 ? 45 : 0) +
        quartz * 42;
      const value =
        (65 + tone + 102 * light + texture + 24 * h) * (1 - 0.35 * wet) +
        wet * light ** 8 * 64;
      image.data.set(
        [
          value + warm,
          value + 1 + wet * 10,
          value - warm - 4 + wet * 14,
          255 * clamp(h * 6),
        ],
        4 * k
      );
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function drawRock(ctx, rock) {
  if (!stones.has(rock)) stones.set(rock, carve(rock.seed));
  const edge = rock.r / 0.425;
  ctx.drawImage(
    stones.get(rock),
    rock.x - edge / 2,
    rock.y - edge / 2,
    edge,
    edge
  );
}
