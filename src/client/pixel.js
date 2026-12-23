// Pikselkunst-visning: scenen tegnes i lav oppløsning til et mellomlager, får mørke konturer der dybden
// gjør et sprang, og hver piksel legges på nærmeste farge i en fast, håndplukket palett med litt ordnet
// dithering (Bayer 4x4). Lerretet skaleres opp med hele piksler, så hver spillpiksel blir en skarp firkant.
import * as THREE from 'three';

const SHORT_SIDE = 540; // omtrent så mange spillpiksler på den korteste kanten av vinduet
export const EXPOSURE = 0.5;
const DITHER = 0.055; // hvor langt fra hverandre to farger kan ligge og fortsatt blandes med prikker

// Skyggene går mot lilla og indigo, lyset mot krem og oransje.
const PALETTE = [
  '1a1423', '2b1f38', '3d2c4d', '57406a', '7a5c7f', 'a08597', // skygge
  '3a1f26', '5a2d28', '7d3f2c', 'a85a32', 'cf7d3c', 'eba352', 'f7c977', // treverk
  'f9e6a8', 'fdf4d3', 'ffffff', 'd8cfae', 'b8a98c', // krem
  '5c1a2e', '8c2636', 'c23a3a', 'e8604a', 'f59a7a', // rødt
  'e0a92e', 'ffd34f', // gull
  '17332f', '1f4f3a', '2f7440', '54993f', '8cc04a', 'c6de6a', // grønt
  '163b4a', '1f5a66', '2f7c80', '4a9f98', '74c0a8', 'a6dbb8', 'd3efc8', // sjøgrønt
  '15707c', '1f979b', '3dbbb0', '86dccb', // grunt vann
  '0e1a33', '17406a', '14203f', '1c3560', '25528a', '2f78b5', '4aa3d4', '86cbe8', 'c4ebf0', // blått
  '4a2a78', '7a45b0', 'b06fd6', '8f2f6b', 'e06aa5', // fiolett og rosa
  'c9965a', '96683f', '4b4f63', '747a8c', 'a5acb5', // sand og stein
].map((h) => parseInt(h, 16));

// Avstand mellom farger slik øyet ser dem (Oklab).
function oklab(r, g, b) {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  [r, g, b] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const LABS = PALETTE.map((n) => oklab((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255));
function nearest(r, g, b) {
  const [L, A, B] = oklab(r, g, b);
  let best = 0;
  let min = Infinity;
  LABS.forEach((c, i) => {
    const d = (L - c[0]) ** 2 + 2 * ((A - c[1]) ** 2 + (B - c[2]) ** 2);
    if (d < min) [min, best] = [d, i];
  });
  return PALETTE[best];
}

// Oppslagstabell fra en vilkårlig farge til nærmeste farge i paletten.
const LUT = 32;
function paletteTexture() {
  const data = new Uint8Array(LUT ** 3 * 4);
  let i = 0;
  for (let b = 0; b < LUT; b++) {
    for (let g = 0; g < LUT; g++) {
      for (let r = 0; r < LUT; r++) {
        const n = nearest((r + 0.5) / LUT, (g + 0.5) / LUT, (b + 0.5) / LUT);
        data.set([n >> 16, (n >> 8) & 255, n & 255, 255], i);
        i += 4;
      }
    }
  }
  const tex = new THREE.Data3DTexture(data, LUT, LUT, LUT);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// Fargen som ender som `hex` på skjermen når scenen tegnes med EXPOSURE. Den legges først på nærmeste
// farge i paletten, så flater med den blir helt jevne.
export function sceneColor(hex) {
  const n = new THREE.Color(hex).getHex(THREE.SRGBColorSpace);
  const near = nearest((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  return new THREE.Color().setHex(near, THREE.SRGBColorSpace).multiplyScalar(1 / EXPOSURE);
}

const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uDither;
uniform highp sampler3D uPalette;
varying vec2 vUv;

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

// Proporsjonal med 1/avstand, som er lineær over skjermen for plane flater.
float inv(vec2 uv) { return 1.0 - texture2D(tDepth, uv).r; }

void main() {
  float c = inv(vUv);
  float up = inv(vUv + vec2(0.0, uTexel.y)), down = inv(vUv - vec2(0.0, uTexel.y));
  float left = inv(vUv - vec2(uTexel.x, 0.0)), right = inv(vUv + vec2(uTexel.x, 0.0));
  float sum = up + down + left + right;
  // Positiv der pikselen ligger foran naboene sine: kanten av et skip, en mast, en palme.
  float edge = (4.0 * c - sum) / max(c, 1e-6);
  float outline = smoothstep(0.1, 0.22, edge) * smoothstep(0.0012, 0.004, c);
  // Overkanten av en flate som fortsetter nedover fanger sollyset i stedet for å få mørk kontur.
  float rim = step(0.1, (c - up) / max(c, 1e-6)) * step(abs(c - down) / max(c, 1e-6), 0.03);

  gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 dark = gl_FragColor.rgb * vec3(0.3, 0.22, 0.4);
  vec3 lit = gl_FragColor.rgb * vec3(1.3, 1.1, 0.95) + vec3(0.1, 0.05, 0.0);
  vec3 col = mix(gl_FragColor.rgb, mix(dark, lit, rim), outline * 0.9);

  ivec2 p = ivec2(mod(gl_FragCoord.xy, 4.0));
  float d = (BAYER[p.y * 4 + p.x] + 0.5) / 16.0 - 0.5;
  gl_FragColor = vec4(texture(uPalette, clamp(col + d * uDither, 0.0, 0.999)).rgb, 1.0);
}
`;

export function createPixelView(renderer) {
  const depthTexture = new THREE.DepthTexture(1, 1);
  depthTexture.type = THREE.UnsignedIntType;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture,
    samples: 4, // tau, master og palmer smalere enn en piksel blinker ellers når kameraet flytter seg
  });
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depthTexture },
      uTexel: { value: new THREE.Vector2() },
      uPalette: { value: paletteTexture() },
      uDither: { value: DITHER },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const quadCamera = new THREE.Camera();

  return {
    width: 1,
    height: 1,
    // Tilpasser oppløsningen til vinduet. Én spillpiksel blir `scale` skjermpiksler, alltid et helt tall.
    resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const bw = Math.round(innerWidth * dpr);
      const bh = Math.round(innerHeight * dpr);
      const scale = Math.max(1, Math.round(Math.min(bw, bh) / SHORT_SIDE));
      const w = (this.width = Math.ceil(bw / scale));
      const h = (this.height = Math.ceil(bh / scale));
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      target.setSize(w, h);
      material.uniforms.uTexel.value.set(1 / w, 1 / h);
      const canvas = renderer.domElement;
      canvas.style.width = `${(w * scale) / dpr}px`;
      canvas.style.height = `${(h * scale) / dpr}px`;
    },
    render(scene, camera) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(quad, quadCamera);
    },
  };
}
