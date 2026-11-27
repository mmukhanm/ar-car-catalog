// Камера + распознавание QR (jsQR в Web Worker). Возвращает текст и 4 угла в координатах видео.

export class Scanner {
  constructor(video, onResult) {
    this.video = video;
    this.onResult = onResult;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.busy = false;
    this.running = false;
    this.frameId = 0;
    this.worker = null;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(window.isSecureContext ? 'Браузер не поддерживает доступ к камере.' : 'Камера доступна только по HTTPS (или на localhost).');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    await this.video.play();
    if (!this.worker) {
      this.worker = new Worker(new URL('./qrWorker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this._onWorker(e.data);
    }
    this.running = true;
    this._tick();
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  _tick = () => {
    if (!this.running) return;
    const v = this.video;
    if (!this.busy && v.readyState >= 2 && v.videoWidth) {
      const maxDim = 720;
      const s = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
      const w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
      if (this.canvas.width !== w) { this.canvas.width = w; this.canvas.height = h; }
      this.ctx.drawImage(v, 0, 0, w, h);
      const img = this.ctx.getImageData(0, 0, w, h);
      this.busy = true;
      this.scale = s;
      this.worker.postMessage({ data: img.data.buffer, width: w, height: h, id: ++this.frameId }, [img.data.buffer]);
    }
    requestAnimationFrame(this._tick);
  };

  _onWorker(msg) {
    this.busy = false;
    if (!this.running) return;
    if (!msg.found) return this.onResult(null);
    const k = 1 / this.scale;
    this.onResult({ text: msg.text, corners: msg.corners.map(([x, y]) => [x * k, y * k]) });
  }
}
