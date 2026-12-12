import Flocker from "./flocker";
import Predator from "./predator";
import { MusicPlayer } from "./music";
import jDBSCAN from "./jDBScan";
import p5 from "p5";
import { start as startAudio } from "tone";
import { paintPond, randomSource } from "./pond";

const guided = document.documentElement.classList.contains("guided");
const $ = (id) => document.getElementById(id);
export const UI = {
  volume: $("volume"),
  cadence: $("cadence"),
  population: $("population"),
};
export const options = { showClusters: false, showOrbs: true };
export const flock = [];
export let clusters = [];
const obstacles = [];
const player = new MusicPlayer();
let running = guided,
  mode = guided ? "NONE" : "BROWSER",
  loading = false;
let timeout;
function notice(text) {
  clearTimeout(timeout);
  $("message").textContent = text;
  timeout = setTimeout(() => ($("message").textContent = ""), 4500);
}

function updatePlayback() {
  $("verse").hidden = !running && !guided;
  $("listen").hidden = !guided || mode !== "NONE" || !running || loading;
  document.documentElement.classList.toggle("paused", !running && guided);
  $("play").disabled = loading;
  $("play").classList.toggle("running", running);
  $("play").querySelector("span").textContent = loading
    ? "Loading…"
    : running
    ? "Pause"
    : mode === "NONE"
    ? "Play"
    : "Play music";
  document.querySelectorAll("[data-mode]").forEach((el) => {
    el.disabled = loading;
    el.setAttribute("aria-pressed", el.dataset.mode === mode);
  });
}
async function play(nextMode) {
  if (loading) return;
  loading = true;
  player.stopAll();
  const previous = running;
  if (!guided) running = false;
  updatePlayback();
  try {
    await player.switchMode(nextMode);
    mode = nextMode;
    running = true;
  } catch (error) {
    running = previous;
    notice(error.message);
  } finally {
    loading = false;
    updatePlayback();
  }
}
// A blocked AudioContext can stay suspended indefinitely. Never wait for it
// before starting the pond or advancing the verse.
function startGuidedAudio(canvas) {
  let pending = true;
  const enable = () => {
    if (running && !loading && mode === "NONE") play("BROWSER");
  };
  $("listen").prepend(
    document.querySelector('label[for="volume"] svg').cloneNode(true)
  );
  $("listen").onclick = enable;
  const cancel = () => {
    pending = false;
  };
  document.addEventListener("click", cancel, { capture: true, once: true });
  document.addEventListener("keydown", cancel, { once: true });
  startAudio()
    .then(() => {
      if (pending) enable();
    })
    .catch(() => {}); // The explicit sound button remains available.
  canvas.addEventListener(
    "click",
    () => {
      if (document.documentElement.classList.contains("opening")) enable();
    },
    { once: true }
  );
}
function toggle() {
  if (loading) return;
  if (running) {
    running = false;
    player.stopAll();
    updatePlayback();
  } else play(mode);
}
function recluster() {
  if (!flock.length) {
    clusters = [];
    return;
  }
  const scanner = jDBSCAN()
    .eps(60)
    .minPts(4)
    .distance("EUCLIDEAN")
    .data(flock.map((b) => ({ x: b.position.x, y: b.position.y })));
  scanner().forEach((c, i) => flock[i].setCluster(c));
  clusters = scanner.getClusters();
}
function wireControls() {
  for (const input of Object.values(UI)) {
    const update = () => {
      input.style.setProperty("--value", (input.value / input.max) * 100 + "%");
      document.querySelector('output[for="' + input.id + '"]').value =
        input.value + (input === UI.volume ? "%" : "");
    };
    update();
    input.addEventListener("input", update);
  }
  $("play").onclick = toggle;
  updatePlayback();
  document.querySelectorAll("[data-mode]").forEach(
    (el) =>
      (el.onclick = () => {
        if (running) play(el.dataset.mode);
        else {
          mode = el.dataset.mode;
          updatePlayback();
        }
      })
  );
  $("clusters").onchange = (e) => (options.showClusters = e.target.checked);
  $("orbs").onchange = (e) => (options.showOrbs = e.target.checked);
  const fold = (closed) => {
    $("fold").setAttribute("aria-expanded", !closed);
    $("controls").hidden = closed;
  };
  const compact = matchMedia("(max-width:820px),(max-height:670px)");
  fold(guided || compact.matches);
  compact.onchange = (e) => fold(guided || e.matches);
  $("fold").onclick = () => fold(!$("controls").hidden);
  const dialog = document.querySelector("dialog");
  $("info").onclick = () => dialog.showModal();
  $("expand").hidden = !document.fullscreenEnabled;
  $("expand").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notice("Fullscreen is unavailable here.");
    }
  };
  document.onfullscreenchange = () =>
    $("expand").setAttribute(
      "aria-label",
      document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen"
    );
  document.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || dialog.open) return;
    switch (e.key.toLowerCase()) {
      case "p":
        toggle();
        break;
      case "c":
        recluster();
        break;
      case "x":
        player.stopAll();
        break;
    }
  });
}

new p5((p) => {
  let tick = 0,
    fishCount = 0,
    hover;
  const rand = randomSource(723);
  function addFish() {
    // Stagger three schools along elliptical arcs for the opening composition.
    const group = fishCount % 10;
    let x, y, a;
    for (let attempt = 0; attempt < 60; attempt++) {
      const [cx, cy, rx, ry, start, sweep] =
        group < 6
          ? [0.59, 0.52, 0.245, 0.34, -3.7, 3.55]
          : group < 9
          ? [0.65, 0.5, 0.24, 0.32, 0.08, 2.45]
          : [0.96, 0.24, 0.26, 0.31, 1.58, 1.25];
      a = start + sweep * rand();
      const spread = (rand() + rand() - 1) * 0.16;
      x = (cx + Math.cos(a) * (rx + spread)) * p.width;
      y = (cy + Math.sin(a) * (ry + spread)) * p.height;
      if (p.width <= 820) x = (x - p.width * 0.2) * 1.18;
      const gap =
        Math.min(46, Math.sqrt((p.width * p.height) / 740)) *
        (1 - attempt / 85);
      if (
        flock.every((b) => b.getDistanceFrom(x, y) > gap) &&
        obstacles.every((o) => Math.hypot(x - o.x, y - o.y) > o.r + gap * 0.55)
      )
        break;
    }
    x = p.constrain(x, 12, p.width - 12);
    y = p.constrain(y, 12, p.height - 12);
    const fish = new Flocker(x, y, p.random(2.7, 3.3), p, player);
    fish.velocity.setHeading(a + Math.PI / 2 + (rand() - 0.5) * 0.85);
    flock.push(fish);
    fishCount++;
  }
  function syncPopulation() {
    while (fishCount < UI.population.value) addFish();
    while (fishCount > UI.population.value) {
      flock.splice(
        flock.findLastIndex((b) => b instanceof Flocker),
        1
      );
      fishCount--;
    }
    recluster();
  }
  function repaint() {
    paintPond(p, obstacles, guided);
    $("clear").disabled = !obstacles.length;
  }
  function predators() {
    const n = flock.length - fishCount;
    $("count").value = n;
    $("minus").disabled = n === 0;
    recluster();
  }
  p.setup = () => {
    p.pixelDensity(Math.min(devicePixelRatio, 2));
    const pond = document.createElement("canvas");
    pond.id = "pond";
    document.body.prepend(pond);
    const leaves = document.createElement("canvas");
    leaves.id = "leaves";
    document.body.append(leaves);
    const canvas = p.createCanvas(p.windowWidth, p.windowHeight).elt;
    canvas.setAttribute("aria-label", "Koi pond. Click to place a lily pad.");
    wireControls();
    if (guided) startGuidedAudio(canvas);
    const pads = guided
      ? [
          [0.15, 0.19, 2.4],
          [0.83, 0.73, 1.1],
          [0.22, 0.87, 3.6],
        ]
      : [
          [0.38, 0.28, 2.4],
          [0.83, 0.64, 1.1],
          [0.36, 0.78, 3.6],
        ];
    for (const [x, y, seed] of pads) {
      obstacles.push({
        x: p.width * x,
        y: p.height * y,
        r: Math.min(54, p.width * 0.061),
        seed,
      });
    }
    repaint();
    if (guided) {
      for (let i = 0; i < 12; i++) addFish();
      recluster();
    } else syncPopulation();
    UI.population.oninput = syncPopulation;
    $("plus").onclick = () => {
      flock.push(
        new Predator(
          p.random(p.width),
          p.random(p.height),
          p.random(4.7, 5.3),
          p
        )
      );
      predators();
    };
    $("minus").onclick = () => {
      const i = flock.findIndex((b) => b instanceof Predator);
      if (i >= 0) flock.splice(i, 1);
      predators();
    };
    $("clear").onclick = () => {
      obstacles.length = 0;
      repaint();
    };
    canvas.onpointermove = (e) =>
      (hover = e.pointerType === "mouse" ? [e.clientX, e.clientY] : null);
    canvas.onpointerleave = () => (hover = null);
    canvas.onclick = (e) => {
      const x = e.clientX,
        y = e.clientY;
      for (const b of flock) if (b instanceof Predator) b.setWaypoint(x, y);
      obstacles.push({
        x,
        y,
        r: Math.min(52, p.width * 0.065),
        seed: 4 + rand() * 6.28,
      });
      repaint();
    };
  };
  p.windowResized = () => {
    const sx = p.windowWidth / p.width,
      sy = p.windowHeight / p.height;
    for (const obj of [...obstacles, ...flock.map((b) => b.position)]) {
      obj.x *= sx;
      obj.y *= sy;
    }
    for (const o of obstacles) o.r = Math.min(54, p.windowWidth * 0.061);
    p.resizeCanvas(p.windowWidth, p.windowHeight);
    repaint();
    recluster();
  };
  // Keep the opening verse and crescendo independent of display frame rate.
  const verse = document
    .querySelector("dialog p")
    .innerText.match(/[^.?]+[.?]/g);
  let elapsed = 0;
  let line = -1;
  function introduction() {
    const duration = guided ? 15000 : 12000;
    if (elapsed >= duration) return;
    elapsed += Math.min(p.deltaTime, 150);
    player.fade = Math.min(1, elapsed / 12000);
    const next = Math.floor(elapsed / 3000);
    if (next !== line) {
      line = next;
      if (!guided) {
        $("verse").textContent = verse[line]?.trim() || "";
      } else if (verse[line]) {
        const row = document.createElement("div");
        row.textContent = verse[line].trim();
        $("verse").append(row);
      } else if (elapsed >= duration) {
        document.documentElement.classList.remove("opening");
        $("verse").replaceChildren();
      } else {
        $("verse").classList.add("ending");
      }
    }
  }
  p.draw = () => {
    p.clear();
    let heading = 0;
    if (running) {
      tick++;
      introduction();
      if (guided && tick % 10 === 0 && fishCount < UI.population.value)
        addFish();
    }
    for (const b of flock) {
      if (running) {
        b.fly(flock, obstacles);
        b.iterate(tick);
        if (b instanceof Flocker) b.playMusic(tick);
      }
      b.draw(tick);
      heading += p.degrees(b.velocity.heading());
    }
    heading /= flock.length || 1;
    if (running && tick % 10 === 0) recluster();
    if (running && tick % 60 === 0 && flock.length)
      player.processFlockMovement(heading);
    if (running && tick % 5 === 0) {
      const [pointer, key] = document.querySelectorAll("#dial i");
      pointer.style.transform = "rotate(" + heading + "deg)";
      key.style.transform = "rotate(" + player.getCurrentCirclePos() + "deg)";
      document.querySelector("#key span").textContent =
        player.currentKey + " Major";
    }
    if (hover && !document.documentElement.classList.contains("opening")) {
      p.noFill();
      p.stroke(78, 98, 67, 90);
      p.strokeWeight(1);
      p.circle(...hover, Math.min(104, p.width * 0.13));
    }
  };
});
