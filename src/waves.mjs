// A shallow wave tank in CSS pixels. The two time slices approximate the wave
// equation at 60 Hz, independently of the display's refresh rate.
export class Waves {
  constructor(width, height, isotropic = false) {
    // Only the original screen-space tank bakes in foreshortening.
    this.kx = isotropic ? 0.32 : 0.43;
    this.ky = isotropic ? 0.32 : 0.21;
    this.width = width;
    this.height = height;
    this.cell = Math.max(3, width / 420, height / 320);
    this.w = Math.ceil(width / this.cell);
    this.h = Math.ceil(height / this.cell);
    const n = this.w * this.h;
    this.current = new Float32Array(n);
    this.previous = new Float32Array(n);
    this.pixels = new Uint8Array(n * 2).fill(128);
    this.time = 0;
  }

  drop(x, y, force) {
    const cx = x / this.cell,
      cy = y / this.cell;
    for (
      let j = Math.max(1, Math.floor(cy) - 4);
      j <= Math.min(this.h - 2, cy + 4);
      j++
    ) {
      for (
        let i = Math.max(1, Math.floor(cx) - 4);
        i <= Math.min(this.w - 2, cx + 4);
        i++
      ) {
        const d = (i - cx) ** 2 + (j - cy) ** 2;
        this.current[j * this.w + i] += force * Math.exp(-d * 0.36);
      }
    }
  }

  advance(seconds) {
    this.time += Math.min(0.08, seconds);
    const { w, h, pixels } = this;
    while (this.time >= 1 / 60) {
      this.time -= 1 / 60;
      const a = this.current,
        b = this.previous;
      for (let y = 1; y < h - 1; y++) {
        for (let i = y * w + 1; i < (y + 1) * w - 1; i++) {
          const laplace =
            (a[i - 1] + a[i + 1] - 2 * a[i]) * this.kx +
            (a[i - w] + a[i + w] - 2 * a[i]) * this.ky;
          b[i] = a[i] + (a[i] - b[i]) * 0.966 + laplace;
          pixels[2 * i] = Math.max(
            0,
            Math.min(255, Math.round(128 + 75 * (a[i - 1] - a[i + 1])))
          );
          pixels[2 * i + 1] = Math.max(
            0,
            Math.min(255, Math.round(128 + 75 * (a[i - w] - a[i + w])))
          );
        }
      }
      this.previous = a;
      this.current = b;
    }
  }
}
