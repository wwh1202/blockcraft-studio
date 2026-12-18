import * as THREE from 'three';

/**
 * Generates a crisp circular arcane magic floor array texture (glowing concentric rings + ticks + runes)
 */
export function createFloorMagicCircleTexture(
  primaryHex = '#38bdf8',
  accentHex = '#facc15',
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Subtle radial ambient glow
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 245);
    grad.addColorStop(0, `${primaryHex}28`);
    grad.addColorStop(0.55, `${primaryHex}18`);
    grad.addColorStop(0.82, `${accentHex}15`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Outer dashed ring
    ctx.strokeStyle = primaryHex;
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp outer solid ring
    ctx.setLineDash([]);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 214, 0, Math.PI * 2);
    ctx.stroke();

    // Inner rune ticks (24 segments)
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const r1 = i % 3 === 0 ? 186 : 196;
      const r2 = 212;
      ctx.strokeStyle = i % 3 === 0 ? accentHex : primaryHex;
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      ctx.stroke();
    }

    // Inner geometric diamond / square magic seal
    ctx.strokeStyle = `${primaryHex}cc`;
    ctx.lineWidth = 3;
    [0, Math.PI / 4].forEach((offsetRot) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(offsetRot);
      const side = 205;
      ctx.strokeRect(-side / 2, -side / 2, side, side);
      ctx.restore();
    });

    // Core inner circle
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = primaryHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a vertical rotating back halo rune ring texture (like video's 琥珀符环 / 星环背饰)
 */
export function createBackHaloRingTexture(
  trimHex = '#facc15',
  glowHex = '#38bdf8',
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Outer double ring
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = glowHex;
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 14]);
    ctx.beginPath();
    ctx.arc(cx, cy, 206, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing cardinal nodes + rune bars
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = cx + Math.cos(a) * 206;
      const y = cy + Math.sin(a) * 206;
      if (i % 3 === 0) {
        ctx.fillStyle = glowHex;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = trimHex;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.strokeStyle = trimHex;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 184, cy + Math.sin(a) * 184);
        ctx.lineTo(cx + Math.cos(a) * 214, cy + Math.sin(a) * 214);
        ctx.stroke();
      }
    }

    // Inner thin ring
    ctx.strokeStyle = `${trimHex}aa`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 168, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp 16x16 Minecraft-style red/white/gold bullseye target board texture
 */
export function createTargetBoardTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Oak wood frame border
    ctx.fillStyle = '#925e2f';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(4, 4, 56, 56);
    // Concentric Minecraft pixel rings
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 10, 44, 44);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(18, 18, 28, 28);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(24, 24, 16, 16);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(28, 28, 8, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an additive star-burst muzzle flash sprite texture
 */
export function createMuzzleFlashTexture(glowHex = '#38bdf8'): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(c, c, 2, c, c, 60);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, '#fef08a');
    grad.addColorStop(0.58, `${glowHex}cc`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 4 sharp star rays
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(c, c, 58, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(c, c, 6, 58, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable diagonal iridescent enchantment/charge flowing glint texture
 */
export function createEnchantGlintTexture(
  glowHex = '#38bdf8',
  trimHex = '#facc15',
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Seamless diagonal flowing light ribbons (wrapped across tile edges)
    const drawWrappedStripe = (offset: number, width: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (let tile = -1; tile <= 1; tile++) {
        const shift = offset + tile * size;
        ctx.beginPath();
        ctx.moveTo(shift - size, 0);
        ctx.lineTo(shift + size, size * 2);
        ctx.stroke();
      }
      ctx.restore();
    };

    drawWrappedStripe(18, 22, glowHex, 0.42);
    drawWrappedStripe(20, 8, '#ffffff', 0.55);
    drawWrappedStripe(74, 18, trimHex, 0.36);
    drawWrappedStripe(76, 6, '#ffffff', 0.48);
    drawWrappedStripe(108, 12, glowHex, 0.28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.8, 1.8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp glowing weapon charge halo ring texture
 */
export function createChargeRingTexture(
  glowHex = '#38bdf8',
  trimHex = '#facc15',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(c, c, 44, c, c, 122);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.55, `${glowHex}22`);
    grad.addColorStop(0.82, `${glowHex}aa`);
    grad.addColorStop(0.92, `${trimHex}cc`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 12]);
    ctx.beginPath();
    ctx.arc(c, c, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c, c, 86, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a sharp tapered crescent blade slash arc texture for sword/scythe VFX
 */
export function createSlashCrescentTexture(
  glowHex = '#38bdf8',
  trimHex = '#facc15',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Build tapered glowing crescent by drawing outer arc minus inner offset circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 114, -Math.PI * 0.72, Math.PI * 0.72, false);
    ctx.arc(cx - 26, cy, 102, Math.PI * 0.68, -Math.PI * 0.68, true);
    ctx.closePath();

    const grad = ctx.createRadialGradient(cx + 12, cy, 32, cx, cy, 118);
    grad.addColorStop(0, `${glowHex}22`);
    grad.addColorStop(0.68, `${glowHex}dd`);
    grad.addColorStop(0.88, '#ffffff');
    grad.addColorStop(1, `${trimHex}ee`);
    ctx.fillStyle = grad;
    ctx.fill();

    // Sharp outer rim glint
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, -Math.PI * 0.56, Math.PI * 0.56);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an expanding shockwave energy ring texture for axe/hammer slams, spear thrusts, and shield bashes
 */
export function createShockwaveRingTexture(
  glowHex = '#38bdf8',
  trimHex = '#facc15',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(c, c, 48, c, c, 124);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.54, `${glowHex}18`);
    grad.addColorStop(0.76, `${glowHex}dd`);
    grad.addColorStop(0.87, '#ffffff');
    grad.addColorStop(0.95, `${trimHex}bb`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Crisp radial fracture spokes
    ctx.strokeStyle = '#ffffffaa';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 76, c + Math.sin(a) * 76);
      ctx.lineTo(c + Math.cos(a) * 116, c + Math.sin(a) * 116);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
