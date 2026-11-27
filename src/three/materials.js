import * as THREE from 'three';

// Каждая деталь модели помечается ключом материала (mesh.userData.mat).
// Для смены стиля (реализм / голограмма / рентген) просто меняем mesh.material.

const holoVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vView = -mv.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;
const holoFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uBase;
  uniform float uScale;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vView);
    float fres = pow(1.0 - abs(dot(n, v)), 2.2);
    float h = vWorld.y / uScale;
    float scan = smoothstep(0.55, 1.0, sin(h * 90.0 - uTime * 6.0) * 0.5 + 0.5) * 0.35;
    float band = smoothstep(0.0, 0.08, fract(h * 0.6 - uTime * 0.25)) * (1.0 - smoothstep(0.08, 0.16, fract(h * 0.6 - uTime * 0.25)));
    float flicker = 0.93 + 0.07 * sin(uTime * 37.0);
    float a = (uBase + fres * 0.85 + scan * 0.5 + band * 0.4) * flicker;
    gl_FragColor = vec4(uColor * (0.3 + fres * 1.2 + scan + band), clamp(a * 0.75, 0.0, 1.0));
  }
`;

export const holoUniforms = { uTime: { value: 0 }, uScale: { value: 1 } };

function holo(color, base) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uTime: holoUniforms.uTime, uScale: holoUniforms.uScale },
    vertexShader: holoVertex,
    fragmentShader: holoFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Создаёт наборы материалов для конкретной машины. */
export function createMaterialSets(style) {
  const paint = new THREE.MeshPhysicalMaterial({ color: style.color, metalness: 0.45, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.75, side: THREE.DoubleSide });
  const real = {
    paint,
    glass: new THREE.MeshPhysicalMaterial({ color: '#05080c', metalness: 0.1, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.3 }),
    black: new THREE.MeshStandardMaterial({ color: '#0c0d0f', metalness: 0.2, roughness: 0.6, side: THREE.DoubleSide }),
    trim: new THREE.MeshStandardMaterial({ color: '#202226', metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }),
    caliper: new THREE.MeshStandardMaterial({ color: style.caliper || '#8a8d92', metalness: 0.4, roughness: 0.4 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#e3e6ea', metalness: 1.0, roughness: 0.15 }),
    tire: new THREE.MeshStandardMaterial({ color: '#141414', metalness: 0, roughness: 0.9 }),
    rim: new THREE.MeshStandardMaterial({ color: style.rimColor, metalness: 0.85, roughness: 0.25 }),
    brake: new THREE.MeshStandardMaterial({ color: '#6b6e73', metalness: 0.8, roughness: 0.45 }),
    headlight: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#dff4ff', emissiveIntensity: 1.6 }),
    taillight: new THREE.MeshStandardMaterial({ color: '#5a0008', emissive: '#ff1a2a', emissiveIntensity: 1.4 }),
    interior: new THREE.MeshStandardMaterial({ color: style.interior, metalness: 0, roughness: 0.75, side: THREE.DoubleSide }),
    seat: new THREE.MeshStandardMaterial({ color: style.interior, metalness: 0, roughness: 0.6 }),
    dash: new THREE.MeshStandardMaterial({ color: '#17181b', metalness: 0.1, roughness: 0.55 }),
    screen: new THREE.MeshStandardMaterial({ color: '#0a1a2a', emissive: '#2aa8ff', emissiveIntensity: 0.9, roughness: 0.2 }),
    engine: new THREE.MeshStandardMaterial({ color: '#2b2e33', metalness: 0.6, roughness: 0.4 }),
    accentY: new THREE.MeshStandardMaterial({ color: '#f5c518', roughness: 0.4 }),
    accentB: new THREE.MeshStandardMaterial({ color: '#2f7dd8', roughness: 0.4 }),
    bay: new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.8, side: THREE.DoubleSide }),
  };
  // Рентген: кузов полупрозрачный, салон виден
  const xray = { ...real };
  xray.paint = new THREE.MeshStandardMaterial({ color: style.color, metalness: 0.3, roughness: 0.4, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  xray.glass = new THREE.MeshStandardMaterial({ color: '#9ad', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
  xray.black = new THREE.MeshStandardMaterial({ color: '#0c0d0f', transparent: true, opacity: 0.25, depthWrite: false });
  xray.trim = xray.black;

  const C = '#38e1ff';
  const hologram = {};
  const hBody = holo(C, 0.03), hGlass = holo('#7fd8ff', 0.0), hDetail = holo('#5cf3ff', 0.08);
  const hLightF = holo('#ffffff', 0.6), hLightR = holo('#ff4d6d', 0.6), hInterior = holo('#2fb8ff', 0.08), hScreen = holo('#a5f0ff', 0.5);
  for (const k of Object.keys(real)) hologram[k] = hDetail;
  Object.assign(hologram, { paint: hBody, glass: hGlass, headlight: hLightF, taillight: hLightR, interior: hInterior, seat: hInterior, dash: hInterior, screen: hScreen, tire: holo('#1fa6d6', 0.1), bay: hInterior });

  return { real, xray, hologram };
}

/** Мягкая тень-«пятно» под машиной (дешевле теневых карт). */
export function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(0.6, 'rgba(0,0,0,0.35)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
