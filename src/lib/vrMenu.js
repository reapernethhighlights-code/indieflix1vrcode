import * as THREE from 'three';

// The floating VR menu: a canvas painted each time something changes and
// mapped onto a plane inside the theatre. Hit testing converts a raycast UV
// into the menu button the user is pointing at.

const W = 1200;
const H = 700;

export const VR_MENU_PAGE_SIZE = 4;
export const VR_MENU_WIDTH = 2;
export const VR_MENU_HEIGHT = (VR_MENU_WIDTH * H) / W;

const LEFT_X = 40;
const LEFT_W = 660;
const RIGHT_X = 730;
const RIGHT_W = 430;
const ROW_TOP = 146;
const ROW_H = 82;
const ROW_GAP = 8;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function brandChannels() {
  let raw = '357 92% 47%';
  if (typeof window !== 'undefined') {
    const value = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();
    if (value) raw = value;
  }
  const [h, s, l] = raw.split(/\s+/);
  return { h: h || '357', s: s || '92%', l: l || '47%' };
}

function accent(alpha) {
  const { h, s, l } = brandChannels();
  return alpha == null ? `hsl(${h}, ${s}, ${l})` : `hsla(${h}, ${s}, ${l}, ${alpha})`;
}

function ink(alpha) {
  return `rgba(255, 255, 255, ${alpha})`;
}

function path(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fit(ctx, text, max) {
  const value = String(text ?? '');
  if (ctx.measureText(value).width <= max) return value;
  let trimmed = value;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > max) trimmed = trimmed.slice(0, -1);
  return `${trimmed}…`;
}

function clock(value) {
  if (!isFinite(value) || value < 0) return '0:00';
  const m = Math.floor(value / 60);
  const s = Math.floor(value % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createVrMenu() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(VR_MENU_WIDTH, VR_MENU_HEIGHT),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false })
  );
  mesh.renderOrder = 10;

  let regions = [];
  let hover = null;
  let lastKey = '';
  let state = null;

  function keyOf(s) {
    return [
      s.title,
      s.episodes.length,
      s.episodes.map(e => e.name).join('\u0001'),
      s.index,
      s.page,
      s.playing,
      s.muted,
      Math.round(s.time * 4),
      Math.round(s.duration),
      s.hasMore,
      s.mode,
      hover
    ].join('\u0002');
  }

  function button(id, x, y, w, h, text, opts = {}) {
    const { disabled = false, active = false, small = false } = opts;
    const hot = hover === id && !disabled;
    path(ctx, x, y, w, h, small ? 12 : 16);
    ctx.fillStyle = disabled ? ink(0.03) : active ? accent(0.24) : hot ? ink(0.16) : ink(0.07);
    ctx.fill();
    if (hot || active) {
      path(ctx, x, y, w, h, small ? 12 : 16);
      ctx.strokeStyle = hot ? accent(0.95) : accent(0.55);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.fillStyle = disabled ? ink(0.22) : '#ffffff';
    ctx.font = `600 ${small ? 18 : 22}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
    if (!disabled) regions.push({ id, x, y, w, h });
  }

  function label(text, x, y) {
    ctx.fillStyle = ink(0.4);
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText(text, x, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  function paint() {
    const s = state;
    if (!s) return;
    regions = [];
    ctx.clearRect(0, 0, W, H);

    // glass panel
    path(ctx, 2, 2, W - 4, H - 4, 42);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(18, 19, 26, 0.97)');
    bg.addColorStop(1, 'rgba(7, 8, 12, 0.97)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const glow = ctx.createRadialGradient(90, -50, 10, 90, -50, 640);
    glow.addColorStop(0, accent(0.34));
    glow.addColorStop(1, accent(0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    path(ctx, 2, 2, W - 4, H - 4, 42);
    ctx.strokeStyle = accent(0.55);
    ctx.lineWidth = 3;
    ctx.stroke();

    // header
    ctx.fillStyle = accent();
    ctx.font = `700 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText('VR CINEMA', 48, 46);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(fit(ctx, s.title || 'Your theatre', 780), 48, 88);
    ctx.fillStyle = ink(0.08);
    ctx.fillRect(40, 108, W - 80, 2);

    label('MOVIE SELECTION', LEFT_X, 136);
    label('PLAYBACK', RIGHT_X, 136);

    // movie list
    const pages = Math.max(1, Math.ceil(s.episodes.length / VR_MENU_PAGE_SIZE));
    const page = Math.min(Math.max(0, s.page), pages - 1);
    for (let i = 0; i < VR_MENU_PAGE_SIZE; i++) {
      const abs = page * VR_MENU_PAGE_SIZE + i;
      const episode = s.episodes[abs];
      const y = ROW_TOP + i * (ROW_H + ROW_GAP);
      const active = !!episode && abs === s.index;
      const hot = hover === `ep:${abs}` && !!episode;

      path(ctx, LEFT_X, y, LEFT_W, ROW_H, 16);
      ctx.fillStyle = active ? accent(0.18) : hot ? ink(0.14) : ink(0.05);
      ctx.fill();
      if (active || hot) {
        path(ctx, LEFT_X, y, LEFT_W, ROW_H, 16);
        ctx.strokeStyle = active ? accent(0.85) : accent(0.6);
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      if (!episode) {
        ctx.fillStyle = ink(0.14);
        ctx.font = `500 22px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('—', LEFT_X + 32, y + ROW_H / 2 + 2);
        continue;
      }

      if (active) {
        path(ctx, LEFT_X, y + 16, 5, ROW_H - 32, 2.5);
        ctx.fillStyle = accent();
        ctx.fill();
      }

      ctx.fillStyle = ink(active ? 0.9 : 0.4);
      ctx.font = `700 18px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(abs + 1).padStart(2, '0'), LEFT_X + 26, y + ROW_H / 2 + 1);

      ctx.fillStyle = '#ffffff';
      ctx.font = `600 24px ${FONT}`;
      ctx.fillText(fit(ctx, episode.name, LEFT_W - 130), LEFT_X + 78, y + ROW_H / 2 + 2);

      regions.push({ id: `ep:${abs}`, x: LEFT_X, y, w: LEFT_W, h: ROW_H });
    }

    if (pages > 1) {
      button('pagePrev', LEFT_X, 512, 130, 50, '‹ Prev', { disabled: page === 0, small: true });
      button('pageNext', LEFT_X + 140, 512, 130, 50, 'Next ›', { disabled: page >= pages - 1, small: true });
      ctx.fillStyle = ink(0.45);
      ctx.font = `600 16px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Page ${page + 1} of ${pages}`, LEFT_X + 300, 538);
    }

    // playback controls
    const hasNext = s.index < s.episodes.length - 1 || s.hasMore;
    button('prev', RIGHT_X, 146, 136, 92, 'Prev', { disabled: s.index <= 0 });
    button('playpause', RIGHT_X + 145, 146, 136, 92, s.playing ? 'Pause' : 'Play', { active: s.playing });
    button('next', RIGHT_X + 290, 146, 136, 92, 'Next', { disabled: !hasNext });
    button('back10', RIGHT_X, 248, 136, 92, '-10s');
    button('fwd10', RIGHT_X + 145, 248, 136, 92, '+10s');
    button('mute', RIGHT_X + 290, 248, 136, 92, s.muted ? 'Unmute' : 'Mute');
    button('exit', RIGHT_X, 350, RIGHT_W, 92, 'Back to player');

    // mode hint
    const hint = s.mode === 'cardboard'
      ? 'Look at a button and hold your gaze for 5 seconds to select it.'
      : 'Point a controller at the panel and press the trigger to select.';
    path(ctx, RIGHT_X, 452, RIGHT_W, 92, 16);
    ctx.fillStyle = ink(0.04);
    ctx.fill();
    ctx.fillStyle = ink(0.55);
    ctx.font = `500 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const words = hint.split(' ');
    const lines = [];
    let line = '';
    words.forEach(word => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > RIGHT_W - 56 && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    lines.slice(0, 2).forEach((text, i) => {
      ctx.fillText(text, RIGHT_X + 28, 452 + 32 + i * 24);
    });

    // progress
    const duration = s.duration || 0;
    const ratio = duration > 0 ? Math.min(1, Math.max(0, s.time / duration)) : 0;
    const trackY = 596;
    const trackW = W - 80;
    path(ctx, 40, trackY, trackW, 14, 7);
    ctx.fillStyle = ink(0.14);
    ctx.fill();
    if (ratio > 0) {
      path(ctx, 40, trackY, Math.max(14, trackW * ratio), 14, 7);
      ctx.fillStyle = accent();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(40 + trackW * ratio, trackY + 7, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    regions.push({ id: 'seek', x: 40, y: trackY - 22, w: trackW, h: 58 });

    ctx.fillStyle = ink(0.6);
    ctx.font = `600 18px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText(clock(s.time), 40, 656);
    ctx.textAlign = 'right';
    ctx.fillText(clock(duration), W - 40, 656);

    lastKey = keyOf(s);
    texture.needsUpdate = true;
  }

  function draw(next) {
    state = next;
    if (keyOf(next) === lastKey) return false;
    paint();
    return true;
  }

  function setHover(id) {
    if (hover === id) return;
    hover = id;
    if (state) paint();
  }

  function hitTest(u, v) {
    if (!regions.length) return null;
    const x = u * W;
    const y = (1 - v) * H;
    for (let i = regions.length - 1; i >= 0; i--) {
      const r = regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { ...r, hitX: x };
    }
    return null;
  }

  return { mesh, draw, setHover, hitTest };
}
