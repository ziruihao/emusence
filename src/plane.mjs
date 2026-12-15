// Screen to lakebed mapping, in viewport-height units. The shader uses
// these same coefficients when sampling the gravel.
export const plane = { distance: 0.82, recession: 0.34, tilt: 1.85 };

// Inverse Jacobian of the lakebed mapping at an object's screen anchor.
// Project local shapes and motion, keeping hit targets in screen space.
export function pondFrame(x, y, width, height) {
  const { distance, recession, tilt } = plane;
  const scale = distance + (recession * y) / height;
  const depth = (scale * scale) / (distance * tilt);
  const shear =
    ((x - width / 2) * recession * scale) / (height * distance * tilt);
  return { scale, depth, shear };
}

export function toPlane({ scale, depth, shear }, { x, y }) {
  const forward = y / depth;
  return { x: (x - shear * forward) / scale, y: forward };
}
