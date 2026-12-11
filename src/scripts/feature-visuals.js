/**
 * AI case study feature visuals: pause the SVG motion (SMIL signals and CSS
 * keyframes) while off screen, and keep it still for prefers-reduced-motion.
 */
const visuals = document.querySelectorAll("[data-feature-visual]");
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function setRunning(box, on) {
    const svg = box.querySelector("svg");
    if (!svg) return;
    if (on) svg.unpauseAnimations();
    else svg.pauseAnimations();
    box.classList.toggle("is-paused", !on);
}

visuals.forEach((box) => setRunning(box, false));

if (!reduce && visuals.length) {
    const io = new IntersectionObserver(
        (entries) => entries.forEach((e) => setRunning(e.target, e.isIntersecting)),
        { rootMargin: "60px 0px" }
    );
    visuals.forEach((box) => io.observe(box));
}
