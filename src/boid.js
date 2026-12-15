import { toPlane } from "./plane.mjs";
import { clusters, options, UI } from ".";
import { drawFish } from "./pond";
import p5 from "p5";

// Referenced https://github.com/Niraj22/Flocking-simulation as starting point
export default class Boid {
  constructor(x, y, speed, p, musicPlayer) {
    this.p = p;
    this.position = this.p.createVector(x, y);
    this.speed = speed;
    this.velocity = p5.Vector.random2D();
    this.velocity.setMag(this.speed);
    this.prevHeading = p.degrees(this.velocity.heading());
    this.headingDelta = 0;
    this.fleeing = 0;
    this.pattern = Math.floor(p.random(10000));
    this.musicPlayer = musicPlayer;
    this.cluster = 0;
    this.debug = false;
  }

  edges() {
    if (this.p.wrapFish) return this.p.wrapFish(this);
    const { x, y } = this.position;
    if (x > this.p.windowWidth) {
      this.position.x = 0;
    } else if (x < 0) {
      this.position.x = this.p.windowWidth;
    }
    if (y > this.p.windowHeight) {
      this.position.y = 0;
    } else if (y < 0) {
      this.position.y = this.p.windowHeight;
    }
  }

  wander() {
    let wander = this.p.createVector();
    if (this.p.random(1) < 0.5) {
      const range = Math.PI / 6;
      const currentAngle = this.velocity.heading();
      let wanderAngle = this.p.random(
        currentAngle - range,
        currentAngle + range
      );
      wander = p5.Vector.fromAngle(wanderAngle);
      wander.setMag(this.speed);
    }
    return wander;
  }

  iterate(tick) {
    if (this.p.pondFrame) {
      // Keep steering and obstacle coordinates in screen space, but travel
      // the same distance on the pond in every direction.
      const frame = this.p.pondFrame(this.position.x, this.position.y);
      const local = toPlane(frame, this.velocity);
      const step = this.velocity.mag() / (Math.hypot(local.x, local.y) || 1);
      this.position.x += this.velocity.x * step;
      this.position.y += this.velocity.y * step;
    } else this.position.add(this.velocity);
    if (this.newVelocity.mag() > 0) {
      this.velocity.add(this.newVelocity);
      if (this.fleeing == 2) {
        this.velocity.setMag(this.speed * 2.5);
      } else {
        this.velocity.setMag(this.speed);
      }
    }
    if (tick % 60 == 0) {
      const decay = 1;
      let diff = this.p.abs(
        this.p.degrees(this.velocity.heading()) - this.prevHeading
      );
      if (diff > 180) {
        diff = 360 - diff;
      }
      this.headingDelta = diff * decay + this.headingDelta * (1 - decay);
      this.prevHeading = this.p.degrees(this.velocity.heading());
    }
  }

  getNeighbors() {
    return clusters.length > 0 && this.cluster > 0
      ? clusters[this.cluster - 1].dimension
      : 0;
  }

  draw(seconds) {
    drawFish(
      this,
      !this.musicPlayer,
      options.showClusters,
      options.showOrbs,
      seconds
    );
  }

  getDistanceFrom(x, y) {
    return Math.sqrt((this.position.x - x) ** 2 + (this.position.y - y) ** 2);
  }

  setCluster(c) {
    this.cluster = c;
  }

  toggleDebug() {
    this.debug = !this.debug;
  }

  debugOff() {
    this.debug = false;
  }

  playMusic(tick) {
    let neighbors = this.getNeighbors();
    const PLAY_INTERVAL_FRAMES = Math.floor(60 / Number(UI.cadence.value));
    let chance = 1 * PLAY_INTERVAL_FRAMES;
    const alarm =
      (this.headingDelta > 80 && this.fleeing > 0) || this.fleeing == 2;
    if (neighbors < 6) {
      chance *= 8 ^ 3;
    } else if (neighbors < 24) {
      chance *= 4 ^ 3;
    } else if (neighbors < 48) {
      chance *= 2 ^ 3;
    }
    if (alarm) {
      chance *= 10;
    }
    if (
      !this.playingMusic &&
      tick % PLAY_INTERVAL_FRAMES == 0 &&
      this.p.random(5000) < chance
    ) {
      this.playingMusic = true;
      // 300 radius corresponds to 1-100 quartile
      let duration = (PLAY_INTERVAL_FRAMES / 60) * 1000;
      let velocity = alarm ? 90 : 70;
      let octave;
      let channel = 0;
      if (neighbors < 6) {
        octave = 1;
        channel = 3;
      } else if (neighbors < 24) {
        octave = 0;
        duration *= 2;
        channel = 2;
      } else if (neighbors < 48) {
        octave = 0;
        duration *= 4;
        channel = 1;
      } else {
        octave = -1;
        duration *= 8;
        channel = 0;
      }
      setTimeout(() => {
        this.playingMusic = false;
      }, duration);
      const notes = this.musicPlayer.getNotesToPlay(
        octave,
        channel == 0,
        alarm,
        alarm
      );
      for (let n of notes) {
        this.musicPlayer.play(n, duration, velocity, channel);
      }
    }
  }
}
