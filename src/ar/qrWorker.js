import jsQR from 'jsqr';

// Распознавание QR в отдельном потоке, чтобы рендер не подтормаживал.
self.onmessage = (e) => {
  const { data, width, height, id } = e.data;
  const res = jsQR(new Uint8ClampedArray(data), width, height, { inversionAttempts: 'dontInvert' });
  if (!res) return self.postMessage({ id, found: false });
  const l = res.location;
  const p = (c) => [c.x, c.y];
  self.postMessage({ id, found: true, text: res.data, corners: [p(l.topLeftCorner), p(l.topRightCorner), p(l.bottomRightCorner), p(l.bottomLeftCorner)] });
};
