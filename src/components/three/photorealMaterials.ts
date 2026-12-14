import * as THREE from 'three';

export interface PhotorealTextureSet {
  skinAlbedo: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  wearAlbedo: THREE.CanvasTexture;
  wearNormal: THREE.CanvasTexture;
  dispose: () => void;
}

export interface PhotorealMaterialSet {
  skin: THREE.MeshPhysicalMaterial;
  veinSkin: THREE.MeshPhysicalMaterial;
  tendonSkin: THREE.MeshPhysicalMaterial;
  lip: THREE.MeshPhysicalMaterial;
  wear: THREE.MeshPhysicalMaterial;
  wearSeam: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  eyeWhite: THREE.MeshStandardMaterial;
  eyeDark: THREE.MeshStandardMaterial;
  textures: PhotorealTextureSet | null;
  dispose: () => void;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates procedural PBR skin maps (albedo + capillary/vein undertones,
 * tangent-space micro-pore normal map, sweat sheen roughness map) and
 * matte charcoal compression wear twill + fold normal textures.
 */
export function createPhotorealTextureSet(
  maxAnisotropy = 4
): PhotorealTextureSet | null {
  if (typeof document === 'undefined') return null;

  const configure = (
    tex: THREE.CanvasTexture,
    isColor: boolean,
    repeatX = 1,
    repeatY = 1
  ) => {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 8);
    tex.needsUpdate = true;
    return tex;
  };

  // 1. Skin Albedo (512x512)
  const skinSize = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = skinSize;
  albedoCanvas.height = skinSize;
  const aCtx = albedoCanvas.getContext('2d');
  const heightField = new Float32Array(skinSize * skinSize);

  if (aCtx) {
    const baseGrad = aCtx.createLinearGradient(0, 0, 0, skinSize);
    baseGrad.addColorStop(0, '#c78a6a');
    baseGrad.addColorStop(0.5, '#be8061');
    baseGrad.addColorStop(1, '#b67859');
    aCtx.fillStyle = baseGrad;
    aCtx.fillRect(0, 0, skinSize, skinSize);

    // Subtle organic dermal melanin & capillary warmth variation
    for (let i = 0; i < 620; i++) {
      const cx = hash2(i, 1.3) * skinSize;
      const cy = hash2(i, 7.9) * skinSize;
      const r = 10 + hash2(i, 13.7) * 28;
      const warm = hash2(i, 19.1) > 0.45;
      const grad = aCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(
        0,
        warm ? 'rgba(196, 108, 86, 0.08)' : 'rgba(154, 103, 77, 0.07)'
      );
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(cx, cy, r, 0, Math.PI * 2);
      aCtx.fill();
    }

    // Subtle subcutaneous vein undertones
    aCtx.save();
    aCtx.lineCap = 'round';
    aCtx.lineJoin = 'round';
    for (let v = 0; v < 20; v++) {
      const startX = hash2(v, 31.2) * skinSize;
      const startY = hash2(v, 41.8) * skinSize;
      aCtx.strokeStyle = 'rgba(66, 98, 114, 0.13)';
      aCtx.lineWidth = 2.4 + hash2(v, 53.1) * 2.1;
      aCtx.beginPath();
      aCtx.moveTo(startX, startY);
      let px = startX;
      let py = startY;
      for (let s = 1; s <= 5; s++) {
        px += (hash2(v * 9 + s, 61.4) - 0.5) * 42;
        py += 24 + hash2(v * 9 + s, 73.2) * 32;
        aCtx.lineTo(px, py);
      }
      aCtx.stroke();
    }
    aCtx.restore();

    for (let y = 0; y < skinSize; y++) {
      const rowOffset = y * skinSize;
      for (let x = 0; x < skinSize; x++) {
        const n1 = hash2(x * 0.55, y * 0.55);
        const n2 = hash2(x * 1.37 + 17, y * 1.37 + 29);
        const fineGrain = (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.18;
        const poreSeed = hash2(Math.floor(x / 3), Math.floor(y / 3));
        const px = (x % 3) - 1;
        const py = (y % 3) - 1;
        const poreDist = px * px + py * py;
        const poreDip =
          poreSeed > 0.52 ? -0.36 * Math.exp(-poreDist * 1.25) : 0;
        const crease =
          Math.sin(x * 0.18 + y * 0.08 + n1 * 1.5) * 0.08 +
          Math.sin(x * 0.09 - y * 0.21) * 0.06;
        heightField[rowOffset + x] = 0.5 + fineGrain + poreDip + crease;
      }
    }

    const imgData = aCtx.getImageData(0, 0, skinSize, skinSize);
    const pixels = imgData.data;
    for (let i = 0; i < skinSize * skinSize; i++) {
      const h = heightField[i];
      const mod = 1 + (h - 0.5) * 0.085;
      const idx = i * 4;
      pixels[idx] = Math.min(255, Math.max(0, pixels[idx] * mod));
      pixels[idx + 1] = Math.min(255, Math.max(0, pixels[idx + 1] * mod));
      pixels[idx + 2] = Math.min(255, Math.max(0, pixels[idx + 2] * mod));
    }
    aCtx.putImageData(imgData, 0, 0);
  }

  // 2. Tangent-Space Skin Pore Normal Map (Sobel filter)
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = skinSize;
  normalCanvas.height = skinSize;
  const nCtx = normalCanvas.getContext('2d');
  if (nCtx) {
    const nData = nCtx.createImageData(skinSize, skinSize);
    const np = nData.data;
    const strength = 2.55;
    for (let y = 0; y < skinSize; y++) {
      const yUp = (y - 1 + skinSize) % skinSize;
      const yDn = (y + 1) % skinSize;
      for (let x = 0; x < skinSize; x++) {
        const xLt = (x - 1 + skinSize) % skinSize;
        const xRt = (x + 1) % skinSize;
        const hL = heightField[y * skinSize + xLt];
        const hR = heightField[y * skinSize + xRt];
        const hU = heightField[yUp * skinSize + x];
        const hD = heightField[yDn * skinSize + x];
        const dx = (hL - hR) * strength;
        const dy = (hU - hD) * strength;
        const dz = 1.0;
        const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        const idx = (y * skinSize + x) * 4;
        np[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
        np[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
        np[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
        np[idx + 3] = 255;
      }
    }
    nCtx.putImageData(nData, 0, 0);
  }

  // 3. Sweat & Skin Pore Roughness Map
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = skinSize;
  roughCanvas.height = skinSize;
  const rCtx = roughCanvas.getContext('2d');
  if (rCtx) {
    const rData = rCtx.createImageData(skinSize, skinSize);
    const rp = rData.data;
    for (let y = 0; y < skinSize; y++) {
      for (let x = 0; x < skinSize; x++) {
        const i = y * skinSize + x;
        const h = heightField[i];
        const sweatPatch =
          0.5 +
          0.5 *
            Math.sin(x * 0.025 + Math.cos(y * 0.02) * 1.6) *
            Math.cos(y * 0.03);
        const roughVal = THREE.MathUtils.clamp(
          0.44 - sweatPatch * 0.14 - (h - 0.5) * 0.16,
          0.24,
          0.62
        );
        const c = Math.round(roughVal * 255);
        const idx = i * 4;
        rp[idx] = c;
        rp[idx + 1] = c;
        rp[idx + 2] = c;
        rp[idx + 3] = 255;
      }
    }
    rCtx.putImageData(rData, 0, 0);
  }

  // 4. Matte Charcoal Athletic Compression Wear Albedo & Realistic Fold Normal Map
  const clothSize = 256;
  const wearCanvas = document.createElement('canvas');
  wearCanvas.width = clothSize;
  wearCanvas.height = clothSize;
  const wCtx = wearCanvas.getContext('2d');
  const clothHeight = new Float32Array(clothSize * clothSize);

  if (wCtx) {
    wCtx.fillStyle = '#1b1f24';
    wCtx.fillRect(0, 0, clothSize, clothSize);

    for (let y = 0; y < clothSize; y++) {
      for (let x = 0; x < clothSize; x++) {
        const twill = Math.sin((x + y) * 1.45) * 0.14;
        const fold =
          Math.sin(y * 0.14 + Math.sin(x * 0.04) * 2.2) * 0.26 +
          Math.sin(x * 0.07 - y * 0.11) * 0.15;
        clothHeight[y * clothSize + x] = 0.5 + twill + fold;
      }
    }

    const wData = wCtx.getImageData(0, 0, clothSize, clothSize);
    const wp = wData.data;
    for (let i = 0; i < clothSize * clothSize; i++) {
      const h = clothHeight[i];
      const delta = (h - 0.5) * 14;
      const idx = i * 4;
      wp[idx] = Math.min(255, Math.max(0, 27 + delta));
      wp[idx + 1] = Math.min(255, Math.max(0, 31 + delta));
      wp[idx + 2] = Math.min(255, Math.max(0, 36 + delta * 1.1));
    }
    wCtx.putImageData(wData, 0, 0);
  }

  const wearNormCanvas = document.createElement('canvas');
  wearNormCanvas.width = clothSize;
  wearNormCanvas.height = clothSize;
  const wnCtx = wearNormCanvas.getContext('2d');
  if (wnCtx) {
    const wnData = wnCtx.createImageData(clothSize, clothSize);
    const wnp = wnData.data;
    for (let y = 0; y < clothSize; y++) {
      const yUp = (y - 1 + clothSize) % clothSize;
      const yDn = (y + 1) % clothSize;
      for (let x = 0; x < clothSize; x++) {
        const xLt = (x - 1 + clothSize) % clothSize;
        const xRt = (x + 1) % clothSize;
        const dx =
          (clothHeight[y * clothSize + xLt] -
            clothHeight[y * clothSize + xRt]) *
          2.1;
        const dy =
          (clothHeight[yUp * clothSize + x] -
            clothHeight[yDn * clothSize + x]) *
          2.1;
        const dz = 1.0;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        const idx = (y * clothSize + x) * 4;
        wnp[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
        wnp[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
        wnp[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
        wnp[idx + 3] = 255;
      }
    }
    wnCtx.putImageData(wnData, 0, 0);
  }

  const skinAlbedo = configure(new THREE.CanvasTexture(albedoCanvas), true, 2, 2);
  const skinNormal = configure(new THREE.CanvasTexture(normalCanvas), false, 2, 2);
  const skinRoughness = configure(
    new THREE.CanvasTexture(roughCanvas),
    false,
    2,
    2
  );
  const wearAlbedo = configure(new THREE.CanvasTexture(wearCanvas), true, 2, 2);
  const wearNormal = configure(
    new THREE.CanvasTexture(wearNormCanvas),
    false,
    2,
    2
  );

  return {
    skinAlbedo,
    skinNormal,
    skinRoughness,
    wearAlbedo,
    wearNormal,
    dispose: () => {
      skinAlbedo.dispose();
      skinNormal.dispose();
      skinRoughness.dispose();
      wearAlbedo.dispose();
      wearNormal.dispose();
    },
  };
}

/**
 * Injects warm Subsurface Scattering (wrap diffuse + dermal rim backscatter)
 * into MeshPhysicalMaterial while preserving PBR shadows, clearcoat sweat sheen,
 * and RoomEnvironment reflections.
 */
export function attachSubsurfaceScatteringShader(
  mat: THREE.MeshPhysicalMaterial
): void {
  mat.customProgramCacheKey = () => 'photoreal-human-sss-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssColor = { value: new THREE.Color(0xd9442a) };
    shader.uniforms.uSssIntensity = { value: 0.34 };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uSssColor;
      uniform float uSssIntensity;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      vec3 sssViewDir = normalize(vViewPosition);
      float sssFresnel = pow(1.0 - clamp(dot(normal, sssViewDir), 0.0, 1.0), 2.5);
      float sssWrap = clamp(0.42 + 0.58 * dot(normal, normalize(vec3(0.15, 0.85, -0.35))), 0.0, 1.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * uSssColor * (sssWrap * 0.28 + sssFresnel * 0.52) * uSssIntensity;`
    );
  };
}

export function createPhotorealMaterials(
  maxAnisotropy = 4
): PhotorealMaterialSet {
  const textures = createPhotorealTextureSet(maxAnisotropy);

  const skin = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.skinAlbedo ?? null,
    normalMap: textures?.skinNormal ?? null,
    normalScale: new THREE.Vector2(0.44, 0.44),
    roughnessMap: textures?.skinRoughness ?? null,
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    clearcoatNormalMap: textures?.skinNormal ?? null,
    clearcoatNormalScale: new THREE.Vector2(0.3, 0.3),
    ior: 1.43,
    specularIntensity: 0.68,
    sheen: 0.24,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xffcbb6),
  });
  attachSubsurfaceScatteringShader(skin);

  const veinSkin = new THREE.MeshPhysicalMaterial({
    color: 0xe6d4cf,
    map: textures?.skinAlbedo ?? null,
    normalMap: textures?.skinNormal ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: textures?.skinRoughness ?? null,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.54,
    clearcoatRoughness: 0.16,
    ior: 1.44,
    specularIntensity: 0.74,
  });
  attachSubsurfaceScatteringShader(veinSkin);

  const tendonSkin = new THREE.MeshPhysicalMaterial({
    color: 0xf6ebe4,
    map: textures?.skinAlbedo ?? null,
    normalMap: textures?.skinNormal ?? null,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.36,
    clearcoatRoughness: 0.24,
    ior: 1.42,
  });
  attachSubsurfaceScatteringShader(tendonSkin);

  const lip = new THREE.MeshPhysicalMaterial({
    color: 0xa46257,
    roughness: 0.46,
    clearcoat: 0.3,
    clearcoatRoughness: 0.28,
  });

  // Sleek matte charcoal-black athletic compression wear
  const wear = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.wearAlbedo ?? null,
    normalMap: textures?.wearNormal ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.84,
    metalness: 0.03,
    sheen: 0.58,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0x4b5563),
  });

  const wearSeam = new THREE.MeshStandardMaterial({
    color: 0x11151a,
    roughness: 0.76,
    metalness: 0.08,
  });

  const hair = new THREE.MeshStandardMaterial({
    color: 0x171412,
    roughness: 0.86,
    metalness: 0.04,
  });

  const eyeWhite = new THREE.MeshStandardMaterial({
    color: 0xe7dfd9,
    roughness: 0.3,
  });

  const eyeDark = new THREE.MeshStandardMaterial({
    color: 0x1e1916,
    roughness: 0.22,
    metalness: 0.05,
  });

  return {
    skin,
    veinSkin,
    tendonSkin,
    lip,
    wear,
    wearSeam,
    hair,
    eyeWhite,
    eyeDark,
    textures,
    dispose: () => {
      skin.dispose();
      veinSkin.dispose();
      tendonSkin.dispose();
      lip.dispose();
      wear.dispose();
      wearSeam.dispose();
      hair.dispose();
      eyeWhite.dispose();
      eyeDark.dispose();
      textures?.dispose();
    },
  };
}

/**
 * Generates dark slate-charcoal #12181B seamless studio floor roughness map
 * and soft radial contact shadow alpha mask.
 */
export function createDarkStudioFloorTextures(maxAnisotropy = 4): {
  floorRoughness: THREE.CanvasTexture;
  contactShadowAlpha: THREE.CanvasTexture;
  dispose: () => void;
} | null {
  if (typeof document === 'undefined') return null;

  const size = 256;
  const fCanvas = document.createElement('canvas');
  fCanvas.width = size;
  fCanvas.height = size;
  const fCtx = fCanvas.getContext('2d');
  if (fCtx) {
    fCtx.fillStyle = '#cfcfcf';
    fCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 73) % size) + Math.sin(i) * 4;
      const y = ((i * 137) % size) + Math.cos(i * 0.7) * 4;
      fCtx.fillStyle =
        i % 3 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(85,90,98,0.18)';
      fCtx.fillRect(x, y, 1.5, 1.5);
    }
  }
  const floorRoughness = new THREE.CanvasTexture(fCanvas);
  floorRoughness.colorSpace = THREE.NoColorSpace;
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(7, 7);
  floorRoughness.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 4);
  floorRoughness.needsUpdate = true;

  const sSize = 256;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sSize;
  sCanvas.height = sSize;
  const sCtx = sCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(
      sSize / 2,
      sSize / 2,
      10,
      sSize / 2,
      sSize / 2,
      sSize / 2
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, sSize, sSize);
  }
  const contactShadowAlpha = new THREE.CanvasTexture(sCanvas);
  contactShadowAlpha.colorSpace = THREE.SRGBColorSpace;
  contactShadowAlpha.needsUpdate = true;

  return {
    floorRoughness,
    contactShadowAlpha,
    dispose: () => {
      floorRoughness.dispose();
      contactShadowAlpha.dispose();
    },
  };
}
