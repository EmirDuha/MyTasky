// ===== ORANGE TREE =====
// The picture on the Progress tab. Drawn as SVG from your data, nothing random — it looks the same every time.
//   size & shape  grow with your level: Seedling → Sapling → Young tree → Blossoming → Orange tree → Golden tree
//   oranges       every task you finished this week (Mon–Sun) hangs on it; hover one to see which task it was.
//                 If the tree is still too small to hold them all, the rest wait on the grass.
//   basket        on Monday the tree is picked: everything finished before this week is in the basket.
// Uses core.js (state, $, esc, dateKey, mondayIndex) and progress.js (totalXp, levelOf, rewardStats, GOLD_LEVEL).
// Texts go through i18n.js (T, num, LOCALE).

const TREE_STAGES = [
    { from: 1, name: T('Seedling'), icon: '🌱' },
    { from: 5, name: T('Sapling'), icon: '🌿' },
    { from: 15, name: T('Young tree'), icon: '🌳' },
    { from: 30, name: T('Blossoming tree'), icon: '🌸' },
    { from: 50, name: T('Orange tree'), icon: '🍊' },
    { from: 100, name: T('Golden tree'), icon: '✨' }
];
const treeStage = level => [...TREE_STAGES].reverse().find(s => level >= s.from);
const GROUND = 236, MID = 200;          // where the grass is, and the trunk's x
// the hill is an ellipse: how high its top edge is at x (so things sit on it, not above it)
const HILL = { cy: GROUND + 52, rx: 230, ry: 58 };
const hillTop = x => HILL.cy - HILL.ry * Math.sqrt(Math.max(0, 1 - ((x - MID) / HILL.rx) ** 2));

// tasks finished this week, oldest first (so each keeps its spot on the tree)
function weekOranges() {
    const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - mondayIndex(monday));
    return [...state.tasks, ...state.archive].filter(t => t.done && t.doneAt >= monday.getTime()).sort((a, b) => a.doneAt - b.doneAt);
}

// 0 (just started) … 1 (full size, reached at level 50); grows a little with every bit of XP
function treeSize(level, frac) { return Math.min(1, (level - 1 + frac) / 49); }
// how many oranges fit on the crown: 4 on a fresh sapling … 28 on a grown tree
const treeRoom = s => Math.round(4 + 24 * s);

// ----- drawing helpers -----
const f1 = n => +n.toFixed(1);
function orange(x, y, r, t, i, fresh) {
    return `<g class="t-orange${fresh ? ' new' : ''}" style="--d:${(i % 6) * 40}ms;transform-origin:${f1(x)}px ${f1(y)}px">
      <title>${esc(t.title)}</title>
      <circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" class="t-fruit"/>
      <circle cx="${f1(x - r * 0.35)}" cy="${f1(y - r * 0.35)}" r="${f1(r * 0.32)}" class="t-shine"/>
      <path d="M${f1(x)} ${f1(y - r)} q${f1(r * 0.5)} ${f1(-r * 0.7)} ${f1(r * 1.1)} ${f1(-r * 0.5)} q${f1(-r * 0.5)} ${f1(r * 0.6)} ${f1(-r * 1.1)} ${f1(r * 0.5)}z" class="t-leafy"/>
    </g>`;
}
// spots inside the crown, spread out like sunflower seeds
function crownSpots(cx, cy, R, n) {
    return Array.from({ length: n }, (_, i) => {
        const r = R * 0.8 * Math.sqrt((i + 0.6) / n), a = i * 2.39996;
        const jx = ((i * 37) % 9) - 4, jy = ((i * 53) % 7) - 3;        // a little untidiness, same every time
        return [cx + Math.cos(a) * r * 1.12 + jx, cy + Math.sin(a) * r * 0.86 + jy];
    });
}
// spots on the grass, alternating left and right of the trunk — but never in front of the basket
function grassSpots(n, gap) {
    const left = [], right = [];
    for (let x = MID - gap; x >= 40; x -= 15) left.push(x);
    for (let x = MID + gap; x <= 300; x += 15) right.push(x);
    const xs = [];
    for (let i = 0; xs.length < n && (i < left.length || i < right.length); i++) {
        if (i < left.length) xs.push(left[i]);
        if (i < right.length && xs.length < n) xs.push(right[i]);
    }
    return xs.map(x => [x, hillTop(x) - 4]);
}

function treeSvg(level, frac, oranges, basket, seen) {
    const s = treeSize(level, frac), gold = level >= GOLD_LEVEL;
    const stage = treeStage(level);
    let top = '', fruit = '', ground = '', shown = 0;

    if (level < 5) {
        // seedling: a little stem with two leaves, like the one on the logo
        const k = 0.75 + 0.25 * ((level - 1 + frac) / 4), h = 34 * k;
        top = `<path d="M${MID} ${GROUND} q-3 ${f1(-h * 0.5)} 0 ${f1(-h)}" class="t-stem" stroke-width="${f1(4 * k)}"/>
          <g transform="translate(${MID} ${f1(GROUND - h)}) scale(${f1(k)})">
            <path d="M0 0 C6 -16 26 -22 44 -18 C32 -6 16 2 0 0Z" class="t-leaf-a"/>
            <path d="M0 0 C16 -6 32 -10 44 -18 C34 0 14 8 0 0Z" class="t-leaf-b"/>
            <path d="M0 0 C-6 -14 -22 -20 -36 -16 C-26 -4 -12 2 0 0Z" class="t-leaf-a"/>
            <path d="M0 0 C-12 -6 -26 -10 -36 -16 C-28 -2 -12 6 0 0Z" class="t-leaf-b"/>
          </g>`;
        const spots = grassSpots(Math.min(oranges.length, 14), 34);
        shown = spots.length;
        ground = spots.map(([x, y], i) => orange(x, y, 7, oranges[i], i, !seen.has(oranges[i].id))).join('');
    } else {
        const h = 30 + 108 * s, R = 30 + 54 * s, w = 7 + 15 * s;
        const cx = MID, cy = GROUND - h;
        // trunk with a flared foot and two branches reaching into the crown
        top = `<path class="t-trunk" d="M${f1(MID - w / 2 - w * 0.5)} ${GROUND} Q${f1(MID - w / 2)} ${f1(GROUND - 8)} ${f1(MID - w / 2)} ${f1(GROUND - h * 0.5)}
              L${f1(MID - w * 0.3)} ${f1(cy)} L${f1(MID + w * 0.3)} ${f1(cy)} L${f1(MID + w / 2)} ${f1(GROUND - h * 0.5)}
              Q${f1(MID + w / 2)} ${f1(GROUND - 8)} ${f1(MID + w / 2 + w * 0.5)} ${GROUND}Z"/>
          <path class="t-branch" stroke-width="${f1(w * 0.35)}" d="M${MID} ${f1(cy + h * 0.25)} q${f1(-R * 0.3)} ${f1(-R * 0.2)} ${f1(-R * 0.55)} ${f1(-R * 0.45)}"/>
          <path class="t-branch" stroke-width="${f1(w * 0.3)}" d="M${MID} ${f1(cy + h * 0.15)} q${f1(R * 0.3)} ${f1(-R * 0.25)} ${f1(R * 0.5)} ${f1(-R * 0.55)}"/>`;
        // the crown: a soft cloud of circles, dark at the back, lighter in front
        const blob = (dx, dy, r, cls) => `<circle cx="${f1(cx + dx * R * 1.12)}" cy="${f1(cy + dy * R * 0.9)}" r="${f1(r * R)}" class="${cls}"/>`;
        const crown = [
            // body of leaves
            [0, 0.05, 0.92, 't-crown-a'], [-0.62, 0.22, 0.55, 't-crown-a'], [0.62, 0.22, 0.55, 't-crown-a'],
            [-0.38, -0.48, 0.55, 't-crown-a'], [0.38, -0.48, 0.55, 't-crown-a'], [0, -0.62, 0.5, 't-crown-a'],
            [-0.32, 0.45, 0.5, 't-crown-a'], [0.32, 0.45, 0.5, 't-crown-a'],
            // sunlit clumps on the upper left
            [-0.47, -0.43, 0.4, 't-crown-b'], [-0.06, -0.62, 0.38, 't-crown-b'], [-0.66, 0.08, 0.34, 't-crown-b'], [0.32, -0.52, 0.3, 't-crown-b'],
            // a few bright spots
            [-0.52, -0.58, 0.15, 't-crown-c'], [-0.14, -0.8, 0.12, 't-crown-c'], [-0.78, -0.05, 0.11, 't-crown-c']
        ].map(([dx, dy, r, c]) => blob(dx, dy, r, c)).join('');
        // blossoms from level 30 (lots), a few left on the grown tree
        const flowers = level < 30 ? 0 : level < 50 ? 14 : 5;
        const blossoms = crownSpots(cx, cy, R, flowers + 3).slice(3).map(([x, y], i) =>
            `<g class="t-flower" transform="translate(${f1(x + ((i * 7) % 11) - 5)} ${f1(y + ((i * 5) % 9) - 4)})">${[0, 72, 144, 216, 288].map(a => `<circle r="2.6" cx="${f1(Math.cos(a * Math.PI / 180) * 3)}" cy="${f1(Math.sin(a * Math.PI / 180) * 3)}"/>`).join('')}<circle r="1.6" class="t-flower-mid"/></g>`).join('');
        // golden tree: little twinkles around the crown
        const twinkles = gold ? crownSpots(cx, cy, R * 1.25, 9).map(([x, y], i) =>
            `<path class="t-twinkle" style="--d:${i * 0.4}s" d="M${f1(x)} ${f1(y - 6)} l1.6 4.4 4.4 1.6 -4.4 1.6 -1.6 4.4 -1.6 -4.4 -4.4 -1.6 4.4 -1.6z"/>`).join('') : '';

        const room = treeRoom(s), r = 5.5 + 3 * s;
        const onTree = oranges.slice(0, room), onGrass = oranges.slice(room);
        fruit = crownSpots(cx, cy, R, room).slice(0, onTree.length).map(([x, y], i) => orange(x, y, r, onTree[i], i, !seen.has(onTree[i].id))).join('');
        const spots = grassSpots(Math.min(onGrass.length, 12), w + 22);
        shown = onTree.length + spots.length;
        ground = spots.map(([x, y], i) => orange(x, y, 6.5, onGrass[i], i, !seen.has(onGrass[i].id))).join('');
        top += `<g class="t-crown">${crown}${blossoms}</g>${twinkles}`;
    }
    const extra = oranges.length - shown;
    if (extra > 0) ground += `<text x="${MID}" y="${GROUND + 22}" class="t-more" text-anchor="middle">${T('+{n} more on the grass', { n: extra })}</text>`;

    // the basket (always there, fuller as the count grows)
    const heap = basket ? Math.min(7, Math.ceil(Math.log2(basket + 1))) : 0;
    const heapSpots = [[0, 0], [-11, 2], [11, 2], [-5, -8], [6, -8], [-16, -4], [16, -4]];
    const bx = 338, by = f1(hillTop(bx) - 13);      // its bottom sits a little into the grass
    const basketSvg = `<g class="t-basket" transform="translate(${bx} ${by})">
        ${heapSpots.slice(0, heap).map(([x, y]) => `<circle cx="${x}" cy="${y - 4}" r="6.5" class="t-fruit"/><circle cx="${x - 2}" cy="${y - 6}" r="2" class="t-shine"/>`).join('')}
        <path d="M-24 -4 H24 L19 16 H-19Z" class="t-basket-body"/>
        <path d="M-22 3 H22 M-20 10 H20" class="t-basket-weave"/>
        <path d="M-17 -4 Q0 -30 17 -4" class="t-basket-handle"/>
        <text y="34" text-anchor="middle" class="t-count">${num(basket)}</text>
      </g>`;

    return `<svg class="tree-svg${gold ? ' gold' : ''}" viewBox="0 0 400 280" role="img"
        aria-label="${esc(T('{stage} at level {n}, {oranges} oranges this week, {basket} in the basket', { stage: stage.name, n: level, oranges: oranges.length, basket }))}">
      <ellipse cx="${MID}" cy="${HILL.cy}" rx="${HILL.rx}" ry="${HILL.ry}" class="t-hill"/>
      ${[[60, 0], [118, 6], [262, 4], [300, -2], [150, 10]].map(([x, d]) => `<path class="t-tuft" d="M${x} ${GROUND + d + 4} l-3 -7 m3 7 l1 -9 m-1 9 l4 -6"/>`).join('')}
      <g class="t-sway" style="transform-origin:${MID}px ${GROUND}px">${top}${fruit}</g>
      ${ground}
      ${basketSvg}
    </svg>`;
}

// ----- the card -----
// oranges already known, and when new ones arrived: an orange "pops in" during its first moments
let treeSeen = null;
const treePopAt = {};
function renderTree() {
    const xp = totalXp(), { level, into, need } = levelOf(xp);
    const oranges = weekOranges(), basket = Math.max(0, rewardStats().finished - oranges.length);
    const stage = treeStage(level), next = TREE_STAGES.find(s => s.from > level);
    const now = Date.now();
    if (!treeSeen) treeSeen = new Set(oranges.map(t => t.id));     // the first time nothing pops
    oranges.forEach(t => { if (!treeSeen.has(t.id)) { treeSeen.add(t.id); treePopAt[t.id] = now; } });
    // (counted as "seen" unless it arrived less than a moment ago — the page may be redrawn twice in a row)
    const settled = new Set(oranges.filter(t => !(now - (treePopAt[t.id] || 0) < 700)).map(t => t.id));
    $('treeSpot').innerHTML = treeSvg(level, into / need, oranges, basket, settled);
    $('treeInfo').innerHTML = `
      <span class="tree-stage">${stage.icon} <b>${stage.name}</b>${next ? ' · ' + T(/^[aeiou]/i.test(next.name) ? 'becomes an {stage} at level {n}' : 'becomes a {stage} at level {n}', { stage: next.name.toLocaleLowerCase(LOCALE), n: next.from }) : ''}</span>
      <span class="tree-counts"><span>${T('This week {n} 🍊 on the tree', { n: `<b>${oranges.length}</b>` })}</span><span>${T('Basket {n} 🧺', { n: `<b>${num(basket)}</b>` })}</span></span>`;
}