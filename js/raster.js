/**
 * A small depth-buffer renderer for browsers with hardware acceleration disabled.
 * Uses the same indexed geometry, camera rig and baked occlusion as sculpture.js.
 * Shading uses a cached table of studio lights to bound the work per pixel.
 */
(() => {
  'use strict';
  const { pose, viewDistance } = BixStudio;
  const sat = (x) => Math.min(1, Math.max(0, x));
  const size = 256;
  const light = new Float32Array(size * size);
  const glossy = new Float32Array(size * size);
  const edge = new Float32Array(size * size);
  function panel(x, y, w, h, b) {
    return sat(0.5 - Math.max(Math.abs(x) - w, Math.abs(y) - h) / b);
  }
  for (let j = 0; j < size; ++j)
    for (let i = 0; i < size; ++i) {
      const k = j * size + i;
      const x = (i - 127.5) / 127.5,
        y = (j - 127.5) / 127.5;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const rx = x * 2 * z,
        ry = y * 2 * z,
        rz = 2 * z * z - 1;
      const t = ry + 0.12 * rx;
      const ceiling = 0.1 + 0.34 * sat((t - 0.06) * 1.34) + 0.18 * sat((-t - 0.39) * 2.83);
      const left = panel(rx + 0.53, t - 0.644, 0.345, 0.197, 0.15) * sat((0.65 - rz) * 4.4);
      const side = panel(rz - 0.06, ry - 0.37, 0.24, 0.57, 0.22) * sat((rx + 0.09) * 2);
      const strip = panel(rz - 0.22, ry - 0.08, 0.076, 0.69, 0.074) * sat((0.14 - rx) * 2.2);
      const rim = panel(ry - 0.02, rx - 0.33, 0.646, 0.57, 0.12) * sat((-0.64 - rz) * 9.6);
      const top = panel(rz - 0.077, rx - 0.44, 0.102, 0.455, 0.12) * sat((ry - 0.13) * 3.1);
      light[k] = -0.42 * x + 0.805 * y + 0.46 * z;
      glossy[k] = ceiling + 0.68 * left + 0.74 * side + 0.63 * strip + 0.58 * rim + 0.42 * top;
      edge[k] = (1 - z) ** 3;
    }

  BixStudio.raster = (canvas, mesh) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const { vertices, triangles, wires, head } = mesh;
    const xyz = new Int16Array(vertices.buffer);
    const normals = new Int8Array(vertices.buffer);
    const count = vertices.length / 14;
    const table = () => new Float32Array(count);
    const px = table(),
      py = table(),
      pz = table(),
      nx = table(),
      ny = table(),
      ao = table();
    const u = table(),
      v = table(),
      part = new Uint8Array(count),
      mat = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const k = i * 14;
      part[i] = vertices[k + 11];
      mat[i] = vertices[k + 12];
      if (mat[i] >= 10) {
        const side = part[i] === 15 ? -1 : 1;
        const x = xyz[i * 7] / 8190 - side * 0.703,
          y = xyz[i * 7 + 1] / 8190 - 1.436,
          z = xyz[i * 7 + 2] / 8190 - 1.014;
        const ax = side < 0 ? -0.391 : 1.535,
          ay = side < 0 ? 1.699 : 1.604,
          az = side < 0 ? 1.284 : 0.81;
        const along = (x * ax + y * ay + z * az) / (ax * ax + ay * ay + az * az);
        u[i] = along + (x - ax * along) * 0.12 - (z - az * along) * 0.31;
      }
      if (mat[i] === 3) {
        const x = xyz[i * 7] / 8190,
          y = xyz[i * 7 + 1] / 8190,
          z = xyz[i * 7 + 2] / 8190;
        u[i] = head[0] * x + head[4] * y + head[8] * z + head[12];
        v[i] = head[2] * x + head[6] * y + head[10] * z + head[14];
        if (head[1] * normals[k + 6] + head[5] * normals[k + 7] + head[9] * normals[k + 8] > -6) mat[i] = 1;
      }
    }
    let depth, bitmap, w, h;
    return (state, width, height, dpr) => {
      const ww = Math.max(1, Math.round(width * dpr)),
        hh = Math.max(1, Math.round(height * dpr));
      if (w !== ww || h !== hh) {
        w = canvas.width = ww;
        h = canvas.height = hh;
        depth = new Float32Array(w * h);
        bitmap = ctx.createImageData(w, h);
      }
      depth.fill(-100);
      const rgba = bitmap.data;
      rgba.fill(0);
      const { basis: r, offsets: d, center: c, flutter } = pose(mesh, state);
      const scale = Math.min(w, h * 1.28) / viewDistance(state);
      const fade = sat((state.magnify || 0) * 2.8),
        selected = fade ? state.component.id : -1;
      const solo = fade === 1 && state.component;
      const blend = sat(state.open / 0.4);
      const turnWing = flutter * (1 - state.open);
      const ca = Math.cos(turnWing),
        sa = Math.sin(turnWing);
      for (let i = 0; i < count; ++i) {
        const k = i * 14,
          g = 3 * part[i];
        let x = xyz[k >> 1] / 8190,
          y = xyz[(k >> 1) + 1] / 8190,
          z = xyz[(k >> 1) + 2] / 8190;
        let a = normals[k + 6],
          b = normals[k + 7],
          e = normals[k + 8];
        if (part[i] === 15 || part[i] === 19) {
          const side = part[i] === 15 ? -1 : 1;
          const o = x - side * 0.7,
            t = z - 1.01,
            old = a;
          x = ca * o - side * sa * t + side * 0.7;
          z = side * sa * o + ca * t + 1.01;
          a = ca * old - side * sa * e;
          e = side * sa * old + ca * e;
        }
        x += d[g] - c[0];
        y += d[g + 1] - c[1];
        z += d[g + 2] - c[2];
        px[i] = (x * r[0] + y * r[3] + z * r[6]) * scale + w * 0.5;
        py[i] = h * 0.5 - (x * r[1] + y * r[4] + z * r[7]) * scale;
        pz[i] = x * r[2] + y * r[5] + z * r[8] + (selected === part[i] ? 22 : 0);
        nx[i] = 128 + a * r[0] + b * r[3] + e * r[6];
        ny[i] = 128 + a * r[1] + b * r[4] + e * r[7];
        ao[i] = 0.18 + (0.82 * ((1 - blend) * vertices[k + 9] + blend * vertices[k + 10])) / 255;
      }
      const [red, green, blue] = state.finish,
        metal = state.metal,
        wire = state.wire;
      // Rasterize clockwise triangles in screen space with barycentric interpolation.
      const last = solo ? solo.first + solo.length : triangles.length;
      for (let i = solo ? solo.first : 0; i < last; i += 3) {
        const a = triangles[i],
          b = triangles[i + 1],
          c = triangles[i + 2];
        const ax = px[a],
          ay = py[a],
          bx = px[b],
          by = py[b],
          cx = px[c],
          cy = py[c];
        const x1 = bx - ax,
          y1 = by - ay,
          x2 = cx - ax,
          y2 = cy - ay;
        const det = x1 * y2 - x2 * y1;
        if (det >= -0.00004) continue;
        const l = Math.max(0, Math.ceil(Math.min(ax, bx, cx)));
        const h0 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
        const x0 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)));
        const top = Math.max(0, Math.ceil(Math.min(ay, by, cy)));
        const ib = y2 / det,
          jb = -x2 / det,
          ic = -y1 / det,
          jc = x1 / det;
        const m = mat[a],
          coat = m === 0 || m === 7;
        for (let y = top; y <= h0; y++) {
          let B = (l - ax) * ib + (y - ay) * jb,
            C = (l - ax) * ic + (y - ay) * jc;
          for (let x = l; x <= x0; ++x, B += ib, C += ic) {
            const A = 1 - B - C;
            if (A < -0.00001 || B < -0.00001 || C < -0.00001) continue;
            const z = pz[a] * A + pz[b] * B + pz[c] * C;
            const p = y * w + x;
            if (depth[p] >= z) continue;
            depth[p] = z;
            const pos = p * 4;
            const X = (nx[a] * A + nx[b] * B + nx[c] * C) | 0;
            const Y = (ny[a] * A + ny[b] * B + ny[c] * C) | 0;
            const k = (Y << 8) + X;
            const oc = ao[a] * A + ao[b] * B + ao[c] * C;
            const L = light[k],
              G = glossy[k],
              F = edge[k];
            let R = 0,
              H = 0,
              T = 0;
            if (wire) {
              const d = 0.035 + 0.09 * (1 - L) + 0.21 * (1 - oc) + F * 0.37;
              R = 0.97 - d * (coat ? 0.04 : 0.87);
              H = 0.98 - d * (coat ? 0.64 : 0.84);
              T = 0.99 - d * (coat ? 0.91 : 0.8);
            } else if (m === 3) {
              const x = Math.abs(u[a] * A + u[b] * B + u[c] * C),
                y = v[a] * A + v[b] * B + v[c] * C;
              const dx = Math.max(0, Math.abs(x - 0.457) - 0.017),
                dy = Math.max(0, Math.abs(y - 0.114) - 0.12);
              const eye = Math.sqrt(dx * dx + dy * dy) - 0.089;
              const mouth = Math.max(Math.abs(Math.sqrt(x * x + (y + 0.136) ** 2) - 0.125) - 0.029, y + 0.177);
              const lit = Math.min(mouth, eye);
              const pink = Math.max(Math.abs(x - 0.694) - 0.102, Math.abs(y + 0.134) - 0.04);
              const face = 0.018 + G * (0.065 + 0.45 * F) + 0.076 * sat((y - 0.16) * 1.9);
              const glow = 0.14 * sat(1 - 16 * lit);
              const beam = sat(0.5 - lit * scale);
              const blush = sat(0.5 - pink * scale);
              R = face + beam + glow + blush;
              H = face + 0.01 + 0.934 * beam + glow * 0.61 + 0.28 * blush;
              T = face + 0.025 + 0.78 * beam + 0.074 * blush;
            } else if (coat) {
              const diffuse = 0.802 + 0.19 * L + 0.15 * Math.max(0, L);
              const warm = sat(0.48 - L);
              const spec =
                0.055 * G + 0.48 * Math.max(0, G - 0.43) + 0.33 * F * G + 0.124 * sat((Y - 171) * 0.018);
              const k = diffuse * (1 - metal) + metal * (0.236 + 0.69 * G);
              R = oc * ((m === 0 ? red : 1) * k + spec + 0.16 * warm);
              H = oc * ((m === 0 ? green : 0.706) * k * (1 - 0.24 * warm * (1 - metal)) + spec);
              T = oc * ((m === 0 ? blue : 0.146) * k * (1 - 0.38 * warm * (1 - metal)) + spec);
            } else if (m >= 10) {
              const along = u[a] * A + u[b] * B + u[c] * C;
              const stripe =
                0.149 * sat((0.196 - Math.abs(along - 0.64)) * 7.6) +
                0.072 * sat(1 - Math.abs(along - 0.528) * 138);
              const ice = 0.035 * G + stripe - 0.12 * F;
              R = ice + 0.634 + 0.28 * along;
              H = ice + 0.775 + 0.16 * along;
              T = ice + 0.863 + 0.104 * along;
            } else {
              const refl =
                m === 4
                  ? 0.76
                  : m === 9
                    ? 0.62
                    : m === 2
                      ? 0.34
                      : m === 5
                        ? 0.165
                        : m === 1 || m === 8
                          ? 0.052
                          : 0.208;
              const steel =
                oc *
                (0.033 + 0.04 * Math.max(L, 0) + G * refl + F * (0.24 + 0.174 * G) + 0.23 * Math.max(0, G - 0.51));
              R = steel * 0.94;
              H = steel;
              T = steel * 1.074;
            }
            rgba[pos] = R * 255;
            rgba[pos + 1] = H * 255;
            rgba[pos + 2] = T * 255;
            rgba[pos + 3] = selected === part[a] ? 255 : 255 * (1 - fade);
          }
        }
      }
      const wireEnd = solo ? solo.wireFirst + solo.wireLength : wires.length;
      if (wire)
        for (let i = solo ? solo.wireFirst : 0; i < wireEnd; i += 2) {
          const a = wires[i],
            b = wires[i + 1];
          const dx = px[b] - px[a],
            dy = py[b] - py[a],
            dz = pz[b] - pz[a];
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
          const tint = mat[a] === 0 || mat[a] === 7;
          for (let j = 0; j <= steps; j++) {
            const x = Math.round(px[a] + (dx * j) / steps),
              y = Math.round(py[a] + (dy * j) / steps);
            if (x < 0 || x >= w || y < 0 || y >= h) continue;
            const p = y * w + x;
            if (depth[p] > pz[a] + (dz * j) / steps + 1.25 / scale) continue;
            rgba[p * 4] = tint ? 237 : 76;
            rgba[p * 4 + 1] = tint ? 122 : 90;
            rgba[p * 4 + 2] = tint ? 72 : 105;
            rgba[p * 4 + 3] = selected === part[a] ? 255 : 255 * (1 - fade);
          }
        }
      ctx.putImageData(bitmap, 0, 0);
    };
  };
})();
