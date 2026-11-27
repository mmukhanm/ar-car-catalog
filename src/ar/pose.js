import * as THREE from 'three';

// Оценка 3D-позы квадратного QR-маркера по 4 углам (планарная гомография + разложение K⁻¹H).
// Работает без WebXR — значит и на iOS Safari.

function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    const d = A[i][i];
    if (Math.abs(d) < 1e-12) return null;
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / d;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = s / A[i][i];
  }
  return x;
}

/** Гомография из src[i] -> dst[i] (по 4 точки). Возвращает 3x3 в виде массива строк. */
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(A, b);
  if (!h) return null;
  return [[h[0], h[1], h[2]], [h[3], h[4], h[5]], [h[6], h[7], 1]];
}

const MARKER = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]; // TL, TR, BR, BL (x вправо, y вниз)

/**
 * corners — 4 угла QR на экране [TL, TR, BR, BL] в CSS-пикселях; f — фокус в пикселях; cx, cy — центр.
 * Возвращает Matrix4 (в системе камеры three.js), где +X — вдоль верхнего края QR,
 * +Y — нормаль к листу (к камере), +Z — к нижнему краю QR. Масштаб: 1 = сторона QR.
 */
export function poseFromCorners(corners, f, cx, cy, out = new THREE.Matrix4()) {
  const Hm = homography(MARKER, corners);
  if (!Hm) return null;
  // K⁻¹ H
  const col = (j) => new THREE.Vector3((Hm[0][j] - cx * Hm[2][j]) / f, (Hm[1][j] - cy * Hm[2][j]) / f, Hm[2][j]);
  const m1 = col(0), m2 = col(1), m3 = col(2);
  let lam = 1 / Math.sqrt(m1.length() * m2.length());
  if (m3.z * lam < 0) lam = -lam;
  const r1 = m1.multiplyScalar(lam).normalize();
  const r2 = m2.multiplyScalar(lam);
  r2.sub(r1.clone().multiplyScalar(r1.dot(r2))).normalize();
  const r3 = new THREE.Vector3().crossVectors(r1, r2);
  const t = m3.multiplyScalar(lam);
  // OpenCV (x вправо, y вниз, z вперёд) -> three.js (y вверх, z назад): D = diag(1,-1,-1)
  const D = (v) => new THREE.Vector3(v.x, -v.y, -v.z);
  const ex = D(r1), ey = D(r2), ez = D(r3);
  out.makeBasis(ex, ez.clone().negate(), ey);
  out.setPosition(D(t));
  return out;
}
