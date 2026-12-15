import { pondFrame } from "./plane.mjs";
import { makeWater } from "./water";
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
const player = new MusicPlayer({ guided });
let running = guided,
  mode = "BROWSER",
  loading = false;
let timeout;
let water;
let lastOutput = "BROWSER";
function notice(text) {
  clearTimeout(timeout);
  $("message").textContent = text;
  timeout = setTimeout(() => ($("message").textContent = ""), 4500);
}

function updatePlayback() {
  $("verse").hidden = !running && !guided;
  const muted = mode === "NONE";
  if (!muted) lastOutput = mode;
  $("sound").classList.toggle("muted", muted);
  $("sound").disabled = loading;
  $("sound").title = muted ? "Unmute" : "Mute";
  $("sound").setAttribute("aria-label", $("sound").title);
  document.documentElement.classList.toggle("paused", !running && guided);
  $("play").disabled = loading;
  $("play").title = running ? "Pause" : "Play";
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
function awaitingAudio() {
  return (
    guided &&
    running &&
    !loading &&
    mode === "BROWSER" &&
    player.mode !== "BROWSER"
  );
}

// A blocked resume() may stay pending until the first user gesture.
// Keep the poem running and respect any subsequent choice of Off or MIDI.
function startGuidedAudio() {
  // Fetch and decode samples even while the browser waits for user activation.
  player.prepareInstruments().catch((error) => notice(error.message));
  const enable = () => {
    if (awaitingAudio()) play("BROWSER");
  };
  startAudio().then(enable, () => {
    // A user gesture can resume audio if autoplay was rejected.
  });
  // Resume synchronously within a gesture, without overriding playback controls.
  function unlock(event) {
    if (event.target.closest("[data-mode], #play, #sound") || event.key === "p")
      return;
    enable();
  }
  document.addEventListener("pointerdown", unlock, true);
  document.addEventListener("click", unlock, true);
  document.addEventListener(
    "keydown",
    (event) => {
      if (!event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey)
        unlock(event);
    },
    true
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
function wireGuidedControls(fold) {
  $("fold").title = "Controls";
  $("sound").onclick = () => {
    const next = mode === "NONE" ? lastOutput : "NONE";
    document.querySelector('[data-mode="' + next + '"]').click();
  };
  const light = $("light"),
    hour = $("hour");
  const showLight = (open) => {
    light.hidden = !open;
    $("clock").setAttribute("aria-expanded", open);
  };
  $("clock").onclick = () => showLight(light.hidden);
  function setHour(minutes) {
    hour.value = minutes;
    const date = new Date(2000, 0, 1, 0, Number(hour.value));
    const label = date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    $("clock").querySelector("time").textContent = label;
    $("clock").setAttribute("aria-label", "Change time of day, " + label);
    hour.setAttribute("aria-valuetext", label);
    const sun = Math.cos(((hour.value / 60 - 12) * Math.PI) / 12);
    document.body.style.setProperty(
      "--daylight",
      0.56 + 0.44 * Math.min(1, Math.max(0, (sun + 0.3) * 2))
    );
  }
  hour.oninput = () => setHour(hour.value);
  $("now").onclick = () => {
    const date = new Date();
    setHour(date.getHours() * 60 + date.getMinutes());
  };
  light.querySelectorAll("[data-hour]").forEach((button) => {
    button.onclick = () => setHour(button.dataset.hour * 60);
  });
  setHour(hour.value);
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest("#clock,#light")) showLight(false);
    if (!e.target.closest("#panel")) fold(true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!light.hidden) $("clock").focus();
    if (!$("controls").hidden) $("fold").focus();
    showLight(false);
    fold(true);
  });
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
  if (guided) wireGuidedControls(fold);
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

const view = new URLSearchParams(location.search).get("version")?.toLowerCase();
const rocks = view === "2d";
function rockRadius(width, seed) {
  return Math.min(78, width * 0.094) * (0.81 + 0.22 * Math.sin(seed * 4));
}
if (rocks) {
  $("hour").value = 12 * 60;
  $("clear-label").textContent = "Clear rocks";
  $("obstacle-name").textContent = "rocks";
  $("hint-object").textContent = "Click water to add a rock";
}
if (view === "3d") {
  import("./scene").then(
    ({ makeScene }) => new p5((p) => sketch(p, makeScene)),
    () => new p5(sketch)
  );
} else new p5(sketch);

function sketch(p, makeScene) {
  function world(x, y) {
    return water?.world?.(x, y) ?? { x, y };
  }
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
    if (!water?.world) paintPond(p, obstacles, guided);
    water?.refreshPads?.();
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
    if (guided) {
      const surface = document.createElement("canvas");
      surface.id = "surface";
      surface.setAttribute("aria-hidden", "true");
      pond.after(surface);
    }
    const leaves = document.createElement("canvas");
    leaves.id = "leaves";
    document.body.append(leaves);
    const canvas = p.createCanvas(p.windowWidth, p.windowHeight).elt;
    canvas.setAttribute(
      "aria-label",
      "Koi pond. Click to place a " + (rocks ? "rock" : "lily pad") + "."
    );
    if (guided) {
      const surface = $("surface");
      if (makeScene && surface.getContext("webgl2", { antialias: true })) {
        water = makeScene(surface, canvas, leaves, p, obstacles, flock);
      } else {
        const overhead = view === "2d" || view === "3d";
        if (view === "3d")
          notice("3D requires WebGL 2. Showing the overhead pond.");
        if (overhead) document.body.style.setProperty("--cursor-ratio", 1);
        p.pondFrame = overhead
          ? () => ({ scale: 1, shear: 0, depth: 1 })
          : (x, y) => pondFrame(x, y, p.width, p.height);
        water = makeWater(surface, canvas, leaves, overhead, rocks);
      }
      UI.population.value = Math.min(
        84,
        Math.max(32, Math.round((p.width * p.height) / 18000))
      );
    }
    wireControls();
    if (guided) startGuidedAudio();
    const pads = guided
      ? [
          [0.095, p.width < 700 ? 0.235 : 0.37, 2.4],
          [0.87, p.width < 700 ? 0.78 : 0.71, 1.1],
          [0.25, 0.82, 3.6],
        ]
      : [
          [0.38, 0.28, 2.4],
          [0.83, 0.64, 1.1],
          [0.36, 0.78, 3.6],
        ];
    for (const [x, y, seed] of pads) {
      obstacles.push({
        ...world(p.width * x, p.height * y),
        rock: rocks,
        r: rocks ? rockRadius(p.width, seed) : Math.min(54, p.width * 0.061),
        seed,
      });
    }
    repaint();
    if (guided) {
      for (let i = 0; i < 16; i++) addFish();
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
    let start,
      last,
      dragged = false;
    const cursor = document.createElement("div");
    cursor.id = "ripple-cursor";
    if (guided) {
      cursor.hidden = true;
      document.body.append(cursor);
      canvas.onpointerdown = (e) => {
        if (!e.isPrimary) return;
        start = last = [e.clientX, e.clientY];
        dragged = false;
        canvas.setPointerCapture(e.pointerId);
        cursor.classList.add("pressed");
        water?.drop(...start, 2.8);
      };
      canvas.onpointerup = canvas.onpointercancel = () => {
        start = null;
        cursor.classList.remove("pressed");
      };
    }
    canvas.onpointermove = (e) => {
      if (!e.isPrimary) return;
      const x = e.clientX,
        y = e.clientY;
      if (start && Math.hypot(x - start[0], y - start[1]) > 7) dragged = true;
      if (guided) {
        cursor.hidden = e.pointerType !== "mouse";
        cursor.style.transform = "translate(" + x + "px," + y + "px)";
        if (start && last) {
          const steps = Math.min(
            16,
            Math.ceil(Math.hypot(x - last[0], y - last[1]) / 9)
          );
          for (let i = 1; i <= steps; i++) {
            water?.drop(
              last[0] + ((x - last[0]) * i) / steps,
              last[1] + ((y - last[1]) * i) / steps,
              0.7
            );
          }
        } else water?.drop(x, y, 0.105);
        last = [x, y];
      }
      hover = e.pointerType === "mouse" ? [x, y] : null;
    };
    canvas.onpointerleave = () => {
      hover = null;
      cursor.hidden = true;
    };
    canvas.onclick = (e) => {
      if (dragged) return;
      const { x, y } = world(e.clientX, e.clientY);
      for (const b of flock) if (b instanceof Predator) b.setWaypoint(x, y);
      const seed = 4 + rand() * 6.28;
      const r = rocks
        ? rockRadius(p.width, seed)
        : Math.min(52, p.width * 0.065);
      if (rocks) {
        // Displace water around the exposed perimeter of the stone.
        for (let i = 0; i < 20; i++) {
          const a = (i * Math.PI) / 10;
          water.drop(x + r * Math.cos(a), y + r * Math.sin(a), 0.94);
        }
      }
      obstacles.push({
        x,
        y,
        rock: rocks,
        r,
        seed,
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
    for (const o of obstacles)
      o.r = rocks
        ? rockRadius(p.windowWidth, o.seed)
        : Math.min(54, p.windowWidth * 0.061);
    water?.resize();
    p.resizeCanvas(p.windowWidth, p.windowHeight);
    repaint();
    recluster();
  };
  // Keep the opening verse and crescendo independent of display frame rate.
  const verse = document
    .querySelector("dialog p")
    .innerText.match(/[^.?]+[.?]/g);
  const lineMs = 3000;
  const crescendoMs = verse.length * lineMs;
  let elapsed = 0;
  let line = -1;
  function introduction() {
    const duration = crescendoMs + (guided ? lineMs : 0);
    const step = Math.min(p.deltaTime, 150);
    if (guided) player.advanceCrescendo(elapsed, crescendoMs, step);
    if (elapsed >= duration) return;
    elapsed = Math.min(duration, elapsed + step);
    if (!guided) player.fade = elapsed / crescendoMs;
    const next = Math.floor(elapsed / lineMs);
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
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let hour = Number($("hour").value) / 60;
  p.draw = () => {
    p.clear();
    const targetHour = Number($("hour").value) / 60;
    const hourDelta = ((targetHour - hour + 36) % 24) - 12;
    const ease =
      reducedMotion.matches || !running || Math.abs(hourDelta) < 0.01
        ? 1
        : 1 - Math.exp(-p.deltaTime / 240);
    hour = (hour + hourDelta * ease + 24) % 24;
    const seconds = running ? Math.min(p.deltaTime, 95) / 1000 : 0;
    let heading = 0;
    if (running) {
      tick++;
      introduction();
      if (guided && tick % 10 === 0 && fishCount < UI.population.value)
        addFish();
    }
    const opening =
      guided && document.documentElement.classList.contains("opening");
    const verseCenter =
      p.width < 700
        ? p.width * 0.5
        : Math.min(p.width - 550, p.width * 0.5) + 200;
    for (const b of flock) {
      if (running) {
        b.fly(flock, obstacles);
        b.iterate(tick);
        if (b instanceof Flocker) {
          const wasPlaying = b.playingMusic;
          b.playMusic(tick);
          if (!wasPlaying && b.playingMusic && options.showOrbs) {
            if (water?.world) water.splash(b.position.x, b.position.y, 0.85);
            else water?.drop(b.position.x, b.position.y, 0.85);
          }
        }
      }
      if (opening) {
        const dx = (b.position.x - verseCenter) / 330;
        const dy = (b.position.y - (p.height / 3 + 90)) / 160;
        b.verseOpacity = 0.12 + 0.88 * Math.min(1, dx * dx + dy * dy);
      } else {
        b.verseOpacity = Math.min(1, (b.verseOpacity ?? 1) + seconds * 0.6);
      }
      b.draw(seconds);
      heading += p.degrees(b.velocity.heading());
    }
    water?.render(seconds, hour);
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
    if (hover && !guided) {
      p.noFill();
      p.stroke(78, 98, 67, 90);
      p.strokeWeight(1);
      p.circle(...hover, Math.min(104, p.width * 0.13));
    }
  };
}
