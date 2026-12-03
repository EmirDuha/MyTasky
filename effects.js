// ===== EFFECTS =====
// breakCard(el): the card cracks in the middle with a zigzag, its two halves tilt
// (broken ends down) and fall away. Returns a Promise that resolves when the
// element can be removed from the list.

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));

function fxLayer() {
    let layer = document.querySelector('.fx-layer');
    if (!layer) { layer = document.createElement('div'); layer.className = 'fx-layer'; document.body.appendChild(layer); }
    return layer;
}

// zigzag crack from top to bottom around x = cx
function crackEdge(cx, h) {
    const steps = Math.max(4, Math.round(h / 12)), pts = [];
    for (let i = 0; i <= steps; i++) {
        const jag = i === 0 || i === steps ? 0 : (i % 2 ? 7 : -7) + (Math.random() * 4 - 2);
        pts.push([cx + jag, (h * i) / steps]);
    }
    return pts;
}
const polygon = pts => `polygon(${pts.map(([x, y]) => `${x}px ${y}px`).join(',')})`;

// shrink the card's slot so the list slides up smoothly
function collapse(el, height) {
    const gap = parseFloat(getComputedStyle(el.parentElement).rowGap) || 0;
    el.style.overflow = 'hidden';
    return el.animate([
        { height: height + 'px', marginBottom: '0px' },
        { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginBottom: -gap + 'px' }
    ], { duration: 200, easing: 'ease-out', fill: 'forwards' }).finished;
}

function breakCard(el) {
    if (!el) return Promise.resolve();
    el.style.pointerEvents = 'none';
    const r = el.getBoundingClientRect();

    if (reduceMotion) return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).finished;

    const w = r.width, h = r.height;
    const edge = crackEdge(w * (0.45 + Math.random() * 0.1), h);
    const shapes = [
        [[0, 0], ...edge, [0, h]],   // left half
        [[w, 0], ...edge, [w, h]]    // right half
    ];

    const layer = fxLayer();
    shapes.forEach((shape, i) => {
        const piece = el.cloneNode(true);
        piece.removeAttribute('data-id');
        piece.classList.add('fx-piece');
        piece.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;width:${w}px;height:${h}px;
            margin:0;animation:none;clip-path:${polygon(shape)};transform-origin:${i ? '100%' : '0%'} 50%`;
        layer.appendChild(piece);

        const side = i ? 1 : -1;                         // left half drifts left, right half right
        const rot = (i ? -1 : 1) * (22 + Math.random() * 14); // broken ends tip downwards
        piece.animate([
            { transform: 'translate(0,0) rotate(0deg)', opacity: 1, easing: 'ease-out' },
            // 1) crack: halves part a few pixels
            { transform: `translate(${side * 4}px,0) rotate(${rot * 0.06}deg)`, opacity: 1, offset: 0.12 },
            { transform: `translate(${side * 4}px,0) rotate(${rot * 0.06}deg)`, opacity: 1, offset: 0.2, easing: 'ease-in-out' },
            // 2) broken ends tip down
            { transform: `translate(${side * 14}px,${h * 0.35}px) rotate(${rot * 0.75}deg)`, opacity: 1, offset: 0.5, easing: 'cubic-bezier(.5,0,1,.5)' },
            // 3) fall away
            { transform: `translate(${side * 34}px,${h + 180}px) rotate(${rot * 1.1}deg)`, opacity: 0 }
        ], { duration: 1050, fill: 'forwards' }).finished.then(() => piece.remove());
    });

    el.style.visibility = 'hidden';
    return wait(260).then(() => collapse(el, h));
}

// break several elements one after another (e.g. emptying the archive)
function breakAll(els, stagger = 90) {
    return Promise.all([...els].map((el, i) => wait(i * stagger).then(() => breakCard(el))));
}