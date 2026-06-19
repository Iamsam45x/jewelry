const products = {
  necklace: [
    { id: 'neck4', src: '/static/images/neck4.png' },
    { id: 'neck3', src: '/static/images/neck3.png' },
    { id: 'neck2', src: '/static/images/neck2.png' },
    { id: 'neck1', src: '/static/images/neck1.png' },
  ],
  earrings: [
    { id: 'ear9', src: '/static/images/ear9.png' },
    { id: 'ear7', src: '/static/images/ear7.png' },
    { id: 'ear5', src: '/static/images/ear5.png' },
    { id: 'ear6', src: '/static/images/ear6.png' },
  ],
};

const MODEL_URL = '/static/models/';
let detectionInProgress = false;
let lastDetectTime = 0;

let currentMode = 'necklace';
let activeProduct = products.necklace[2];
let isRunning = false;
let jewelryImg = new Image();
let detectorReady = false;
let cameraReady = false;
let video = null;
let canvas = null;
let ctx = null;
let animFrameId = null;
let faceBox = null;

async function init() {
  video = document.getElementById('video');
  canvas = document.getElementById('canvas');
  ctx = canvas.getContext('2d');

  loadProducts(currentMode);

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentMode = btn.dataset.mode;
      activeProduct = products[currentMode][0];
      loadProducts(currentMode);
      selectProduct(activeProduct.id);
    });
  });

  document.getElementById('start-btn').addEventListener('click', toggleTryOn);
  selectProduct(activeProduct.id);

  try {
    updateStatus('Requesting camera...');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    video.srcObject = stream;

    await new Promise((resolve) => {
      video.onloadedmetadata = () => {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        resolve();
      };
      video.play();
      if (video.readyState >= 2) {
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        resolve();
      }
    });

    cameraReady = true;
    updateStatus('Loading face detector...');

    await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
    detectorReady = true;

    updateStatus('Ready - press Start Try-On');
    previewLoop();
  } catch (err) {
    console.error('Init error:', err);
    updateStatus('Error: ' + err.message);
    drawFallback();
  }
}

function loadProducts(mode) {
  const container = document.getElementById('product-selector');
  container.innerHTML = '';
  products[mode].forEach((p) => {
    const div = document.createElement('div');
    div.className = 'product-thumb';
    div.dataset.id = p.id;
    div.innerHTML = `<img src="${p.src}" alt="${p.id}" />`;
    div.addEventListener('click', () => selectProduct(p.id));
    container.appendChild(div);
  });
}

function selectProduct(id) {
  document.querySelectorAll('.product-thumb').forEach((t) => t.classList.remove('active'));
  const thumb = document.querySelector(`.product-thumb[data-id="${id}"]`);
  if (thumb) thumb.classList.add('active');

  const all = products[currentMode];
  const found = all.find((p) => p.id === id);
  if (!found) return;
  activeProduct = found;

  const img = new Image();
  img.onload = () => { jewelryImg = img; };
  img.onerror = () => console.error('Failed to load:', found.src);
  img.src = found.src;
}

function toggleTryOn() {
  if (!detectorReady) { updateStatus('Face detector not ready'); return; }
  if (!cameraReady) { updateStatus('Camera not ready'); return; }

  isRunning = !isRunning;
  document.getElementById('start-btn').textContent = isRunning ? 'Stop' : 'Start Try-On';

  if (isRunning) {
    updateStatus('Detecting...');
  } else {
    faceBox = null;
    updateStatus('Paused');
  }
}

async function detectFace() {
  if (detectionInProgress) return;
  detectionInProgress = true;
  try {
    const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
    const result = await faceapi.detectSingleFace(video, options);
    faceBox = result ? result.box : null;
    updateStatus(result ? 'Face detected' : 'No face detected');
  } catch (e) {
    console.warn('Detection error:', e);
  }
  detectionInProgress = false;
}

function previewLoop() {
  if (!cameraReady) return;

  drawVideo();

  const now = performance.now();
  if (isRunning && now - lastDetectTime > 100 && !detectionInProgress) {
    lastDetectTime = now;
    detectFace();
  }

  if (faceBox && jewelryImg.complete && jewelryImg.naturalWidth > 0) {
    drawJewelry();
  }

  animFrameId = requestAnimationFrame(previewLoop);
}

function drawVideo() {
  const w = canvas.width;
  const h = canvas.height;

  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  if (video.readyState >= 2) {
    ctx.drawImage(video, 0, 0, w, h);
  }
  ctx.restore();
}

function drawJewelry() {
  if (!faceBox) return;

  const w = canvas.width;
  const h = canvas.height;
  const vw = video.videoWidth || w;
  const vh = video.videoHeight || h;

  const fw = faceBox.width * (w / vw);
  const fh = faceBox.height * (h / vh);
  const fx = faceBox.x * (w / vw);
  const fy = faceBox.y * (h / vh);
  const mx = w - fx - fw;

  if (currentMode === 'necklace') {
    drawNecklace(fw, fh, mx, fy);
  } else {
    drawEarrings(fw, fh, mx, fy);
  }
}

function drawNecklace(faceW, faceH, mx, faceY) {
  const aspect = jewelryImg.naturalHeight / jewelryImg.naturalWidth;
  const neckW = faceW * 1.2;
  const neckH = neckW * aspect;
  const cx = mx + faceW / 2;
  const x = cx - neckW / 2 - 12;
  const y = faceY + faceH * 0.92;
  ctx.drawImage(jewelryImg, x, y, neckW, neckH);
}

function drawEarrings(faceW, faceH, mx, faceY) {
  const aspect = jewelryImg.naturalWidth / jewelryImg.naturalHeight;
  const earH = faceH / 3;
  const earW = earH * aspect;

  const leftX = mx - earW * 0.5;
  const leftY = faceY + faceH * 0.48;
  ctx.drawImage(jewelryImg, leftX, leftY, earW, earH);

  const rightX = mx + faceW - earW * 0.5;
  const rightY = faceY + faceH * 0.48;
  ctx.drawImage(jewelryImg, rightX, rightY, earW, earH);
}

function drawFallback() {
  const w = canvas.width || 640;
  const h = canvas.height || 480;
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#666';
  ctx.font = '18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Camera unavailable', w / 2, h / 2);
}

function updateStatus(msg) {
  const el = document.getElementById('detection-status');
  if (el) el.textContent = msg;
}

document.addEventListener('DOMContentLoaded', init);
