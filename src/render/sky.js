import * as THREE from 'three';

// Infernal sky dome: crimson horizon glow, churning clouds and a black eclipsed sun.
export function createSky() {
  const geo = new THREE.SphereGeometry(3000, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x060203) },
      uHorizon: { value: new THREE.Color(0x6a1608) },
      uGlow: { value: new THREE.Color(0xd04010) },
      uIntensity: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(0, 0.32, -1).normalize() },
      uOct: { value: 5 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uTime; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGlow; uniform float uIntensity; uniform vec3 uSunDir; uniform float uOct;
      float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ if (float(i) >= uOct) break; s+=a*noise(p); p*=2.03; a*=0.5; } return s + (5.0 - min(uOct, 5.0)) * 0.012; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
        col = mix(col, uGlow, pow(1.0 - clamp(abs(h), 0.0, 1.0), 10.0) * 0.7 * uIntensity);
        if (h < 0.0) col = mix(uHorizon * 0.6, vec3(0.02,0.0,0.0), smoothstep(0.0, -0.3, h));
        // clouds
        vec2 cp = d.xz / max(h + 0.12, 0.05);
        float c = fbm(vec3(cp * 0.7, uTime * 0.02) + vec3(uTime*0.01, 0.0, 0.0));
        float c2 = uOct > 2.5 ? fbm(vec3(cp * 1.9 + 4.0, uTime * 0.035)) : c * 0.85 + 0.06;
        float cl = smoothstep(0.42, 0.85, c * 0.7 + c2 * 0.4);
        vec3 cloudCol = mix(vec3(0.02,0.005,0.005), uGlow * 0.55, pow(c2, 2.5) * (1.0 - smoothstep(0.0, 0.6, h)));
        col = mix(col, cloudCol, cl * smoothstep(-0.02, 0.08, h) * 0.85);
        // eclipsed sun
        float sd = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
        float disc = smoothstep(0.072, 0.068, sd);
        float corona = exp(-max(sd - 0.07, 0.0) * 28.0) * (0.8 + 0.2 * sin(uTime*0.7 + atan(d.x - uSunDir.x, d.y - uSunDir.y)*12.0));
        col += uGlow * 1.6 * corona * (1.0 - disc) * uIntensity;
        col = mix(col, vec3(0.0), disc);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1e6; // after all opaque geometry: early depth rejection skips hidden sky pixels
  return mesh;
}
