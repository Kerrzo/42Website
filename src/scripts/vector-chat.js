/**
 * AI case study: a live chat beside the vector space it searches.
 *
 * Each user message is "embedded" as a query point that lands in a 3D space of
 * 720 responses (4 themes + other perspectives). Its nearest neighbours light up,
 * a few of them are listed as retrieved context, and the AI answer cites them.
 *
 * - three.js loads only when the section comes near the viewport.
 * - One rAF loop drives the render and the chat timeline, so everything
 *   (typing included) pauses while the section is off screen or the tab is hidden.
 * - prefers-reduced-motion: no loop; the whole conversation and the last search
 *   are shown at once as a still.
 */

const root = document.querySelector("[data-vector-chat]");
if (root) init(root);

/* ---------- data ---------- */
const CLUSTERS = [
    { id: "cx", name: "Customer experience", color: 0x22c3e6, css: "#22c3e6", count: 164, c: [-1.45, -0.35, 0.55],
      quotes: ["Help customers find the right answer faster.", "Keep context when a conversation moves between teams.", "Make the next step clear."] },
    { id: "team", name: "Working together", color: 0x9cc35a, css: "#9cc35a", count: 164, c: [1.35, 0.95, -0.45],
      quotes: ["Share decisions, not just tasks.", "Fewer meetings, better handovers.", "Know who owns what."] },
    { id: "learn", name: "Learning & growth", color: 0xf2734f, css: "#f2734f", count: 173, c: [1.05, -1.05, 0.85],
      quotes: ["Show me, don't send me a manual.", "Pair new starters with a buddy.", "Protect time to learn."] },
    { id: "simple", name: "Simpler systems", color: 0x9a7cf0, css: "#9a7cf0", count: 160, c: [-0.55, 1.2, -0.95],
      quotes: ["Too many logins for one job.", "One place to start would save hours.", "Cut the steps, not the checks."] },
];
const OTHER = { name: "Other perspectives", color: 0x6b7194, count: 59 };
const K = 6; // nearest neighbours per query

const SCRIPT = [
    { ai: "Hi, I'm here to learn how work feels for you. What slows you down most?" },
    { user: "Finding the right answer takes far too long.", cluster: "cx", off: [0.25, 0.15, -0.1],
      ai: "Many people say the same. They ask for clearer answers and fewer handoffs. Where does it break down for you?" },
    { user: "Too many tools. I never know which one to use.", cluster: "simple", off: [0.2, -0.2, 0.15],
      ai: "That matches a big theme: one simple place to start. Would a single front door help?" },
    { user: "Yes, and someone to show me how it works.", cluster: "learn", off: [-0.25, 0.2, -0.1],
      ai: "Noted. Others also ask for hands-on help, not manuals. Thank you, that is really useful." },
];

/* ---------- helpers ---------- */
function mulberry32(a) {
    return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const ease = (x) => 1 - Math.pow(1 - x, 3);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
}

function discTexture(THREE, ring = false) {
    const s = 64;
    const cv = document.createElement("canvas");
    cv.width = cv.height = s;
    const g = cv.getContext("2d");
    if (ring) {
        g.strokeStyle = "#fff";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(s / 2, s / 2, s / 2 - 3, 0, Math.PI * 2);
        g.stroke();
    } else {
        const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.78, "rgba(255,255,255,1)");
        grad.addColorStop(0.95, "rgba(255,255,255,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, s, s);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

/* ---------- main ---------- */
function init(root) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = root.querySelector("[data-stage]");
    const canvas = root.querySelector("[data-canvas]");
    const labelsBox = root.querySelector("[data-labels]");
    const thread = root.querySelector("[data-thread]");
    const input = root.querySelector("[data-input]");
    const sendBtn = root.querySelector("[data-send]");
    const steps = [...root.querySelectorAll("[data-step]")];
    const retrieved = root.querySelector("[data-retrieved]");
    const retrievedTitle = root.querySelector("[data-retrieved-title]");
    const retrievedList = root.querySelector("[data-retrieved-list]");

    let loaded = false;
    const io = new IntersectionObserver(
        (entries) => {
            const vis = entries[0].isIntersecting;
            if (vis && !loaded) {
                loaded = true;
                import("three").then((THREE) => start(THREE));
            }
            visible = vis;
            if (api) api.setRunning(vis);
        },
        { rootMargin: "150px 0px" }
    );
    let visible = false;
    let api = null;
    io.observe(root);

    function start(THREE) {
        /* ----- point cloud ----- */
        const rand = mulberry32(42);
        const gauss = () => {
            let u = 0, v = 0;
            while (u === 0) u = rand();
            while (v === 0) v = rand();
            return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        };
        const pts = []; // {p:[x,y,z], cluster:index|-1}
        CLUSTERS.forEach((cl, ci) => {
            for (let i = 0; i < cl.count; i++) {
                const r = 0.42;
                pts.push({ p: [cl.c[0] + gauss() * r, cl.c[1] + gauss() * r * 0.9, cl.c[2] + gauss() * r], cluster: ci });
            }
        });
        for (let i = 0; i < OTHER.count; i++) {
            pts.push({ p: [(rand() - 0.5) * 4.4, (rand() - 0.5) * 3.6, (rand() - 0.5) * 4.0], cluster: -1 });
        }
        const pos = new Float32Array(pts.length * 3);
        const col = new Float32Array(pts.length * 3);
        const tmp = new THREE.Color();
        pts.forEach((pt, i) => {
            pos.set(pt.p, i * 3);
            tmp.setHex(pt.cluster >= 0 ? CLUSTERS[pt.cluster].color : OTHER.color).convertSRGBToLinear();
            col.set([tmp.r, tmp.g, tmp.b], i * 3);
        });

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
        camera.position.set(0, 1.1, 9.6);
        camera.lookAt(0, -0.55, 0);

        const world = new THREE.Group();
        world.rotation.y = -0.35;
        scene.add(world);

        // faint frame of the space
        const box = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(4.8, 3.8, 4.4)),
            new THREE.LineBasicMaterial({ color: 0x3a3f8f, transparent: true, opacity: 0.35 })
        );
        world.add(box);
        const grid = new THREE.GridHelper(4.4, 8, 0x2a2f78, 0x2a2f78);
        grid.scale.x = 4.8 / 4.4;
        grid.position.y = -1.9;
        grid.material.transparent = true;
        grid.material.opacity = 0.35;
        world.add(grid);

        const disc = discTexture(THREE);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        const cloudMat = new THREE.PointsMaterial({
            size: 0.14, map: disc, vertexColors: true, transparent: true, opacity: 1,
            depthWrite: false, alphaTest: 0.05,
        });
        world.add(new THREE.Points(geo, cloudMat));

        // highlighted neighbours (glow + core)
        const nPos = new Float32Array(K * 3);
        const nGeo = new THREE.BufferGeometry();
        nGeo.setAttribute("position", new THREE.BufferAttribute(nPos, 3));
        const glowMat = new THREE.PointsMaterial({ size: 0.6, map: disc, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        const coreMat = new THREE.PointsMaterial({ size: 0.24, map: disc, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
        world.add(new THREE.Points(nGeo, glowMat), new THREE.Points(nGeo, coreMat));

        // links from query to neighbours
        const lPos = new Float32Array(K * 6);
        const lGeo = new THREE.BufferGeometry();
        lGeo.setAttribute("position", new THREE.BufferAttribute(lPos, 3));
        const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
        world.add(new THREE.LineSegments(lGeo, lineMat));

        // query point + pulse ring
        const qGeo = new THREE.BufferGeometry();
        const qPos = new Float32Array(3);
        qGeo.setAttribute("position", new THREE.BufferAttribute(qPos, 3));
        const qMat = new THREE.PointsMaterial({ size: 0.36, map: disc, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
        const qGlowMat = new THREE.PointsMaterial({ size: 1.0, map: disc, color: 0x5b5bff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        world.add(new THREE.Points(qGeo, qGlowMat), new THREE.Points(qGeo, qMat));
        const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTexture(THREE, true), color: 0xa9a9ff, transparent: true, opacity: 0, depthWrite: false }));
        world.add(ring);

        /* ----- cluster labels (HTML, projected) ----- */
        const labels = CLUSTERS.map((cl) => {
            const n = el("span", "ai-vector__label");
            const dot = el("i");
            dot.style.background = cl.css;
            n.append(dot, el("b", null, cl.name), el("small", null, String(cl.count)));
            labelsBox.append(n);
            return { node: n, at: new THREE.Vector3(cl.c[0], cl.c[1] + 0.85, cl.c[2]) };
        });
        const v = new THREE.Vector3();

        /* ----- layout ----- */
        let W = 1, H = 1, labelTop = 84;
        const hud = root.querySelector('.ai-vector__hud');
        function resize() {
            const r = stage.getBoundingClientRect();
            W = Math.max(1, r.width); H = Math.max(1, r.height);
            labelTop = hud.offsetTop + hud.offsetHeight + 36;
            renderer.setSize(W, H, false);
            camera.aspect = W / H;
            // keep the whole space in view on narrow stages
            // fit the width of the space on narrow (portrait) stages
            const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
            const narrow = camera.aspect < 1;
            camera.position.set(0, 1.1, Math.max(9.6, 2.5 / halfTan));
            camera.lookAt(0, narrow ? -0.15 : -0.55, 0);
            camera.updateProjectionMatrix();
            if (!running) draw();
        }
        new ResizeObserver(resize).observe(stage);

        /* ----- state animated by the timeline ----- */
        const S = { q: null, qFrom: null, qT: 0, linkT: 0, nbT: 0, dim: 0, ringT: 1 };

        function knn(p) {
            return pts
                .map((pt, i) => ({ i, d: Math.hypot(pt.p[0] - p[0], pt.p[1] - p[1], pt.p[2] - p[2]) }))
                .sort((a, b) => a.d - b.d)
                .slice(0, K);
        }

        function setQuery(turn) {
            const cl = CLUSTERS.find((c) => c.id === turn.cluster);
            const p = [cl.c[0] + turn.off[0], cl.c[1] + turn.off[1], cl.c[2] + turn.off[2]];
            const nb = knn(p);
            nb.forEach((n, k) => {
                nPos.set(pts[n.i].p, k * 3);
                lPos.set(p, k * 6);
                lPos.set(pts[n.i].p, k * 6 + 3);
            });
            nGeo.attributes.position.needsUpdate = true;
            lGeo.attributes.position.needsUpdate = true;
            glowMat.color.setHex(cl.color);
            S.q = p;
            S.qFrom = [p[0], p[1] + 2.6, p[2]];
            const sim = 1 - nb[0].d / 6;
            return { cl, nb, sim };
        }

        function draw() {
            // query position
            if (S.q) {
                const t = ease(clamp01(S.qT));
                for (let i = 0; i < 3; i++) qPos[i] = S.qFrom[i] + (S.q[i] - S.qFrom[i]) * t;
                qGeo.attributes.position.needsUpdate = true;
                ring.position.set(S.q[0], S.q[1], S.q[2]);
            }
            const qa = clamp01(S.qT * 2);
            qMat.opacity = qa;
            qGlowMat.opacity = qa * 0.55;
            const rt = clamp01(S.ringT);
            ring.material.opacity = S.q && rt < 1 ? (1 - rt) * 0.9 : 0;
            ring.scale.setScalar(0.2 + rt * 1.6);
            lineMat.opacity = clamp01(S.linkT) * 0.75;
            glowMat.opacity = clamp01(S.nbT) * 0.7;
            coreMat.opacity = clamp01(S.nbT);
            cloudMat.opacity = 1 - S.dim * 0.4;

            renderer.render(scene, camera);

            world.updateMatrixWorld();
            labels.forEach((l) => {
                v.copy(l.at).applyMatrix4(world.matrixWorld).project(camera);
                const x = (v.x * 0.5 + 0.5) * W;
                // keep labels clear of the HUD and inside the stage
                const y = Math.max(labelTop, (-v.y * 0.5 + 0.5) * H);
                l.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
            });
        }

        /* ----- clock: advances only while running (on screen, tab visible) ----- */
        let running = false;
        let raf = 0, last = 0, clock = 0;
        const waiters = [];
        const tweens = [];
        const sleep = (ms) => new Promise((r) => waiters.push({ at: clock + ms, r }));
        const tween = (key, to, ms) =>
            new Promise((r) => tweens.push({ key, from: S[key], to, start: clock, ms, r }));

        function frame(now) {
            const dt = Math.min(now - (last || now), 50);
            last = now;
            clock += dt;
            world.rotation.y = -0.35 + Math.sin(clock * 0.00011) * 0.55;
            for (let i = tweens.length - 1; i >= 0; i--) {
                const tw = tweens[i];
                const k = clamp01((clock - tw.start) / tw.ms);
                S[tw.key] = tw.from + (tw.to - tw.from) * k;
                if (k >= 1) { tweens.splice(i, 1); tw.r(); }
            }
            for (let i = waiters.length - 1; i >= 0; i--) {
                if (clock >= waiters[i].at) waiters.splice(i, 1)[0].r();
            }
            draw();
            raf = requestAnimationFrame(frame);
        }

        api = {
            setRunning(on) {
                if (reduce) return;
                if (on && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); }
                if (!on && running) { running = false; cancelAnimationFrame(raf); }
            },
        };

        /* ----- chat UI ----- */
        function scrollThread() {
            thread.scrollTop = thread.scrollHeight;
        }
        function aiBubble() {
            const row = el("div", "ai-chat__row ai-chat__row--ai");
            const head = el("div", "ai-chat__who");
            head.append(el("span", "ai-chat__avatar", "AI"), el("span", null, "Assistant"));
            const bubble = el("div", "ai-chat__bubble");
            row.append(head, bubble);
            thread.append(row);
            return { row, bubble };
        }
        function userBubble(text) {
            const row = el("div", "ai-chat__row ai-chat__row--user");
            row.append(el("div", "ai-chat__bubble", text));
            thread.append(row);
            scrollThread();
        }
        function sourceChip(bubble, cl, n) {
            const chip = el("span", "ai-chat__source");
            const dot = el("i");
            dot.style.background = cl.css;
            chip.append(dot, document.createTextNode(`${n} similar responses · ${cl.name}`));
            bubble.before(chip);
        }
        function setStep(i) {
            steps.forEach((s, k) => s.classList.toggle("is-active", k === i));
        }
        function showRetrieved(cl, sim, instant) {
            retrievedTitle.textContent = `Nearest to the message · similarity ${sim.toFixed(2)}`;
            retrievedList.replaceChildren(
                ...cl.quotes.map((q) => {
                    const li = el("li");
                    const dot = el("i");
                    dot.style.background = cl.css;
                    li.append(dot, document.createTextNode(`“${q}”`));
                    if (instant) li.classList.add("is-in");
                    return li;
                })
            );
            retrieved.classList.add("is-in");
        }

        /* ----- still frame for reduced motion ----- */
        if (reduce) {
            let lastQ = null;
            SCRIPT.forEach((turn) => {
                if (turn.user) {
                    userBubble(turn.user);
                    lastQ = setQuery(turn);
                }
                const { bubble } = aiBubble();
                if (turn.user) sourceChip(bubble, lastQ.cl, K);
                bubble.textContent = turn.ai;
            });
            Object.assign(S, { qT: 1, linkT: 1, nbT: 1, dim: 1, ringT: 1 });
            showRetrieved(lastQ.cl, lastQ.sim, true);
            setStep(2);
            scrollThread();
            resize();
            return;
        }

        /* ----- the timeline ----- */
        async function typeInto(node, text, perChar) {
            for (let i = 1; i <= text.length; i++) {
                node.textContent = text.slice(0, i);
                await sleep(perChar);
            }
        }
        async function typeWords(node, text) {
            const words = text.split(" ");
            for (let i = 1; i <= words.length; i++) {
                node.textContent = words.slice(0, i).join(" ");
                scrollThread();
                await sleep(55 + Math.random() * 40);
            }
        }
        async function aiSay(text, ctx) {
            const { bubble } = aiBubble();
            bubble.classList.add("is-typing");
            bubble.append(el("span", "ai-chat__dots", ""));
            scrollThread();
            await sleep(900);
            bubble.classList.remove("is-typing");
            bubble.textContent = "";
            if (ctx) sourceChip(bubble, ctx.cl, K);
            await typeWords(bubble, text);
        }

        async function run() {
            for (;;) {
                thread.classList.remove("is-out");
                thread.replaceChildren();
                retrieved.classList.remove("is-in");
                setStep(-1);
                await sleep(500);
                for (const turn of SCRIPT) {
                    let ctx = null;
                    if (turn.user) {
                        await sleep(1100);
                        input.classList.add("is-typing");
                        await typeInto(input, turn.user, 38);
                        await sleep(250);
                        sendBtn.classList.add("is-pressed");
                        await sleep(160);
                        sendBtn.classList.remove("is-pressed");
                        input.classList.remove("is-typing");
                        input.textContent = "";
                        userBubble(turn.user);

                        // reset the previous search
                        retrieved.classList.remove("is-in");
                        await Promise.all([tween("linkT", 0, 300), tween("nbT", 0, 300), tween("qT", 0, 300)]);

                        // 1 embed: the message lands in the space
                        setStep(0);
                        ctx = setQuery(turn);
                        S.ringT = 1;
                        tween("dim", 1, 700);
                        await tween("qT", 1, 1000);
                        S.ringT = 0;
                        tween("ringT", 1, 900);

                        // 2 search: nearest neighbours light up
                        setStep(1);
                        await tween("linkT", 1, 600);
                        await tween("nbT", 1, 400);
                        showRetrieved(ctx.cl, ctx.sim);
                        const items = [...retrievedList.children];
                        for (const li of items) {
                            li.classList.add("is-in");
                            await sleep(220);
                        }
                        await sleep(300);

                        // 3 answer: grounded in what was found
                        setStep(2);
                    }
                    await aiSay(turn.ai, ctx);
                    await sleep(turn.user ? 1800 : 600);
                }
                await sleep(3200);
                thread.classList.add("is-out");
                await Promise.all([tween("linkT", 0, 500), tween("nbT", 0, 500), tween("qT", 0, 500), tween("dim", 0, 500)]);
                retrieved.classList.remove("is-in");
                await sleep(600);
            }
        }

        resize();
        api.setRunning(visible && !document.hidden);
        run();
    }
}
