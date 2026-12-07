/**
 * The moving gradient from the Services page, shared.
 * Services draws it inside its 3D stage (service-objects.js). The industry pages
 * draw it alone, as a fixed background, with initGradientBackground().
 */
import * as THREE from "three";

/* Moving gradient behind the whole scroll section: soft light in two colours
   that flows slowly over the navy (grain is a static CSS layer). The two colours change
   with scroll (see PALETTE), so each service has its own mood. It is subtle
   while the formations show and strongest behind Industries. */
const GRADIENT_VERT = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.999, 1.0);
}`;
const GRADIENT_FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uStrength;
uniform vec2 uRes;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec2 uFocus;
// sine-free hash (Dave Hoskins): stays random at large inputs, so no moire bands
float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; }
    return v;
}
void main() {
    vec2 uv = vUv;
    float asp = uRes.x / uRes.y;
    vec2 p = vec2(uv.x * asp, uv.y);
    float t = uTime * 0.04;

    // slow flowing field that decides where each colour sits
    vec2 q = p * 1.1 + vec2(fbm(p * 1.2 + t), fbm(p * 1.2 - t + 3.1));
    float n = fbm(q + t * 1.5);
    vec3 light = mix(uColA, uColB, smoothstep(0.3, 0.7, n));

    // light gathers around the focus (behind the formation) and drifts
    vec2 f = vec2(uFocus.x * asp, uFocus.y) + vec2(sin(uTime * 0.11), cos(uTime * 0.09)) * 0.08;
    float d = length(p - f);
    float pool = exp(-d * d * 1.6);
    float wash = smoothstep(0.25, 0.85, n) * 0.55;
    float amount = clamp(pool * 0.85 + wash, 0.0, 1.0) * uStrength;

    vec3 navy = vec3(0.008, 0.0, 0.176);
    vec3 col = mix(navy, light, amount);

    // grain is a static CSS layer on top (.svc-stage::after), not drawn here
    gl_FragColor = vec4(col, 1.0);
}`;

/* Colour pairs per section (site palette: navy, brand blue, violet, lilac, rose).
   0 Creative, 1 Interaction, 2 Software, 3 AI, 4 Industries */
const PALETTE = [
    [0x8c5cff, 0xc35cd6], // violet + magenta-purple
    [0xcecde9, 0xe08fb8], // lilac + soft rose
    [0x2a2afc, 0x7fa0e5], // brand blue + light blue
    [0x4b2bd6, 0x8c5cff], // indigo + violet
    [0xb9a8ff, 0xe08fb8], // lilac-violet + rose (Industries, the fullest)
].map(([a, b]) => [new THREE.Color(a), new THREE.Color(b)]);

export { PALETTE };

export function createGradientMaterial() {
    return new THREE.ShaderMaterial({
        vertexShader: GRADIENT_VERT,
        fragmentShader: GRADIENT_FRAG,
        uniforms: {
            uTime: { value: 0 },
            uStrength: { value: 0.4 },
            uRes: { value: new THREE.Vector2(1, 1) },
            uColA: { value: PALETTE[0][0].clone() },
            uColB: { value: PALETTE[0][1].clone() },
            uFocus: { value: new THREE.Vector2(0.74, 0.5) },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
    });
}

/* The gradient on its own: same Industries colours and strength as the Services page */
export function initGradientBackground(canvas) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" });
    } catch (e) {
        return; // no WebGL: the page stays on flat navy
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const mat = createGradientMaterial();
    mat.uniforms.uColA.value.copy(PALETTE[4][0]);
    mat.uniforms.uColB.value.copy(PALETTE[4][1]);
    mat.uniforms.uStrength.value = 0.62;
    mat.uniforms.uFocus.value.set(0.5, 0.5);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);

    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        mat.uniforms.uRes.value.set(w, h);
    }
    resize();
    window.addEventListener("resize", resize);

    let t = 12, last = performance.now(), running = true;
    function frame(now) {
        if (!running) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!reduceMotion) t += dt * 4; // the Industries speed on the Services page
        mat.uniforms.uTime.value = t;
        renderer.render(scene, camera);
        requestAnimationFrame(frame);
    }
    document.addEventListener("visibilitychange", () => {
        running = !document.hidden;
        if (running) { last = performance.now(); requestAnimationFrame(frame); }
    });
    requestAnimationFrame(frame);
}
