// Tegneserielys: hver flate er enten i sola, i halvskygge eller i skygge, uten glidende overganger.
import * as THREE from 'three';

const ramp = new THREE.DataTexture(new Uint8Array([0, 0, 0, 90, 190, 255, 255, 255]), 8, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export function toon({ flatShading = false, ...params }) {
  const material = new THREE.MeshToonMaterial({ gradientMap: ramp, ...params });
  material.flatShading = flatShading;
  return material;
}
