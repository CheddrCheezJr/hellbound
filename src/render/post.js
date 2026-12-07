// Post-processing: main scene + viewmodel pass, bloom, tone mapping, then a grading pass
// (vignette, damage, low-health desaturation, chromatic aberration, film grain).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uDamage: { value: 0 }, uLow: { value: 0 },
    uAberr: { value: 0 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 0.3, 0.1) },
    uVignette: { value: 1 }, uGrain: { value: 0.045 }, uWrath: { value: 0 }, uFade: { value: 0 },
    // impact frames + screen-space shockwave
    uImpact: { value: 0 }, uImpactInv: { value: 0 }, uImpactMode: { value: 0 }, uImpactSeed: { value: 0 }, uImpactTh: { value: 0.15 },
    uImpactCenter: { value: new THREE.Vector2(0.5, 0.5) }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uAspect: { value: 16 / 9 },
    uWave: { value: 0 }, uWaveAmp: { value: 0 }, uWaveCenter: { value: new THREE.Vector2(0.5, 0.5) },
    tDist: { value: null }, uImpactDist: { value: 14 }, uAberrBase: { value: 0.0025 }, uExposure: { value: 1.3 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uDamage, uLow, uAberr, uFlash, uVignette, uGrain, uWrath, uFade; uniform vec3 uFlashColor;
    uniform float uImpact, uImpactInv, uImpactMode, uImpactSeed, uImpactTh, uAspect, uWave, uWaveAmp;
    uniform vec2 uImpactCenter, uTexel, uWaveCenter;
    uniform sampler2D tDist; uniform float uImpactDist, uAberrBase, uExposure;
    // tone mapping + sRGB output folded in here (saves a full-screen pass)
    vec3 hbRrtOdtFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 hbAcesFilmic(vec3 c){
      const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      c *= uExposure / 0.6; c = IN * c; c = hbRrtOdtFit(c); c = OUT * c; return clamp(c, 0.0, 1.0); }
    vec3 hbToSRGB(vec3 c){ return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
    float ldist(vec2 uv){ return log(max(texture2D(tDist, uv).r, 0.05)); }
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float lumAt(vec2 uv){ return luma(texture2D(tDiffuse, uv).rgb); }
    void main(){
      vec2 uv = vUv;
      // screen-space shockwave ripple
      if (uWaveAmp > 0.0001) {
        vec2 d = (uv - uWaveCenter) * vec2(uAspect, 1.0);
        float r = length(d);
        float ring = exp(-pow((r - uWave) * 11.0, 2.0));
        uv -= (d / max(r, 1e-4)) * vec2(1.0 / uAspect, 1.0) * ring * uWaveAmp;
      }
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      float ab = (uAberr + uAberrBase) * r2 * 2.0;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * ab).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * ab).b;
      col = hbToSRGB(hbAcesFilmic(col));
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(l) * vec3(1.15, 0.75, 0.7), uLow * 0.55);
      // subtle grade: crush blacks, warm mids
      col = pow(max(col, 0.0), vec3(1.04, 1.06, 1.1));
      col *= vec3(1.04, 0.98, 0.94);
      float vig = smoothstep(0.95, 0.25, length(c) * (1.0 + uLow * 0.4));
      col *= mix(1.0, vig, 0.75 * uVignette);
      float edge = smoothstep(0.2, 0.75, length(c) * 1.3);
      col = mix(col, vec3(0.45, 0.0, 0.0), clamp(uDamage, 0.0, 1.0) * edge * 0.85);
      col = mix(col, vec3(0.4,0.0,0.0), uLow * edge * (0.35 + 0.15 * sin(uTime * 6.0)));
      col += uWrath * vec3(0.5, 0.12, 0.02) * edge;
      col += uFlashColor * uFlash;
      // ---- realtime impact frame: the live scene inked into stark two-tone silhouettes ----
      if (uImpact > 0.001) {
        float l = luma(col);
        float dc = texture2D(tDist, uv).r;
        // subject = everything at or in front of the impact point: solid ink against paper
        float near = 1.0 - smoothstep(uImpactDist + 2.5, uImpactDist + 6.0, dc);
        // inked outlines from depth discontinuities (sobel on log distance)
        vec2 tx = uTexel * 2.0;
        float a00 = ldist(uv + tx * vec2(-1.0, 1.0)), a10 = ldist(uv + tx * vec2(0.0, 1.0)), a20 = ldist(uv + tx * vec2(1.0, 1.0));
        float a01 = ldist(uv + tx * vec2(-1.0, 0.0)), a21 = ldist(uv + tx * vec2(1.0, 0.0));
        float a02 = ldist(uv + tx * vec2(-1.0, -1.0)), a12 = ldist(uv + tx * vec2(0.0, -1.0)), a22 = ldist(uv + tx * vec2(1.0, -1.0));
        float gx = (a20 + 2.0 * a21 + a22) - (a00 + 2.0 * a01 + a02);
        float gy = (a00 + 2.0 * a10 + a20) - (a02 + 2.0 * a12 + a22);
        float ink = smoothstep(0.25, 0.6, sqrt(gx * gx + gy * gy));
        // bright fire and glow survive as white highlights inside the silhouettes
        float hi = smoothstep(0.5, 0.62, l);
        float v = mix(1.0, hi, near);
        v *= 1.0 - ink;
        // radial speed lines burst from the impact point across the background
        vec2 p = (uv - uImpactCenter) * vec2(uAspect, 1.0);
        float ang = atan(p.y, p.x), rad = length(p);
        float h = fract(sin(floor(ang * 64.0 + uImpactSeed) * 91.7) * 43758.5453);
        float h2 = fract(sin(floor(ang * 23.0 + uImpactSeed * 1.7) * 47.3) * 12345.678);
        float lines = step(0.68, h) * smoothstep(0.14 + h2 * 0.25, 0.7, rad);
        v = mix(v, 0.0, lines * (1.0 - near) * 0.95);
        // hard flash disc at the point of impact
        v = mix(v, 1.0, 1.0 - smoothstep(0.015, 0.05, rad));
        if (uImpactInv > 0.5) v = 1.0 - v;
        vec3 paper = mix(vec3(0.97, 0.93, 0.86), vec3(0.9, 0.06, 0.03), uImpactMode);
        vec3 inkc = mix(vec3(0.02, 0.01, 0.01), vec3(0.03, 0.0, 0.0), uImpactMode);
        vec3 ic = mix(inkc, paper, v);
        // a single crimson accent: the edges of the subject bleed red
        ic = mix(ic, vec3(0.8, 0.04, 0.02), ink * near * 0.7 * (1.0 - uImpactMode));
        col = mix(col, ic, uImpact);
      }
      col += (hash(vUv * 731.0 + fract(uTime * 13.0)) - 0.5) * uGrain * (1.0 - uImpact * 0.6);
      col *= 1.0 - uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, vmScene, vmCamera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.vmScene = vmScene; this.vmCamera = vmCamera;
    // view-distance buffer, rendered only while an impact frame is on screen
    this.distRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: true });
    this.distMat = new THREE.ShaderMaterial({
      vertexShader: 'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vD; void main(){ gl_FragColor = vec4(vD, 0.0, 0.0, 1.0); }',
      side: THREE.DoubleSide,
    });
    this.composer = new EffectComposer(renderer);
    this.main = new RenderPass(scene, camera);
    this.vm = new RenderPass(vmScene, vmCamera);
    this.vm.clear = false; this.vm.clearDepth = true;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.55, 0.82);
    this.output = new OutputPass();
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.main);
    this.composer.addPass(this.vm);
    this.composer.addPass(this.bloom);
    // (tone mapping happens inside the grade pass; FXAA runs last on the final image)
    this.composer.addPass(this.grade);
    this.fxaa = new ShaderPass(FXAAShader); this.fxaa.enabled = false;
    this.composer.addPass(this.fxaa);
    this.enabled = true;
    this.grade.material.toneMapped = false; this.fxaa.material.toneMapped = false;
    this.u = this.grade.uniforms;
    this.u.tDist.value = this.distRT.texture;
  }
  setSize(w, h, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    const bd = this.bloomDiv || 2;
    this.bloom.setSize(Math.max(32, Math.floor(w * pixelRatio / bd)), Math.max(32, Math.floor(h * pixelRatio / bd)));
    this.u.uTexel.value.set(1 / (w * pixelRatio), 1 / (h * pixelRatio)); this.u.uAspect.value = w / h;
    this.distRT.setSize(Math.max(64, Math.floor(w * pixelRatio / 2)), Math.max(64, Math.floor(h * pixelRatio / 2)));
    this.fxaa.material.uniforms.resolution.value.set(1 / (w * pixelRatio), 1 / (h * pixelRatio));
  }
  setBloom(on) { this.bloom.enabled = on; }
  renderDistance() {
    const r = this.renderer, prevT = r.getRenderTarget(), prevAuto = r.autoClear, prevShadow = r.shadowMap.autoUpdate;
    const hidden = [];
    this.scene.traverse((o) => { if (o.visible && (o.isPoints || (o.material && o.material.blending === THREE.AdditiveBlending))) { o.visible = false; hidden.push(o); } });
    r.shadowMap.autoUpdate = false;
    this.scene.overrideMaterial = this.distMat; this.vmScene.overrideMaterial = this.distMat;
    r.setRenderTarget(this.distRT); r.autoClear = true;
    r.render(this.scene, this.camera);
    r.autoClear = false; r.clearDepth();
    r.render(this.vmScene, this.vmCamera);
    this.scene.overrideMaterial = null; this.vmScene.overrideMaterial = null;
    for (const o of hidden) o.visible = true;
    r.autoClear = prevAuto; r.shadowMap.autoUpdate = prevShadow; r.setRenderTarget(prevT);
  }
  setFilm(on) { this.u.uGrain.value = on ? 0.045 : 0; this.u.uAberrBase.value = on ? 0.0025 : 0; }
  render(dt) {
    if (!this.enabled) {
      // cheapest path: no composer, tone mapping happens in the materials
      const r = this.renderer;
      r.setRenderTarget(null); r.autoClear = true;
      r.render(this.scene, this.camera);
      r.autoClear = false; r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
      r.autoClear = true;
      return;
    }
    if (this.u.uImpact.value > 0.001) this.renderDistance();
    this.composer.render(dt);
  }
}
