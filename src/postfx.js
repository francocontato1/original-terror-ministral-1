import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const HorrorShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFear: { value: 0 },
    uDamage: { value: 0 },
    uFade: { value: 1 },
    uGrain: { value: 0.055 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFear;
    uniform float uDamage;
    uniform float uFade;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7)) + uTime * 91.7) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float r2 = dot(centered, centered);

      float distort = (0.012 + uFear * 0.05) * r2;
      vec2 duv = uv + centered * distort * (1.0 + sin(uTime * 2.3 + uFear * 9.0) * uFear * 0.6);

      float ab = 0.0012 + uFear * 0.004 + uDamage * 0.006;
      vec2 dir = centered * ab;
      vec3 col;
      col.r = texture2D(tDiffuse, duv + dir).r;
      col.g = texture2D(tDiffuse, duv).g;
      col.b = texture2D(tDiffuse, duv - dir).b;

      float vig = smoothstep(0.95, 0.25, r2 * (2.6 + uFear * 2.2));
      col *= mix(0.35, 1.0, vig);

      float dark = 1.0 - uFear * 0.18;
      col *= dark;

      col += vec3(0.8, 0.05, 0.02) * uDamage * 0.55 * (0.4 + 0.6 * hash(uv * 13.0));

      float grain = (hash(uv * vec2(1920.0, 1080.0)) - 0.5) * uGrain * (1.0 + uFear);
      col += grain;

      col *= uFade;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createComposer(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.6, 0.85);
  composer.addPass(bloom);
  const horror = new ShaderPass(HorrorShader);
  composer.addPass(horror);
  composer.addPass(new OutputPass());
  return { composer, horror, bloom };
}
