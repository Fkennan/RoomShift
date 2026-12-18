// Live scanning maths: the phone's pose from the motion sensors, and turning picture spots into directions and back.
import { cam } from './path.js';
const RAD = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Axes of the camera in the world (z up). screen = rotation of the display in degrees.
export function poseFrom(alpha, beta, gamma, screen = 0) {
  const a = alpha * RAD, b = beta * RAD, g = gamma * RAD, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  const x = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], y = [-cB * sA, cA * cB, sB], z = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG];
  const s = screen * RAD, c = Math.cos(s), n = Math.sin(s);
  return { right: x.map((v, i) => v * c - y[i] * n), up: x.map((v, i) => v * n + y[i] * c), fwd: z.map(v => -v) };
}
export const heading = p => Math.atan2(p.fwd[0], p.fwd[1]);
// Pixel -> direction. az is measured clockwise from wall 1 once north (the heading of wall 1) is known.
export function look(p, north, x, y, W, H) {
  const f = cam.f * Math.max(W, H), u = (x - W / 2) / f, v = (H / 2 - y) / f, r = p.fwd.map((a, i) => a + u * p.right[i] + v * p.up[i]);
  return { az: wrap(Math.atan2(r[0], r[1]) - north), el: Math.atan2(r[2], Math.hypot(r[0], r[1])) };
}
// Direction -> pixel, so boxes stay glued to objects between detections. null when behind the camera.
export function project(p, north, { az, el }, W, H) {
  const a = az + north, d = [Math.sin(a) * Math.cos(el), Math.cos(a) * Math.cos(el), Math.sin(el)], z = dot(d, p.fwd); if (z < .12) return null;
  const f = cam.f * Math.max(W, H); return [W / 2 + f * dot(d, p.right) / z, H / 2 - f * dot(d, p.up) / z];
}
