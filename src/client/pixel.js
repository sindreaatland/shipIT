// Pikselkunst-visning: scenen tegnes i lav oppløsning til et mellomlager, får mørke konturer der dybden
// gjør et sprang, og fargene rundes av til få trinn med ordnet dithering (Bayer 4x4). Lerretet skaleres
// opp med hele piksler, så hver spillpiksel blir en skarp firkant på skjermen.
import * as THREE from 'three';

const SHORT_SIDE = 320; // omtrent så mange spillpiksler på den korteste kanten av vinduet
export const EXPOSURE = 0.5;
const LEVELS = 12; // fargetrinn per kanal i det ferdige bildet

// Scenen tegnes i lineært lys og får ACES-tonemapping til slutt. Pikselkunst vil ha nøyaktige farger,
// så denne regner tonemappingen baklengs: fargen som etter tonemapping ender som `hex` på skjermen.
// Fargen legges på nærmeste fargetrinn, så flater med den blir helt jevne og ikke ditheres.
const ACES_IN = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777);
const ACES_OUT = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
const IN_INV = ACES_IN.clone().invert();
const OUT_INV = ACES_OUT.clone().invert();
export function sceneColor(hex) {
  const n = new THREE.Color(hex).getHex(THREE.SRGBColorSpace);
  const snap = (v) => Math.round((v / 255) * LEVELS) / LEVELS;
  const c = new THREE.Color().setRGB(snap(n >> 16), snap((n >> 8) & 255), snap(n & 255), THREE.SRGBColorSpace);
  const v = new THREE.Vector3(c.r, c.g, c.b).applyMatrix3(OUT_INV);
  for (const k of ['x', 'y', 'z']) {
    // Løser a / b = y fra RRTAndODTFit for v.
    const y = Math.min(Math.max(v[k], 0), 0.98);
    const A = 1 - 0.983729 * y;
    const B = 0.0245786 - 0.432951 * y;
    const C = -(0.000090537 + 0.238081 * y);
    v[k] = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  }
  v.applyMatrix3(IN_INV).multiplyScalar(0.6 / EXPOSURE);
  return new THREE.Color(Math.max(v.x, 0), Math.max(v.y, 0), Math.max(v.z, 0));
}

const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uLevels;
varying vec2 vUv;

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

// Proporsjonal med 1/avstand, som er lineær over skjermen for plane flater.
float inv(vec2 uv) { return 1.0 - texture2D(tDepth, uv).r; }

void main() {
  float c = inv(vUv);
  float sum = inv(vUv + vec2(uTexel.x, 0.0)) + inv(vUv - vec2(uTexel.x, 0.0))
            + inv(vUv + vec2(0.0, uTexel.y)) + inv(vUv - vec2(0.0, uTexel.y));
  // Positiv der pikselen ligger foran naboene sine: kanten av et skip, en mast, en palme.
  float edge = (4.0 * c - sum) / max(c, 1e-6);
  float outline = smoothstep(0.1, 0.22, edge) * smoothstep(0.0012, 0.004, c);

  gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 col = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.2, 0.2, 0.34), outline * 0.85);

  ivec2 p = ivec2(mod(gl_FragCoord.xy, 4.0));
  float d = (BAYER[p.y * 4 + p.x] + 0.5) / 16.0;
  col = floor(col * uLevels + d) / uLevels;
  gl_FragColor = vec4(col, 1.0);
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
  });
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depthTexture },
      uTexel: { value: new THREE.Vector2() },
      uLevels: { value: LEVELS },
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
