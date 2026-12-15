import { plane } from "./plane.mjs";
import { Waves } from "./waves.mjs";

const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  uv = vec2(p.x,1.-p.y);
  gl_Position = vec4(p*2.-1.,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D normals, sky, gravel, waves, koi, pads;
uniform vec2 pixel;
uniform bool overhead, rocks;
uniform float t, aspect, hour;
void main(){
  float altitude = cos((hour-12.)*.261799);
  float day = smoothstep(-.22,.32,altitude);
  float dusk = 1.-smoothstep(.04,.55,abs(altitude));
  float y = uv.y;
  float sunX = .30 + .15*sin((hour-17.)*.261799);
  float dx = (uv.x-sunX)*aspect;
  // Foreshortening packs the wavelets together in the distance.
  vec2 p = vec2((uv.x-.5)*aspect, y*4.35) / (.62+y*.72);
  if (overhead) p = vec2(uv.x*aspect,y)*2.2;
  vec3 a = texture(normals,p*.46 + vec2(.018,-.014)*t).rgb-.5;
  vec3 b = texture(normals,p*vec2(1.16,1.48) + vec2(-.024,.019)*t).rgb-.5;
  vec3 c = texture(normals,p*vec2(.18,.23) + vec2(-.008,-.012)*t).rgb-.5;
  vec2 wake = texture(waves,uv).rg - 128./255.;
  vec2 slope = (a.xy*.49+b.xy*.23+c.xy*.48)*vec2(.48,1.) + wake*2.3;
  vec2 reflected = uv + slope * vec2(.035/max(aspect,1.),.29);
  vec3 scene = texture(sky,clamp(reflected,.002,.998)).rgb;
  float opening = 1.-scene.g;
  float haze = exp(-abs(dx)*3.-y*1.9);
  vec3 horizon = mix(vec3(.53,.78,.88),vec3(1.,.59,.36),dusk);
  vec3 zenith = mix(vec3(.11,.46,.61),vec3(.14,.30,.44),dusk);
  vec3 air = mix(horizon,zenith,smoothstep(.02,.72,reflected.y));
  air += (scene.r-.5)*vec3(.42,.29,.19) + haze*vec3(.57,.39,.23);
  air = mix(vec3(.09,.17,.30)+haze*.32,air,day);
  vec3 trees = vec3(.027,.13,.14)*(.3+.85*day)*(.46+scene.b);
  vec3 mirror = mix(trees,air,opening*opening);
  // The bottom moves only a fraction of the reflected sky's displacement.
  float scale = ${plane.distance}+y*${plane.recession};
  vec2 bed = vec2((uv.x-.5)*aspect,y*${plane.tilt})/scale;
  if (overhead) bed = vec2(uv.x*aspect,y);
  vec3 stones = texture(gravel,bed + slope*.016).rgb;
  float light = .87+.14*scene.b+.12*c.z+.11*a.z;
  float caustics = max(0.,1.-abs(a.z+b.z*.65+c.z*.38)*8.);
  light += caustics*caustics*.09*day;
  vec3 deep = mix(vec3(.012,.074,.106),vec3(.026,.265,.268),day);
  vec3 bottom = deep*light + stones*vec3(.39,.39,.29)*(.25+.85*day);
  float shallow = smoothstep(.32,1.,y+.27*scene.b-.055);
  if (overhead) shallow = .85;
  bottom = mix(deep,bottom,.35+.65*shallow);
  // Convert the same deflection used by the gravel back into screen
  // coordinates at the fish's depth, partway down to the lakebed.
  float depth = .61-.19*shallow;
  float dy = slope.y*scale*scale/(${plane.distance}*${plane.tilt});
  float du = slope.x*scale/aspect + (uv.x-.5)*${plane.recession}*dy/scale;
  vec2 fishUV = uv + vec2(du,dy)*(.016*depth);
  if (overhead) fishUV = uv+slope*vec2(1./aspect,1.)*(.016*depth);
  // Filter premultiplied color and coverage together to soften fins.
  vec2 blur = vec2(1./aspect,1.)*(.00026+.001*depth);
  vec4 fish = texture(koi,fishUV)*.5
    + (texture(koi,fishUV+blur)+texture(koi,fishUV-blur)
    + texture(koi,fishUV+vec2(blur.x,-blur.y))
    + texture(koi,fishUV+vec2(-blur.x,blur.y)))*.125;
  vec3 transmission = exp(-depth*vec3(.26,.16,.12));
  vec3 litFish = fish.rgb*(.69+.52*day)*light*transmission;
  litFish += deep*(1.-transmission)*fish.a;
  bottom = mix(bottom,bottom*(1.-fish.a)+litFish,.92);
  if (overhead) {
    // Suspended particles scatter ambient light even outside the sunbeam.
    // The shorter water column above the koi preserves their markings.
    vec3 scatter = mix(vec3(.035,.12,.19),vec3(.055,.43,.50),day);
    float density = .29 + .09*c.z + .05*a.z;
    bottom = mix(bottom,scatter,density*(1.-.62*fish.a));
  }
  float fresnel = clamp(1.04-y*1.25+slope.y*.25,.06,.97);
  if (overhead) fresnel = .36+slope.y*.25;
  vec3 water = mix(bottom,mirror,.36*fresnel*(1.-.45*fish.a));
  // Narrow specular facets sit over the broader column of scattered light.
  float sunY = .22 + .32*abs(altitude);
  vec2 ray = vec2(dx, (y-sunY)*.50);
  if (overhead) ray.y = y-sunY;
  vec2 glint = ray + slope*vec2(.82,.86);
  float beam = exp(-abs(dx)*13.-abs(ray.y)*6.);
  float flash = exp(-dot(glint,glint)*590.);
  vec3 gold = mix(vec3(.68,.82,1.),vec3(1.,.97,.83),day);
  gold = mix(gold,vec3(1.,.65,.32),dusk);
  water += gold*(beam*.39 + flash*1.75 + haze*.09)*(.45+.55*opening);
  // A wave facing the light catches a highlight even over dark stones.
  float crest = clamp(wake.y-wake.x*.35,-.2,.24);
  water += gold*max(0.,crest)*.93 + min(0.,crest)*.42;
  // A low sun grazes the far rim. Sample coverage toward the light
  // for transmitted light and away from it for the shaded near lip.
  vec2 toward = normalize(vec2(-dx,-.34-y)) * pixel;
  vec4 pad = texture(pads,uv);
  vec4 farSide = texture(pads,uv+toward*2.);
  vec4 nearSide = texture(pads,uv-toward*1.6);
  float rim = 1.-farSide.a;
  float lip = 1.-nearSide.a;
  // Keep the plant still while the water bends its contact shadow
  // and the short reflection extending toward the viewer.
  vec2 drift = pixel*clamp(slope*vec2(5.,9.),-3.,3.);
  vec4 shade = texture(pads,uv+toward*(3.+3.*dusk)+drift*.6);
  vec4 echo = texture(pads,uv-pixel*vec2(0.,8.)+drift*1.8);
  water *= 1.-(rocks ? .16 : .30)*farSide.a-.22*shade.a;
  water = water*(1.-.25*echo.a)+.16*echo.rgb*gold*(.32+.68*day);

  // Broad, diffuse sky light on waxy leaves and petals. Use the same
  // solar column as the water, with a much softer specular response.
  float exposure = .46+.54*day;
  vec3 ambient = mix(deep,clamp(air,0.,1.),.54);
  // Diffuse illumination retains cool skylight even at sunset.
  vec3 diffuse = mix(gold,vec3(.85,.99,1.),.58*dusk);
  vec3 plant = pad.rgb*(ambient*.40 + diffuse*exposure*(.64+.28*beam+.11*haze));
  plant += ambient*pad.a*.09;
  plant += gold*pad.a*exposure*(.16*beam+.055*flash+.08*crest);
  plant += gold*pad.a*(.22+.23*dusk+.16*beam)*rim*exposure;
  plant *= 1.-.34*lip;
  if (rocks) {
    // Matte granite stays above the glitter. Only its edge catches wave light.
    vec3 bounce = mix(deep,ambient,.36);
    plant = pad.rgb*(ambient*.27+diffuse*exposure*.68)+bounce*pad.a*.22;
    plant += gold*exposure*rim*pad.a*(.05+.25*max(0.,slope.y));
    water += gold*exposure*nearSide.a*(.035+.16*abs(slope.y));
  }
  water = water*(1.-pad.a)+plant;
  water *= 1.-.45*dot(uv-.5,uv-.5);
  color = vec4(water,1.);
}`;

function program(gl) {
  const result = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(result));
  gl.useProgram(result);
  return result;
}

export function makeWater(
  canvas,
  fishCanvas,
  leaves,
  overhead = false,
  rocks = false
) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    alpha: false,
  });
  if (!gl) return softwareWater(canvas, fishCanvas, leaves, overhead);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let budget = 1650000,
    slow = 0;
  let tank,
    time = 0,
    padsDirty = true,
    ready = false,
    locations;
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    const scale = Math.min(devicePixelRatio, 1.6, Math.sqrt(budget / (w * h)));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (tank?.width !== w || tank?.height !== h) {
      tank = new Waves(w, h, overhead);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG8,
      tank.w,
      tank.h,
      0,
      gl.RG,
      gl.UNSIGNED_BYTE,
      tank.pixels
    );
  }
  async function init() {
    const shader = program(gl);
    gl.uniform1i(gl.getUniformLocation(shader, "overhead"), overhead);
    gl.uniform1i(gl.getUniformLocation(shader, "rocks"), rocks);
    locations = ["t", "aspect", "hour", "pixel"].map((key) =>
      gl.getUniformLocation(shader, key)
    );
    const maps = ["normals", "sky", "gravel", "waves", "koi", "pads"];
    await Promise.all(
      maps.map(async (key, index) => {
        const image = new Image();
        if (index < 3) {
          image.src = key + ".webp";
          await image.decode();
        }
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.uniform1i(gl.getUniformLocation(shader, key), index);
        if (index >= 3) {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        } else
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGB,
            gl.RGB,
            gl.UNSIGNED_BYTE,
            image
          );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      })
    );
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    resize();
    padsDirty = true;
    ready = true;
    canvas.hidden = false;
    fishCanvas.classList.add("submerged");
  }
  let fallback;
  function start() {
    canvas.hidden = true;
    init().catch((error) => {
      if (gl.isContextLost()) return;
      console.warn("Using the software water surface", error);
      const replacement = canvas.cloneNode(false);
      replacement.hidden = false;
      canvas.replaceWith(replacement);
      fallback = softwareWater(replacement, fishCanvas, leaves, overhead);
    });
  }
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ready = false;
    leaves.hidden = false;
    fishCanvas.classList.remove("submerged");
    canvas.hidden = true;
  });
  canvas.addEventListener("webglcontextrestored", start);
  start();
  return {
    refreshPads() {
      padsDirty = true;
    },
    resize() {
      if (fallback) return fallback.resize();
      if (ready) resize();
    },
    drop(x, y, force) {
      if (fallback) return fallback.drop(x, y, force);
      tank?.drop(x, y, force);
    },
    render(seconds, hour) {
      if (fallback) return fallback.render(seconds, hour);
      // Lower the scene resolution on slower devices.
      if (seconds > 0.036) slow++;
      else slow = Math.max(0, slow - 1);
      if (ready && slow > 18 && canvas.width * canvas.height > 300000) {
        budget = canvas.width * canvas.height * 0.62;
        resize();
        slow = 0;
      }
      if (!ready) return;
      if (!reduced.matches) time += seconds;
      tank.advance(seconds);
      if (padsDirty) {
        gl.activeTexture(gl.TEXTURE5);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          leaves
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR
        );
        padsDirty = false;
        leaves.hidden = true;
      }
      gl.activeTexture(gl.TEXTURE4);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        fishCanvas
      );
      gl.activeTexture(gl.TEXTURE3);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        tank.w,
        tank.h,
        gl.RG,
        gl.UNSIGNED_BYTE,
        tank.pixels
      );
      gl.uniform1f(locations[0], time);
      gl.uniform1f(locations[1], innerWidth / innerHeight);
      gl.uniform1f(locations[2], hour);
      gl.uniform2f(locations[3], 1 / innerWidth, 1 / innerHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
// Software path for devices without WebGL. Refract a still of the same
// sunset using the live wave normals instead of redrawing the whole sky.
function softwareWater(canvas, fishCanvas, leaves, overhead) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const still = new Image();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let tank,
    bed,
    frame,
    t = 0,
    previousHour;
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    tank = new Waves(w, h, overhead);
    const scale = Math.min(1, Math.sqrt(650000 / (w * h)));
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    if (!still.naturalWidth) return;
    if (overhead) {
      const tile = Math.max(canvas.height, canvas.width * 0.6);
      for (let x = 0; x < canvas.width; x += tile)
        ctx.drawImage(still, x, 0, tile, tile);
      ctx.fillStyle = "#07586ab8";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      // Preserve the column of sunlight in the left third on phones.
      const crop = Math.min(still.width, (still.height * w) / h);
      ctx.drawImage(
        still,
        (still.width - crop) * 0.31,
        0,
        crop,
        still.height,
        0,
        0,
        canvas.width,
        canvas.height
      );
    }
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    bed = pixels;
    fishCanvas.classList.add("submerged");
    frame = ctx.createImageData(canvas.width, canvas.height);
  }
  still.onload = resize;
  still.src = overhead ? "gravel.webp" : "shallows.jpg";
  resize();
  return {
    resize,
    drop(x, y, force) {
      tank.drop(x, y, force);
    },
    render(seconds, hour) {
      if (!bed) return;
      if (previousHour !== hour) {
        const sun = Math.cos(((hour - 12) * Math.PI) / 12);
        const day = Math.min(1, Math.max(0, (sun + 0.25) * 2));
        canvas.style.filter =
          "brightness(" +
          (0.46 + 0.54 * day) +
          ") hue-rotate(" +
          ((1 - day) * 36 + Math.max(0, sun - 0.15) * -13) +
          "deg)";
        previousHour = hour;
      }
      if (!reduced.matches) t += seconds;
      tank.advance(seconds);
      const data = new Uint32Array(frame.data.buffer);
      const { width: w, height: h } = canvas;
      // Composite before the displacement pass so waves bend the fish too.
      ctx.putImageData(bed, 0, 0);
      ctx.globalAlpha = overhead ? 0.8 : 0.9;
      ctx.drawImage(fishCanvas, 0, 0, w, h);
      // Refract the pads' reflections, then draw their dry tops through
      // the same time-of-day filter as the rest of the software scene.
      ctx.globalAlpha = 0.23;
      ctx.drawImage(leaves, 0, 6, w, h);
      ctx.globalAlpha = 1;
      const scene = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
      const { pixels } = tank;
      for (let y = 0; y < h; y++) {
        const row = Math.floor((y * tank.h) / h) * tank.w;
        const drift = reduced.matches
          ? 0
          : Math.sin(t * 1.65 + y * 0.21) * 1.8 +
            Math.sin(t * 0.91 + y * 0.071) * 2.8;
        for (let x = 0; x < w; x++) {
          const i = (row + Math.floor((x * tank.w) / w)) * 2;
          const u = Math.min(
            w - 1,
            Math.max(0, Math.round(x + (pixels[i] - 128) * 0.13))
          );
          const v = Math.min(
            h - 1,
            Math.max(0, Math.round(y + drift + (pixels[i + 1] - 128) * 0.34))
          );
          data[y * w + x] = scene[v * w + u];
        }
      }
      ctx.putImageData(frame, 0, 0);
      ctx.save();
      ctx.shadowColor = "#071f2ab0";
      ctx.shadowOffsetY = 2;
      ctx.shadowBlur = 4;
      ctx.drawImage(leaves, 0, 0, w, h);
      ctx.restore();
      leaves.hidden = true;
    },
  };
}
