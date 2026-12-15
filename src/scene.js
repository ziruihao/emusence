import * as T from "three";
import { Waves } from "./waves.mjs";
import { fishSchool, garden } from "./models";
import { vertexShader, fragmentShader } from "./lake";

export function makeScene(canvas, fishCanvas, leaves, p, obstacles, flock) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    surface = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, 10, 20000);
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
  });
  const loader = new T.TextureLoader();
  function texture(file) {
    const map = loader.load(file + ".webp");
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return map;
  }
  const gravel = texture("gravel");
  gravel.colorSpace = T.SRGBColorSpace;
  gravel.anisotropy = 4;
  const bed = new T.Mesh(
    new T.PlaneGeometry(1, 1, 224, 192),
    new T.MeshPhongMaterial({
      map: gravel,
      displacementMap: gravel,
      displacementScale: 12,
      bumpMap: gravel,
      bumpScale: 0.32,
      color: 0xb2d4ca,
      specular: 0x040708,
    })
  );
  bed.rotation.x = -Math.PI / 2;
  bed.receiveShadow = true;
  scene.add(bed);
  const light = new T.DirectionalLight();
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 1;
  light.shadow.bias = -0.00015;
  const skyLight = new T.HemisphereLight(0xcceaff, 0x375b51, 1);
  scene.add(light, light.target, skyLight);
  const uniforms = {
    below: { value: target.texture },
    depths: { value: target.depthTexture },
    normals: { value: texture("normals") },
    sky: { value: texture("sky") },
    waves: { value: null },
    resolution: { value: new T.Vector2() },
    bounds: { value: new T.Vector2() },
    center: { value: new T.Vector2() },
    clipRange: { value: new T.Vector2(camera.near, camera.far) },
    sun: { value: new T.Vector3() },
    time: { value: 0 },
    day: { value: 1 },
    dusk: { value: 0 },
  };
  const water = new T.Mesh(
    new T.PlaneGeometry(1, 1, 120, 96),
    new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
  );
  water.rotation.x = -Math.PI / 2;
  surface.add(water);
  // Draw the dry parts of the plants over the refracting surface.
  const plants = new T.Group();
  scene.add(plants);
  light.layers.enable(1);
  skyLight.layers.enable(1);
  const rebuild = garden(plants, obstacles);
  function refreshPads() {
    rebuild();
  }
  const prune = fishSchool(scene, p, flock);
  fishCanvas.classList.add("submerged");
  leaves.hidden = true;
  const tilt = document.getElementById("tilt");
  tilt.parentElement.hidden = false;
  let tank, w, h, distance;
  const ray = new T.Raycaster(),
    point = new T.Vector3(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  function world(x, y) {
    ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, camera);
    ray.ray.intersectPlane(plane, point);
    return { x: point.x, y: point.z };
  }
  function setCamera() {
    const angle = T.MathUtils.degToRad(Number(tilt.value));
    camera.position.set(
      w / 2,
      distance * Math.cos(angle),
      h / 2 + distance * Math.sin(angle)
    );
    camera.lookAt(w / 2, 0, h / 2);
    camera.updateMatrixWorld();
    document.body.style.setProperty("--cursor-ratio", Math.cos(angle));
    tilt.style.setProperty("--value", (100 * tilt.value) / tilt.max + "%");
    tilt.previousElementSibling.textContent =
      "Camera tilt · " + tilt.value + "°";
  }
  tilt.oninput = setCamera;
  // Wrap just beyond the visible frustum, including the extra distance
  // to the swimming layer. Flocking stays in world coordinates.
  p.wrapFish = (fish) => {
    const v = fish.position;
    point.set(v.x, -60, v.y).project(camera);
    if (Math.abs(point.x) < 1.09 && Math.abs(point.y) < 1.11) return;
    const x = Math.abs(point.x) >= 1.09 ? -Math.sign(point.x) * 1.07 : point.x;
    const y = Math.abs(point.y) >= 1.11 ? -Math.sign(point.y) * 1.09 : point.y;
    ray.setFromCamera({ x, y }, camera);
    ray.ray.at((-60 - camera.position.y) / ray.ray.direction.y, point);
    v.set(point.x, point.z);
  };
  let budget = 1500000,
    slow = 0;
  function resolution() {
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(budget / (w * h)));
    renderer.setPixelRatio(scale);
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(uniforms.resolution.value);
    target.setSize(canvas.width, canvas.height);
  }
  function resize() {
    w = innerWidth;
    h = innerHeight;
    distance = (h * 0.5) / Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    setCamera();
    resolution();
    const width = 2 * w + 480,
      height = 2.9 * h + 720;
    uniforms.bounds.value.set(width, height);
    uniforms.center.value.set(w / 2, h / 2);
    for (const mesh of [water, bed]) {
      mesh.position.set(w / 2, mesh === bed ? -176 : 0, h / 2);
      mesh.scale.set(width, height, 1);
    }
    gravel.repeat.set(width / 940, height / 940);
    tank = new Waves(width, height, true);
    uniforms.waves.value?.dispose();
    const map = new T.DataTexture(tank.pixels, tank.w, tank.h, T.RGFormat);
    map.minFilter = map.magFilter = T.LinearFilter;
    uniforms.waves.value = map;
    light.target.position.set(w / 2, 0, h / 2);
    const extent = Math.max(w, h) * 1.35;
    Object.assign(light.shadow.camera, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      near: 1,
      far: extent * 5,
    });
    light.shadow.camera.updateProjectionMatrix();
  }
  resize();
  function splash(x, y, force) {
    tank.drop(x - w / 2 + tank.width / 2, y - h / 2 + tank.height / 2, force);
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function render(seconds, hour) {
    slow = seconds > 0.041 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 20 && canvas.width * canvas.height > 390000) {
      budget = canvas.width * canvas.height * 0.72;
      resolution();
      slow = 0;
    }
    prune();
    tank.advance(seconds);
    uniforms.waves.value.needsUpdate = true;
    if (!reduced.matches) uniforms.time.value += seconds;
    const altitude = Math.cos(((hour - 12) * Math.PI) / 12);
    const day = T.MathUtils.smoothstep(altitude, -0.22, 0.32);
    const dusk = 1 - T.MathUtils.smoothstep(Math.abs(altitude), 0.04, 0.55);
    uniforms.day.value = day;
    uniforms.dusk.value = dusk;
    const sun = uniforms.sun.value
      .set(
        -0.17 + 0.13 * Math.sin(((hour - 17) * Math.PI) / 12),
        0.73 + altitude * 0.24,
        -0.84
      )
      .normalize();
    light.position
      .copy(light.target.position)
      .addScaledVector(sun, Math.max(w, h) * 2.4);
    light.color
      .set(0xfff4e0)
      .lerp(new T.Color(0xffad71), dusk)
      .lerp(new T.Color(0x89afff), 1 - day);
    light.intensity = 0.48 + 2.1 * day;
    skyLight.intensity = 0.39 + 1.45 * day;
    renderer.autoClear = true;
    renderer.setRenderTarget(target);
    camera.layers.set(0);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(surface, camera);
    renderer.autoClear = false;
    camera.layers.set(1);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = true;
  }
  return {
    world,
    resize,
    refreshPads,
    render,
    splash,
    drop(x, y, f) {
      const pos = world(x, y);
      splash(pos.x, pos.y, f);
    },
  };
}
