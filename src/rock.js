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
  // Rounded cobbles, tapered slate, blocky granite and veined schist.
  const kind = Math.floor(seed * 4) % 4;
  const aspect = [0.88, 0.56, 0.77, 0.66][kind] + 0.11 * random();
  const taper = [0.06, 0.31, 0.12, -0.19][kind];
  const corners = [2, 0.96, 0.22, 1.5][kind];
  const warmth = [6, -9, 13, -3][kind] + random() * 10 - 5;
  const tone = [4, -14, -5, -10][kind] + random() * 14 - 7;
  const grainScale = [0.48, 0.23, 1, 0.54][kind];
  const offset = random() * 12;
  const heights = new Float32Array(size * size);
  const radius = size * 0.425;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i - size / 2) / radius,
        y = (j - size / 2) / radius;
      const u = x * c + y * s,
        v = (y * c - x * s) / (aspect * (1 + taper * u));
      const d = Math.sqrt(
        u * u * u * u + v * v * v * v + corners * u * u * v * v
      );
      const rough =
        0.36 * noise(x * 2, y * 2) +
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
      const u = (i - size / 2) * c + (j - size / 2) * s;
      const v = (j - size / 2) * c - (i - size / 2) * s;
      const mottling = noise(u * 0.028, v * 0.028);
      // Trace broken mineral seams through warped, uneven layers.
      const warp = noise(u * 0.015 + offset, v * 0.021) * 28 + mottling * 9;
      const strata = noise(u * 0.012 + offset, (v + warp) * 0.055);
      const seam = strata + 0.09 * noise(i * 0.13, j * 0.13);
      const patches = smooth(
        clamp(0.4 + 2 * noise(u * 0.035, v * 0.018 + offset))
      );
      const quartz = patches * clamp(1 - Math.abs(seam) * 17);
      const fleck = random();
      const texture =
        26 * mottling +
        grainScale *
          (30 * noise(i * 0.19, j * 0.19) +
            18 * (fleck - 0.5) +
            (fleck > 0.98 ? 38 : 0)) +
        (kind === 1 ? 19 * strata : quartz * (kind === 3 ? 30 : 12));
      const value =
        (61 + tone + 79 * light + texture + 18 * h) * (1 - 0.23 * wet) +
        wet * light ** 8 * 32;
      // Cool reflected light wraps around the damp sides.
      const warm = warmth * (1 - wet);
      image.data.set(
        [
          value + warm - 8 - wet * 16,
          value + 7 + wet * 12,
          value - warm + wet * 20,
          255 * smooth(clamp(h * 3.6)),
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
