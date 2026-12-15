import { drawRock } from "./rock";
import { toPlane } from "./plane.mjs";

// Draw in local coordinates, with the nose pointing along the positive x axis.
const body = new Path2D(
  "M22 0 C21 -8 6 -9 -5 -6 Q-14 -3 -25 -1 L-25 1 Q-14 3 -5 6 C6 9 21 8 22 0"
);
const fin = new Path2D(
  "M10 4 Q5 16 -4 14 Q-6 10 3 5 M-8 3 Q-11 8 -17 7 L-13 3"
);
const tail = new Path2D(
  "M1 -1 C-6 -2 -10 -8 -21 -7 Q-15 -5 -13 0 Q-16 5 -21 7 C-10 8 -6 2 1 1"
);
const red = "#e3481c",
  ink = "#282a27",
  gold = "#ed8928",
  pearl = "#fffdf2";
const coats = [
  [red, red],
  [pearl, red],
  [ink, ink],
  [red, ink],
  [pearl, ink],
  [gold, red],
  [pearl, red],
  [red, red],
  [pearl, red],
  [ink, red],
];
const clusterColors = [
  "#a8a193",
  "#db4026",
  "#367983",
  "#e59b12",
  "#71549d",
  "#65903a",
  "#c65486",
  "#3760ae",
];

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFish(fish, predator, clusters, orbs, seconds) {
  const { p, position, velocity, pattern } = fish;
  // Ease through the shortest turn, including across the -π/π boundary.
  // Keep the simulation heading untouched for flocking and pitch changes.
  const submerged = p.canvas.classList.contains("submerged");
  const frame = p.pondFrame?.(position.x, position.y);
  const local = frame ? toPlane(frame, velocity) : velocity;
  const target = Math.atan2(local.y, local.x);
  fish.drawHeading ??= target;
  const delta = target - fish.drawHeading;
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
  const maxTurn = seconds * 5;
  const eased = turn * (1 - Math.exp(-seconds / 0.13));
  fish.drawHeading += Math.max(-maxTurn, Math.min(maxTurn, eased));
  fish.tailPhase ??= pattern;
  fish.tailPhase += seconds * (3.1 + (pattern % 11) * 0.08);

  const ctx = p.drawingContext;
  const [base, spot] = predator
    ? ["#771d21", ink]
    : clusters
    ? Array(2).fill(
        clusterColors[fish.cluster ? ((fish.cluster - 1) % 7) + 1 : 0]
      )
    : coats[pattern % coats.length];
  if (p.modelFish) {
    p.modelFish(fish, base, spot, predator, orbs);
    return;
  }
  ctx.save();
  ctx.translate(position.x, position.y);
  if (frame) ctx.transform(frame.scale, 0, frame.shear, frame.depth, 0, 0);
  const opacity = fish.verseOpacity ?? 1;
  ctx.globalAlpha = opacity;
  if (orbs && !predator) {
    fish.orbOpacity = p.lerp(
      fish.orbOpacity || 0,
      fish.playingMusic ? 1 : 0,
      0.09
    );
    if (fish.orbOpacity > 0.015) {
      ctx.globalAlpha = fish.orbOpacity * opacity;
      const r = 30 + fish.getNeighbors() / 2;
      if (fish.musicPlayer?.guided) {
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
        glow.addColorStop(0, "#ffeda9af");
        glow.addColorStop(1, "#ffd37f00");
        dot(ctx, 0, 0, r * 1.5, glow);
      } else {
        dot(ctx, 0, 0, r, "#ffffff96");
        ctx.strokeStyle = "#cd924c";
        ctx.lineWidth = 1;
        ctx.stroke();
        dot(ctx, 0, 0, r * 0.82, "#ffffff75");
      }
      ctx.globalAlpha = opacity;
    }
  }
  const size =
    (frame ? 1.16 : 1) *
    Math.min(1, Math.max(0.5, Math.sqrt((p.width * p.height) / 1200000))) *
    (predator ? 1.95 : 0.65 + (pattern % 17) * 0.025);
  ctx.save();
  ctx.translate(5 * size, (frame ? 15 : 10) * size);
  ctx.rotate(fish.drawHeading);
  ctx.scale(size, size);
  ctx.fillStyle = submerged ? "#041d2766" : "#50482720";
  ctx.fill(body);
  ctx.restore();
  ctx.rotate(fish.drawHeading);
  ctx.scale(size, size);
  ctx.save();
  ctx.translate(-24, 0);
  ctx.rotate(0.16 * Math.sin(fish.tailPhase));
  ctx.fillStyle = base === pearl ? "#bea98b" : base;
  ctx.globalAlpha = 0.63 * opacity;
  ctx.fill(tail);
  ctx.restore();
  for (const side of [-1, 1]) {
    ctx.scale(1, side);
    ctx.globalAlpha = 0.55 * opacity;
    ctx.fillStyle = base === pearl ? "#ba9d7d" : base;
    ctx.fill(fin);
    ctx.globalAlpha = opacity;
  }
  ctx.fillStyle = base;
  ctx.fill(body);
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = "#71492e55";
  ctx.stroke(body);
  ctx.save();
  ctx.clip(body);
  for (let i = 0; i < 9; i++) {
    const x = 17 - i * 4.5,
      y = Math.sin(pattern * 12 + i * 4) * 5;
    dot(
      ctx,
      x,
      y,
      2 + ((pattern + i * 7) % 5),
      i === 5 && pattern % 3 === 0 ? ink : spot
    );
  }
  dot(ctx, 14, 0, 4, spot);
  if (pattern % 4 === 1) dot(ctx, 3, 4, 3, pearl);
  if (submerged) {
    const shade = ctx.createLinearGradient(0, -7, 0, 7);
    shade.addColorStop(0, "#fff2cc13");
    shade.addColorStop(0.35, "#fff7cf35");
    shade.addColorStop(0.58, "#ffd58200");
    shade.addColorStop(1, "#29161a85");
    ctx.fillStyle = shade;
    ctx.fill(body);
  }
  ctx.restore();
  ctx.strokeStyle = "#ffffff57";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(16, -2);
  ctx.quadraticCurveTo(6, -6, -14, -1);
  ctx.stroke();
  for (const side of [-1, 1])
    dot(ctx, 16, side * 4, 1.15, base === ink ? pearl : "#231b16");
  ctx.restore();
}

// Use a repeatable sequence so the paper and leaf details stay still between frames.
export function randomSource(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function rings(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.84);
  for (const [i, k] of [1, 1.09, 1.37, 1.46, 1.87].entries()) {
    ctx.beginPath();
    ctx.arc(0, 0, r * k, i * 1.3, i * 1.3 + (i % 2 ? 4.2 : 6.25));
    ctx.lineWidth = i === 0 ? 1.3 : 0.85;
    ctx.strokeStyle = "#70867342";
    ctx.stroke();
  }
  ctx.restore();
}
export function leaf(ctx, x, y, r, angle, light, rand, projected) {
  ctx.save();
  ctx.translate(x, y);
  if (!projected) ctx.scale(1, 0.87);
  ctx.rotate(angle);
  ctx.scale(r / 50, r / 50);
  const path = new Path2D();
  path.moveTo(3, 0);
  for (let a = 0.16; a < 6.15; a += 0.034) {
    const radius = 49 + Math.sin(a * 7) * 1.3 + rand() * 1.5;
    path.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  path.closePath();
  // Guided leaves store pigment and coverage. Lighting comes from the pond.
  const wash = projected
    ? ctx.createRadialGradient(0, 0, 0, 0, 0, 50)
    : ctx.createRadialGradient(-12, -15, 0, 2, 2, 60);
  wash.addColorStop(0, light ? "#b4b976" : "#81966a");
  wash.addColorStop(1, light ? "#83995f" : "#476c57");
  ctx.fillStyle = wash;
  if (!projected) {
    ctx.shadowColor = "#44543835";
    ctx.shadowOffsetY = 6;
    ctx.shadowOffsetX = 3;
    ctx.shadowBlur = 4;
  }
  ctx.fill(path);
  ctx.shadowColor = "transparent";
  ctx.clip(path);
  for (let i = 0; i < 17; i++) {
    ctx.rotate((Math.PI * 2) / 17);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(25, rand() * 6, 48, 0);
    for (let a = 15; a < 46; a += 6) {
      ctx.moveTo(a, 2);
      ctx.lineTo(a + 9, 2 + rand() * 7);
    }
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = "#f0eda960";
    ctx.stroke();
  }
  for (let i = 0; i < 480; i++)
    dot(
      ctx,
      rand() * 100 - 50,
      rand() * 100 - 50,
      rand() * 1.6,
      rand() > 0.5 ? "#dbd89942" : "#25472d21"
    );
  dot(ctx, 0, 0, 3, "#dad78d");
  ctx.restore();
}
function lotus(ctx, x, y, size, projected) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, projected ? size : size * 0.85);
  if (projected) {
    const shade = ctx.createRadialGradient(0, 2, 4, 0, 2, 26);
    shade.addColorStop(0, "#102527a0");
    shade.addColorStop(1, "#10252700");
    ctx.fillStyle = shade;
    ctx.fillRect(-26, -24, 52, 52);
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let j = 0; j < 11; j++) {
      ctx.rotate((Math.PI * 2) / 11);
      ctx.fillStyle = layer ? "#fffcdf" : "#fffdf6";
      ctx.strokeStyle = "#d8bc966e";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-9, -9, -5, -20, 0, -27);
      ctx.bezierCurveTo(5, -20, 9, -9, 0, 0);
      ctx.fill();
      ctx.stroke();
    }
    ctx.rotate(0.28);
    ctx.scale(0.71, 0.71);
  }
  dot(ctx, 0, 0, 14, "#e3a331");
  dot(ctx, 0, 0, 8, "#ffcf52");
  ctx.restore();
}
export function paintPond(p, obstacles, blue = false) {
  const ctx = document.getElementById("pond").getContext("2d");
  const { width: w, height: h } = p;
  const density = p.pixelDensity();
  ctx.canvas.width = w * density;
  ctx.canvas.height = h * density;
  ctx.canvas.style.width = w + "px";
  ctx.canvas.style.height = h + "px";
  ctx.scale(density, density);
  const rand = randomSource(342);
  if (!blue) {
    for (let i = 0; i < 95; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = rand() * 260 + 25;
      const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
      wash.addColorStop(0, i % 2 ? "#b1c7b32b" : "#ffffff85");
      wash.addColorStop(1, i % 2 ? "#b1c7b300" : "#ffffff00");
      dot(ctx, x, y, r, wash);
    }
    for (let i = 0; i < (w * h) / 1400; i++)
      dot(ctx, rand() * w, rand() * h, rand() ** 4 * 1.9 + 0.3, "#8566334d");
    rings(ctx, w * 0.54, h * 0.53, 52);
    rings(ctx, w * 0.92, h * 0.87, 83);
    rings(ctx, w * 0.27, h * 0.09, 45);
  }
  const leaves = document.getElementById("leaves").getContext("2d");
  leaves.canvas.width = w * density;
  leaves.canvas.height = h * density;
  leaves.canvas.style.width = w + "px";
  leaves.canvas.style.height = h + "px";
  leaves.scale(density, density);
  for (const obstacle of obstacles) {
    if (obstacle.rock) {
      drawRock(leaves, obstacle);
      continue;
    }
    const { x, y, seed, r } = obstacle;
    leaves.save();
    leaves.translate(x, y);
    if (blue) {
      const { scale, shear, depth } = p.pondFrame(x, y);
      leaves.transform(scale, 0, shear, depth, 0, 0);
    }
    leaf(leaves, 0, 0, r, seed, false, rand, blue);
    if (seed < 4) {
      leaf(leaves, r * 0.98, -r * 0.63, r * 0.63, seed + 3, true, rand, blue);
      leaf(leaves, r * 1.3, r * 0.33, r * 0.36, seed + 1, false, rand, blue);
      if (seed < 3) lotus(leaves, r * 0.57, -r * 0.12, r / 54, blue);
    }
    leaves.restore();
  }
}
