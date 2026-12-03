/** Shared screen-space push away from the cursor, applied to every point. */
const repel = /* glsl */ `
  uniform vec2 uMouse;        // NDC
  uniform float uMouseOn;     // 0..1
  uniform float uAspect;
  varying float vGlow;
  vec4 repel(vec4 clip) {
    vec2 ndc = clip.xy / clip.w;
    vec2 d = ndc - uMouse;
    d.x *= uAspect;
    float len = length(d);
    float push = exp(-len * len / 0.035) * 0.16 * uMouseOn;
    vec2 dir = len > 0.0001 ? d / len : vec2(0.0);
    dir.x /= uAspect;
    ndc += dir * push;
    vGlow = exp(-len * len / 0.012) * uMouseOn;
    clip.xy = ndc * clip.w;
    return clip;
  }
`

export const pointsVertex = /* glsl */ `
  attribute vec4 aRand;
  attribute vec3 aColor;
  attribute float aType;   // 1 flower, 0 leaf
  attribute float aSize;
  uniform float uTime;
  uniform float uSizeScale;
  uniform float uDisperse;
  uniform float uIntro;
  varying vec3 vColor;
  varying float vType;
  varying float vFog;
  varying float vSpin;
  varying float vPetals;
  varying float vDisperse;
  ${repel}
  void main() {
    vec3 p = position;
    // gentle sway
    p.x += sin(uTime * 0.7 + aRand.x * 6.283) * 0.08 * (0.5 + aRand.y);
    p.z += cos(uTime * 0.6 + aRand.z * 6.283) * 0.08 * (0.5 + aRand.y);

    // hover: drift outward and upward into floating particles
    vec3 dir = normalize(vec3(aRand.x - 0.5, aRand.y * 0.9 + 0.25, aRand.z - 0.5));
    vec3 wobble = vec3(
      sin(uTime * 0.5 + aRand.x * 20.0),
      cos(uTime * 0.4 + aRand.y * 20.0),
      sin(uTime * 0.35 + aRand.z * 20.0)
    );
    p += (dir * (2.5 + aRand.w * 8.0) + wobble * 0.8) * uDisperse;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;

    // flowers bloom as they come close, leaves grow in further back
    float bloom = mix(0.12, 1.0, smoothstep(80.0, 9.0, dist));
    float leaf = smoothstep(130.0, 55.0, dist) * (0.55 + 0.45 * smoothstep(4.0, 20.0, dist));
    float grow = mix(leaf, bloom, aType);
    grow *= smoothstep(0.0, 1.0, clamp(uIntro * 1.6 - aRand.w * 0.6, 0.0, 1.0));

    vec4 clip = repel(projectionMatrix * mv);
    gl_Position = clip;

    float size = aSize * grow * (1.0 + uDisperse * 0.25) * uSizeScale / max(dist, 0.5);
    gl_PointSize = min(size, 70.0);

    vFog = pow(smoothstep(125.0, 12.0, dist), 1.6) * smoothstep(1.2, 5.0, dist);
    vColor = aColor;
    vType = aType;
    vSpin = aRand.x * 6.283 + uTime * 0.05 * (aRand.y - 0.5);
    vPetals = aRand.z > 0.5 ? 5.0 : 6.0;
    vDisperse = uDisperse;
  }
`

export const pointsFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vType;
  varying float vFog;
  varying float vSpin;
  varying float vPetals;
  varying float vDisperse;
  varying float vGlow;
  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float r = length(uv);
    if (r > 1.0) discard;
    float a = atan(uv.y, uv.x) + vSpin;

    // flower: petals with a bright core
    float edge = 0.55 + 0.45 * abs(cos(a * vPetals * 0.5));
    float petals = smoothstep(edge, edge - 0.22, r);
    float core = smoothstep(0.3, 0.0, r);
    // leaf: a soft pointed oval
    vec2 lu = vec2(cos(vSpin) * uv.x - sin(vSpin) * uv.y, sin(vSpin) * uv.x + cos(vSpin) * uv.y);
    float leafShape = smoothstep(1.0, 0.55, length(vec2(lu.x * 2.2, lu.y)));
    // dispersed: round glowing particle
    float orb = pow(smoothstep(1.0, 0.0, r), 2.2);

    float shape = mix(leafShape, petals, vType);
    shape = mix(shape, orb, vDisperse * 0.85);

    vec3 col = vColor * (0.5 + 0.8 * shape) + vec3(1.0, 0.94, 0.82) * core * 0.75 * vType;
    float bright = vFog * (0.42 + vGlow * 1.6 + vDisperse * 0.35) * mix(0.55, 1.0, vType);
    float mask = max(shape, core * vType * 0.6);
    gl_FragColor = vec4(col * mask * bright, 1.0);
  }
`

export const dustVertex = /* glsl */ `
  attribute vec4 aRand;
  uniform float uTime;
  uniform float uSizeScale;
  uniform float uIntro;
  uniform float uDisperse;
  varying float vFog;
  varying float vTwinkle;
  ${repel}
  void main() {
    vec3 p = position;
    p.y += mod(uTime * (0.15 + aRand.x * 0.25) + aRand.y * 8.0, 8.0) - 4.0;
    p.x += sin(uTime * 0.2 + aRand.z * 30.0) * 1.2;
    p.z += cos(uTime * 0.17 + aRand.w * 30.0) * 1.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    gl_Position = repel(projectionMatrix * mv);
    gl_PointSize = min((0.07 + aRand.w * 0.09) * uSizeScale / max(dist, 0.5), 10.0) * (1.0 + uDisperse);
    vFog = smoothstep(70.0, 6.0, dist) * uIntro;
    vTwinkle = 0.55 + 0.45 * sin(uTime * (1.0 + aRand.x * 2.0) + aRand.y * 40.0);
  }
`

export const dustFragment = /* glsl */ `
  varying float vFog;
  varying float vTwinkle;
  varying float vGlow;
  void main() {
    float r = length(gl_PointCoord * 2.0 - 1.0);
    float a = pow(smoothstep(1.0, 0.0, r), 2.0);
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a * vFog * vTwinkle * (0.6 + vGlow * 2.0), 1.0);
  }
`

export const terrainVertex = /* glsl */ `
  varying float vDist;
  varying float vHeight;
  varying vec3 vNormalW;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    vHeight = position.y;
    vNormalW = normal;
    gl_Position = projectionMatrix * mv;
  }
`

export const terrainFragment = /* glsl */ `
  uniform float uIntro;
  varying float vDist;
  varying float vHeight;
  varying vec3 vNormalW;
  void main() {
    float light = clamp(dot(normalize(vNormalW), normalize(vec3(0.3, 1.0, 0.2))), 0.0, 1.0);
    vec3 low = vec3(0.012, 0.03, 0.035);
    vec3 high = vec3(0.03, 0.045, 0.06);
    vec3 col = mix(low, high, smoothstep(0.0, 18.0, vHeight)) * (0.45 + 0.75 * light);
    // faint glow of the flower beds on the valley floor
    col += vec3(0.05, 0.02, 0.07) * smoothstep(3.0, -1.0, vHeight) * 0.6;
    float fog = smoothstep(170.0, 20.0, vDist);
    gl_FragColor = vec4(col * fog * uIntro, 1.0);
  }
`

export const rayVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vDist;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

export const rayFragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntro;
  uniform float uSeed;
  varying vec2 vUv;
  varying float vDist;
  void main() {
    float x = abs(vUv.x - 0.5) * 2.0;
    float beam = pow(1.0 - x, 3.0) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
    float flicker = 0.75 + 0.25 * sin(uTime * 0.4 + uSeed * 10.0);
    float fade = smoothstep(150.0, 40.0, vDist) * smoothstep(6.0, 20.0, vDist);
    gl_FragColor = vec4(vec3(0.55, 0.65, 1.0) * beam * 0.07 * flicker * fade * uIntro, 1.0);
  }
`

/** Final pass: split-RGB, film noise and a vignette that tightens with speed. */
export const finalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uResolution: { value: [1, 1] as [number, number] },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeed;
    uniform vec2 uResolution;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float n = hash(floor(vUv * uResolution) + floor(uTime * 24.0));
      vec2 off = c * (0.004 + uSpeed * 0.012) * (0.6 + 0.4 * n);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col += (n - 0.5) * 0.045;
      float d = length(c * vec2(uResolution.x / uResolution.y, 1.0)) / 0.9;
      float vig = smoothstep(1.05 - uSpeed * 0.3, 0.3 - uSpeed * 0.12, d);
      gl_FragColor = vec4(col * vig, 1.0);
    }
  `,
}
