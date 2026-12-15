import * as T from "three";
import { leaf, randomSource } from "./pond";

// Loft elliptical cross sections along the spine, including a thin,
// vertically flared caudal fin. Keep the nose still as the tail sweeps.
function carp(seed) {
  const geometry = new T.BufferGeometry();
  const vertices = [],
    tones = [],
    indices = [];
  const rings = 40,
    sides = 18;
  for (let i = 0; i <= rings; i++) {
    const x = 23 - i * 1.65;
    const u = (23 - x) / 49;
    const radius =
      u < 1
        ? 8.9 *
            Math.sqrt(Math.max(0, Math.sin(u * Math.PI))) *
            (1.23 - u * 0.92) +
          u
        : 1;
    const fork = Math.max(0, (u - 1) * 3);
    for (let j = 0; j < sides; j++) {
      const a = (j * Math.PI * 2) / sides;
      const z = Math.sin(a) * radius;
      vertices.push(
        x + fork * fork * 5 * Math.abs(Math.sin(a)),
        Math.cos(a) * (radius * 1.04 + fork * 9),
        z
      );
      const patch =
        Math.sin(x * 0.37 + seed + z * 0.27) +
        0.54 * Math.sin(z * 0.92 - x * 0.29 + seed * 2) +
        0.38 * Math.cos(x * 0.94);
      tones.push(x < -25 ? 0.12 : T.MathUtils.smoothstep(patch, 0.02, 0.46));
      if (i < rings) {
        const k = i * sides + j,
          l = i * sides + ((j + 1) % sides);
        indices.push(k, l, k + sides, l, l + sides, k + sides);
      }
    }
  }
  // Swept pectoral and pelvic fins.
  for (const sign of [-1, 1]) {
    for (const [x, z, s] of [
      [9, 5, 1],
      [-8, 3, 0.58],
    ]) {
      const k = vertices.length / 3;
      for (const [dx, dz] of [
        [0, 0],
        [-2, 6],
        [-10, 11],
        [-15, 9],
        [-9, 0],
      ]) {
        vertices.push(x + s * dx, -2 - s * dz * 0.23, sign * (z + s * dz));
        tones.push(0.18);
      }
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4);
    }
  }
  geometry.setIndex(indices);
  const pos = new T.Float32BufferAttribute(vertices, 3);
  const colors = new T.Float32BufferAttribute(
    new Float32Array(tones.length * 3),
    3
  );
  geometry.setAttribute("position", pos);
  geometry.setAttribute("color", colors);
  geometry.computeVertexNormals();
  const body = new T.Mesh(
    geometry,
    new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
    })
  );
  body.castShadow = true;
  body.receiveShadow = true;
  const color = new T.Color();
  let coat;
  body.userData.swim = (base, spot, phase) => {
    if (coat !== base + spot) {
      const a = new T.Color(base),
        b = new T.Color(spot);
      tones.forEach((v, i) => {
        color.lerpColors(a, b, v);
        if (
          Math.abs(vertices[i * 3] - 16) < 1.3 &&
          Math.abs(vertices[i * 3 + 2]) > 5 &&
          vertices[i * 3 + 1] > 1
        )
          color.setHex(0x141e22);
        colors.setXYZ(i, color.r, color.g, color.b);
      });
      colors.needsUpdate = true;
      coat = base + spot;
    }
    for (let i = 0; i < pos.count; i++) {
      const x = vertices[3 * i],
        w = Math.max(0, (10 - x) / 53);
      pos.setZ(i, vertices[3 * i + 2] + 11 * w * w * Math.sin(phase - 3 * w));
    }
    pos.needsUpdate = true;
  };
  return body;
}

export function fishSchool(scene, p, flock) {
  const models = new Map();
  const disc = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const glow = document.createElement("canvas");
  glow.width = glow.height = 96;
  const ctx = glow.getContext("2d"),
    g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, "#ffe286");
  g.addColorStop(1, "#ffbd4800");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  const map = new T.CanvasTexture(glow);
  p.modelFish = (fish, base, spot, predator, orbs) => {
    if (!models.has(fish)) {
      const body = carp(fish.pattern);
      const halo = new T.Mesh(
        disc,
        new T.MeshBasicMaterial({
          map,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      );
      body.add(halo);
      scene.add(body);
      models.set(fish, body);
    }
    const body = models.get(fish),
      halo = body.children[0];
    const { position, pattern, tailPhase } = fish;
    const size =
      Math.min(1.22, Math.max(0.65, Math.sqrt((p.width * p.height) / 735000))) *
      (predator ? 1.9 : 0.73 + (pattern % 17) * 0.024);
    body.scale.setScalar(size);
    body.position.set(
      position.x,
      -36 - (pattern % 47) - 9 * Math.sin(tailPhase * 0.23),
      position.y
    );
    body.rotation.y = -fish.drawHeading;
    body.material.opacity = fish.verseOpacity;
    body.userData.swim(base, spot, tailPhase);
    halo.material.opacity = T.MathUtils.lerp(
      halo.material.opacity,
      orbs && fish.playingMusic ? 0.46 : 0,
      0.11
    );
    halo.visible = halo.material.opacity > 0.01;
    halo.scale.setScalar(100 + fish.getNeighbors());
  };
  return () => {
    for (const [fish, body] of models)
      if (!flock.includes(fish)) {
        scene.remove(body);
        body.geometry.dispose();
        body.material.dispose();
        body.children[0].material.dispose();
        models.delete(fish);
      }
  };
}

export function garden(scene, obstacles) {
  const textures = [false, true].map((light) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    leaf(
      canvas.getContext("2d"),
      128,
      128,
      123,
      0,
      light,
      randomSource(42),
      true
    );
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return new T.MeshPhongMaterial({
      map,
      alphaTest: 0.45,
      side: T.DoubleSide,
      shininess: 24,
      specular: 0x343524,
    });
  });
  // The dark underside casts onto the fish and bed in the submerged pass.
  const underside = new T.MeshBasicMaterial({
    map: textures[0].map,
    alphaTest: 0.45,
    color: 0x163931,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const blade = new T.PlaneGeometry(2.08, 2.08, 24, 24).rotateX(-Math.PI / 2);
  const pos = blade.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    pos.setY(
      i,
      0.032 * (x * x + z * z) + 0.018 * Math.sin(x * 8) * Math.cos(z * 5)
    );
  }
  blade.computeVertexNormals();
  const petal = new T.SphereGeometry(1, 10, 8);
  const cream = new T.MeshPhongMaterial({ color: 0xfff6da });
  const pollen = new T.MeshLambertMaterial({ color: 0xffac28 });
  const plants = new T.Group();
  scene.add(plants);
  return () => {
    plants.clear();
    for (const { x, y, r, seed } of obstacles) {
      const group = new T.Group();
      plants.add(group);
      group.position.set(x, 1, y);
      group.scale.setScalar(r);
      function add(shape, material, x, h, z) {
        const mesh = new T.Mesh(shape, material);
        mesh.layers.set(1);
        mesh.position.set(x, h, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      }
      function pad(x, z, s, angle, m) {
        const mesh = add(blade, textures[m], x, s * 0.04, z);
        mesh.rotation.y = -angle;
        mesh.scale.setScalar(s);
        const shadow = add(blade, underside, x, -0.012, z);
        shadow.layers.set(0);
        shadow.rotation.y = -angle;
        shadow.scale.setScalar(s * 1.01);
      }
      pad(0, 0, 1, seed, 0);
      if (seed < 4) {
        pad(0.98, -0.63, 0.63, seed + 3, 1);
        pad(1.3, 0.33, 0.36, seed + 1, 0);
      }
      if (seed >= 3) continue;
      for (let j = 0; j < 20; j++) {
        const a = (Math.PI * j) / 5 + (j >= 10 ? 0.31 : 0);
        const s = j < 10 ? 1 : 0.7;
        const mesh = add(
          petal,
          cream,
          0.57 + Math.cos(a) * 0.24 * s,
          0.16 + (1 - s) * 0.28,
          -0.12 + Math.sin(a) * 0.24 * s
        );
        mesh.scale.set(0.26 * s, 0.035, 0.097 * s);
        mesh.rotation.order = "YXZ";
        mesh.rotation.y = -a;
        mesh.rotation.z = 0.25 + (1 - s);
      }
      add(petal, pollen, 0.57, 0.26, -0.12).scale.set(0.14, 0.09, 0.14);
    }
  };
}
