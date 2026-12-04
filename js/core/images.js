// images.js — browser-only image helpers (canvas). Not imported by tests.
//
//   const src = await loadImageFile(file);           // ImageBitmap or <img>, EXIF-rotated when possible
//   const blob = await processImage(src, { maxSize: 256, removeWhite: true, cropToContent: true });
//   releaseImage(src);                                // when you no longer need to re-process
//
// Errors are StoreError (code INVALID_IMAGE | IMAGE_TOO_BIG | IMAGE_FAILED) with friendly Korean messages.

import { StoreError } from './store.js';
import { LIMITS } from './catalog.js';

export const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const WORK_MAX = 1024; // intermediate resolution cap (memory safety on phones)
const WHITE_HI = 225;
const WHITE_LO = 200;

const err = (code, message) => new StoreError(code, message);

/**
 * Read a user-picked file into a drawable source.
 * @param {File|Blob} file
 * @returns {Promise<ImageBitmap|HTMLImageElement>}
 */
export async function loadImageFile(file) {
  if (!file || typeof file.size !== 'number') throw err('INVALID_IMAGE', '그림 파일을 골라줘.');
  if (file.type && !file.type.startsWith('image/')) throw err('INVALID_IMAGE', '그림 파일만 쓸 수 있어.');
  if (file.size === 0) throw err('INVALID_IMAGE', '빈 파일이야. 다른 그림을 골라줘.');
  if (file.size > MAX_INPUT_BYTES) throw err('IMAGE_TOO_BIG', '그림이 너무 커. 15MB보다 작은 그림을 골라줘.');

  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        // fall through to <img> (e.g. HEIC on some browsers fails here but may work below)
      }
    }
  }
  try {
    return await loadWithImgElement(file);
  } catch (e) {
    // Galaxy "고효율 사진" (HEIC/HEIF) can't be decoded by Chrome: say what to do instead (review L5).
    if (isHeif(file)) throw err('INVALID_IMAGE', "이 사진 형식은 열 수 없어. 카메라 설정에서 '고효율 사진'을 끄거나 스크린샷으로 해볼래?");
    throw e;
  }
}

function isHeif(file) {
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  return /^image\/hei[cf](-sequence)?$/.test(type) || /\.hei[cf]$/.test(name);
}

// Fewer visible pixels than this (after white removal) = nothing to see.
const MIN_VISIBLE = 64;
const MIN_VISIBLE_RATIO = 0.0005;

function loadWithImgElement(file) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
      reject(err('IMAGE_FAILED', '이 기기에서는 그림을 열 수 없어.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(err('INVALID_IMAGE', '그림을 열 수 없어. 다른 그림을 골라줘.'));
    };
    img.src = url;
  });
}

/** Free an ImageBitmap (no-op for <img>). */
export function releaseImage(source) {
  try {
    if (source && typeof source.close === 'function') source.close();
  } catch { /* ignore */ }
}

function sizeOf(source) {
  const w = source.naturalWidth || source.width || 0;
  const h = source.naturalHeight || source.height || 0;
  return { w, h };
}

function makeCanvas(w, h) {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  throw err('IMAGE_FAILED', '이 기기에서는 그림을 만들 수 없어.');
}

function context2d(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw err('IMAGE_FAILED', '그림을 만들 수 없어. 다시 해볼래?');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

function canvasToPng(canvas) {
  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(err('IMAGE_FAILED', '그림을 저장할 수 없어. 다시 해볼래?'))), 'image/png');
  });
}

/** White paper → transparent: min(r,g,b) > 225 → alpha 0; 200–225 → feathered alpha. */
function removeWhitePixels(data) {
  for (let i = 0; i < data.length; i += 4) {
    const m = Math.min(data[i], data[i + 1], data[i + 2]);
    if (m > WHITE_HI) data[i + 3] = 0;
    else if (m > WHITE_LO) data[i + 3] = Math.round((data[i + 3] * (WHITE_HI - m)) / (WHITE_HI - WHITE_LO));
  }
}

/** Bounding box of pixels with alpha > 16 (+ `count` of them), or null if the image is empty. */
function contentBox(data, w, h) {
  let minX = w, minY = h, maxX = -1, maxY = -1, count = 0;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > 16) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, count };
}

/**
 * Downscale / clean up an image and return a PNG Blob.
 * @param {ImageBitmap|HTMLImageElement|HTMLCanvasElement} source
 * @param {{ maxSize?: number, removeWhite?: boolean, cropToContent?: boolean, circle?: boolean }} opts
 *   maxSize: longest side of the output (256 for stickers, 512 for characters).
 *   circle: output is a maxSize×maxSize square with a circular mask (center crop).
 * @returns {Promise<Blob>} image/png, guaranteed ≤ 2 MB
 */
export async function processImage(source, { maxSize = 256, removeWhite = true, cropToContent = true, circle = false } = {}) {
  try {
    const { w: sw, h: sh } = sizeOf(source);
    if (!sw || !sh) throw err('INVALID_IMAGE', '그림을 읽을 수 없어. 다른 그림을 골라줘.');

    // 1) draw at a bounded working size
    const k = Math.min(1, WORK_MAX / Math.max(sw, sh));
    const work = makeCanvas(sw * k, sh * k);
    const wctx = context2d(work);
    wctx.drawImage(source, 0, 0, work.width, work.height);

    // 2) white removal + content box
    let box = { x: 0, y: 0, w: work.width, h: work.height };
    if (removeWhite || cropToContent) {
      const img = wctx.getImageData(0, 0, work.width, work.height);
      if (removeWhite) {
        removeWhitePixels(img.data);
        wctx.putImageData(img, 0, 0);
      }
      const b = contentBox(img.data, work.width, work.height);
      // Nothing (or almost nothing) left to see: an all-white or very pale picture would become an
      // invisible sticker/character (review L4).
      if (!b || b.count < Math.max(MIN_VISIBLE, work.width * work.height * MIN_VISIBLE_RATIO)) {
        throw err('IMAGE_FAILED', removeWhite
          ? '그림이 너무 하얘서 안 보여. 진한 색으로 그려볼래?'
          : '그림이 비어 있어서 안 보여. 다른 그림을 골라줘.');
      }
      if (cropToContent) {
        if (b) {
          const pad = Math.round(Math.max(b.w, b.h) * 0.04);
          const x = Math.max(0, b.x - pad);
          const y = Math.max(0, b.y - pad);
          box = { x, y, w: Math.min(work.width - x, b.w + pad * 2), h: Math.min(work.height - y, b.h + pad * 2) };
        }
      }
    }

    // 3) final size (circle → centered square)
    let out = await renderOutput(work, box, maxSize, circle);
    for (let scale = 0.75; out.size > LIMITS.imageBytesMax && scale > 0.2; scale *= 0.75) {
      out = await renderOutput(work, box, Math.round(maxSize * scale), circle);
    }
    if (out.size > LIMITS.imageBytesMax) throw err('IMAGE_TOO_BIG', '그림이 너무 복잡해. 다른 그림으로 해볼래?');
    return out;
  } catch (e) {
    if (e instanceof StoreError) throw e;
    throw err('IMAGE_FAILED', '그림을 만드는 중에 문제가 생겼어. 다른 그림으로 해볼래?');
  }
}

async function renderOutput(work, box, maxSize, circle) {
  let { x, y, w, h } = box;
  if (circle) {
    const side = Math.min(w, h);
    x += (w - side) / 2;
    y += (h - side) / 2;
    w = side;
    h = side;
  }
  const k = Math.min(1, maxSize / Math.max(w, h));
  const canvas = makeCanvas(circle ? Math.min(maxSize, w) : w * k, circle ? Math.min(maxSize, h) : h * k);
  const ctx = context2d(canvas);
  if (circle) {
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }
  ctx.drawImage(work, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvasToPng(canvas);
}
