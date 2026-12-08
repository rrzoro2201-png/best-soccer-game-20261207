// Tiny software 3D renderer for PENALTY KINGS 3D: perspective projection,
// painter-sorted flat-shaded polygons, affine-textured triangles, night fog.
// Written from scratch for this game; no library, no WebGL — the same code
// path runs in every desktop browser and in headless screenshot runs.

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

const DEG = Math.PI / 180;
export function rotEuler(p, rx, ry, rz) {
  let [x, y, z] = p;
  if (rz) { const c = Math.cos(rz * DEG), s = Math.sin(rz * DEG); const nx = x * c - y * s; y = x * s + y * c; x = nx; }
  if (rx) { const c = Math.cos(rx * DEG), s = Math.sin(rx * DEG); const ny = y * c - z * s; z = y * s + z * c; y = ny; }
  if (ry) { const c = Math.cos(ry * DEG), s = Math.sin(ry * DEG); const nx = x * c + z * s; z = -x * s + z * c; x = nx; }
  return [x, y, z];
}

export class Renderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.w = canvas.width; this.h = canvas.height;
    this.faces = [];
    this.camPos = [0, 2.4, 17.5];
    this.camTarget = [0, 1.3, 0];
    this.fov = 56;
    this.lightDir = V.norm([-0.35, 0.8, 0.55]);
    this.fogColor = [7, 22, 40];
    this.fogNear = 26; this.fogFar = 95;
  }
  setCamera(pos, target, fov = 56) { this.camPos = pos; this.camTarget = target; this.fov = fov; }
  basis() {
    const f = V.norm(V.sub(this.camTarget, this.camPos));
    const r = V.norm(V.cross(f, [0, 1, 0]));
    const u = V.cross(r, f);
    return { f, r, u };
  }
  project(p, b) {
    const d = V.sub(p, this.camPos);
    const z = V.dot(d, b.f);
    if (z < 0.15) return null;
    const focal = (this.h / 2) / Math.tan((this.fov / 2) * DEG);
    return [this.w / 2 + (focal * V.dot(d, b.r)) / z, this.h / 2 - (focal * V.dot(d, b.u)) / z, z];
  }
  // Screen-space point (in canvas pixels) for a world point, or null.
  toScreen(p) { return this.project(p, this.basis()); }
  // Ray through a screen pixel, for mouse aiming at the goal plane.
  rayAt(sx, sy) {
    const b = this.basis();
    const focal = (this.h / 2) / Math.tan((this.fov / 2) * DEG);
    const dir = V.norm(V.add(V.add(V.scale(b.r, (sx - this.w / 2) / focal), V.scale(b.u, (this.h / 2 - sy) / focal)), b.f));
    return { origin: this.camPos, dir };
  }
  clear() { this.faces.length = 0; }
  addFace(pts, color, opts = {}) {
    this.faces.push({ pts, color, tex: opts.tex || null, uv: opts.uv || null, alpha: opts.alpha ?? 1, emissive: opts.emissive || 0, noFog: !!opts.noFog });
  }
  addQuad(a, b, c, d, color, opts = {}) { this.addFace([a, b, c, d], color, opts); }
  // Axis-aligned or Euler-rotated box. size = [sx, sy, sz] full extents.
  addBox(center, size, color, rot = [0, 0, 0], opts = {}) {
    const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
    const corner = (x, y, z) => V.add(center, rotEuler([x, y, z], rot[0], rot[1], rot[2]));
    const c000 = corner(-hx, -hy, -hz), c100 = corner(hx, -hy, -hz), c110 = corner(hx, hy, -hz), c010 = corner(-hx, hy, -hz);
    const c001 = corner(-hx, -hy, hz), c101 = corner(hx, -hy, hz), c111 = corner(hx, hy, hz), c011 = corner(-hx, hy, hz);
    const shade = opts.faceShade || null;
    const f = (pts, i) => this.addFace(pts, shade ? shade[i] : color, opts);
    f([c001, c101, c111, c011], 0); // front (+z)
    f([c100, c000, c010, c110], 1); // back
    f([c101, c100, c110, c111], 2); // right
    f([c000, c001, c011, c010], 3); // left
    f([c011, c111, c110, c010], 4); // top
    f([c000, c100, c101, c001], 5); // bottom
  }
  // Box stretched between two points (limbs, posts): square cross-section.
  addLimb(a, b, thickness, color, opts = {}) {
    const axis = V.norm(V.sub(b, a));
    const helper = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const side = V.norm(V.cross(axis, helper));
    const up = V.cross(side, axis);
    const t = thickness / 2;
    const at = (p, s, u) => V.add(p, V.add(V.scale(side, s * t), V.scale(up, u * t)));
    const a1 = at(a, -1, -1), a2 = at(a, 1, -1), a3 = at(a, 1, 1), a4 = at(a, -1, 1);
    const b1 = at(b, -1, -1), b2 = at(b, 1, -1), b3 = at(b, 1, 1), b4 = at(b, -1, 1);
    this.addFace([a1, a2, b2, b1], color, opts);
    this.addFace([a2, a3, b3, b2], color, opts);
    this.addFace([a3, a4, b4, b3], color, opts);
    this.addFace([a4, a1, b1, b4], color, opts);
    this.addFace([b1, b2, b3, b4], color, opts);
  }
  shadeColor(face, depth) {
    const [p0, p1, p2] = face.pts;
    const n = V.norm(V.cross(V.sub(p1, p0), V.sub(p2, p0)));
    let s = 0.52 + 0.48 * Math.abs(V.dot(n, this.lightDir));
    s += face.emissive;
    let [r, g, b] = face.color;
    r *= s; g *= s; b *= s;
    if (!face.noFog) {
      const t = Math.min(1, Math.max(0, (depth - this.fogNear) / (this.fogFar - this.fogNear)));
      r += (this.fogColor[0] - r) * t; g += (this.fogColor[1] - g) * t; b += (this.fogColor[2] - b) * t;
    }
    return `rgb(${Math.min(255, r | 0)},${Math.min(255, g | 0)},${Math.min(255, b | 0)})`;
  }
  drawTexturedTri(ctx, img, s, d) {
    // Affine map source triangle s (image px) onto dest triangle d (screen px).
    const [x0, y0] = d[0], [x1, y1] = d[1], [x2, y2] = d[2];
    const [u0, v0] = s[0], [u1, v1] = s[1], [u2, v2] = s[2];
    const den = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    if (!den) return;
    const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / den;
    const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / den;
    const c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / den;
    const dd = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / den;
    const e = x0 - a * u0 - c * v0, f = y0 - b * u0 - dd * v0;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.clip();
    ctx.transform(a, b, c, dd, e, f);
    // Tile the image so uv coordinates beyond 0..1 repeat the texture.
    const us = [u0, u1, u2], vs = [v0, v1, v2];
    const i0 = Math.floor(Math.min(...us) / img.width), i1 = Math.floor(Math.max(...us) / img.width);
    const j0 = Math.floor(Math.min(...vs) / img.height), j1 = Math.floor(Math.max(...vs) / img.height);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) ctx.drawImage(img, i * img.width, j * img.height);
    ctx.restore();
  }
  render() {
    const ctx = this.ctx, b = this.basis();
    const projected = [];
    for (const face of this.faces) {
      const sp = [];
      let depth = 0, ok = true;
      for (const p of face.pts) {
        const q = this.project(p, b);
        if (!q) { ok = false; break; }
        sp.push(q); depth += q[2];
      }
      if (!ok) continue;
      projected.push({ face, sp, depth: depth / face.pts.length });
    }
    projected.sort((x, y) => y.depth - x.depth);
    for (const { face, sp, depth } of projected) {
      ctx.globalAlpha = face.alpha;
      if (face.tex && face.uv) {
        const img = face.tex, iw = img.width, ih = img.height;
        const src = face.uv.map(([u, v]) => [u * iw, v * ih]);
        if (sp.length === 4) {
          this.drawTexturedTri(ctx, img, [src[0], src[1], src[2]], [sp[0], sp[1], sp[2]]);
          this.drawTexturedTri(ctx, img, [src[0], src[2], src[3]], [sp[0], sp[2], sp[3]]);
        } else {
          this.drawTexturedTri(ctx, img, src, sp);
        }
        // Distance dimming over texture.
        if (!face.noFog && depth > this.fogNear) {
          const t = Math.min(0.75, (depth - this.fogNear) / (this.fogFar - this.fogNear));
          ctx.fillStyle = `rgba(${this.fogColor[0]},${this.fogColor[1]},${this.fogColor[2]},${t})`;
          ctx.beginPath(); sp.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = this.shadeColor(face, depth);
        ctx.beginPath(); sp.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// Procedural canvas texture helper.
export function makeTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
