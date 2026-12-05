// ===== CATEGORIES =====
// Category colors (palette lives in CSS), the category dropdown and the category dialog.

const CATS = ['Casual', 'Project', 'Study']; // starting categories (first run only)
const DEFAULT_CAT = 'Casual'; // can't be deleted; tasks of deleted categories move here
const PALETTE_SIZE = 20; // colors are defined in CSS as --cat-1 ... --cat-20

// ----- colors: state.catColors = { name: paletteNumber (1-20) } — this is also the category list -----
function isValidColor(n) { return Number.isInteger(n) && n >= 1 && n <= PALETTE_SIZE; }
function nextColor() {
    const used = new Set(Object.values(state.catColors));
    for (let n = 1; n <= PALETTE_SIZE; n++) if (!used.has(n)) return n;
    return (Object.keys(state.catColors).length % PALETTE_SIZE) + 1;
}
beforeSave.push(ensureColors);        // every save: new categories get a color, broken colors get fixed
function ensureColors() {
    if (!state.catColors || typeof state.catColors !== 'object') state.catColors = {};
    const firstRun = Object.keys(state.catColors).length === 0;
    const names = [...Object.keys(state.catColors), ...(firstRun ? CATS : []), DEFAULT_CAT, ...state.tasks.map(t => t.cat).filter(Boolean)];
    names.forEach(c => { if (!isValidColor(state.catColors[c])) delete state.catColors[c]; });
    names.forEach(c => { if (!state.catColors[c]) state.catColors[c] = nextColor(); });
}
function catColor(c) { return state.catColors && state.catColors[c] ? `var(--cat-${state.catColors[c]})` : 'transparent'; }
function dot(c) { return `<i class="dot" style="--c:${catColor(c)}"></i>`; }

// ----- category dropdown in the add-task form -----
function renderCategorySelect() {
    ensureColors();
    const cats = Object.keys(state.catColors);
    const sel = $('newCat'), cur = sel.value || DEFAULT_CAT;
    // rebuilt only when the categories (or their colors) change: Chrome's DevTools wrongly reports every
    // option it throws away as an accessibility issue, and the list is redrawn after every change in the app
    const key = cats.map(c => c + ':' + state.catColors[c]).join('|');
    if (sel._key === key) { sel.value = cats.includes(cur) ? cur : DEFAULT_CAT; paintSelect(); return; }
    sel._key = key;
    // each option carries its color dot; browsers that can style dropdowns show it, others just show the name.
    // Built element by element, with the name as plain text next to the dot (a <span> around it made Chrome's
    // DevTools report an accessibility issue every time the selected category changed).
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const option = (value, ...kids) => el('option', { value }, ...kids);
    const swatch = c => { const i = el('i', { className: 'dot' }); i.style.setProperty('--c', catColor(c)); return i; };
    sel.replaceChildren(
        el('button', { type: 'button' }, document.createElement('selectedcontent')),
        ...cats.map(c => option(c, swatch(c), c)),
        document.createElement('hr'),
        option('__new', '+ New Category'),
        option('__manage', '⚙ Manage Categories'));
    sel.value = cats.includes(cur) ? cur : DEFAULT_CAT;
    paintSelect();
}
// color strip on the category dropdown shows the selected category's color
function paintSelect() { const s = $('newCat'); s.style.setProperty('--c', catColor(s.value)); }

let lastCat = DEFAULT_CAT;
$('newCat').addEventListener('change', e => {
    const v = e.target.value;
    if (v === '__new' || v === '__manage') { e.target.value = lastCat; paintSelect(); return openCats(); }
    lastCat = v; paintSelect();
});

// ----- category dialog: list + delete, create with a picked color -----
let pickedColor = 1;
function openCats() {
    pickedColor = nextColor();
    $('catName').value = '';
    renderCatDialog();
    popOpen($('catDialog'), $('newCat'));
    $('catName').focus();
}
function renderCatDialog() {
    const count = c => state.tasks.filter(t => t.cat === c).length;
    $('catList').innerHTML = Object.keys(state.catColors).map(c => `
      <li class="cat-row">
        ${dot(c)}<span class="cat-name">${esc(c)}</span>
        <span class="cat-count">${count(c)} tasks</span>
        ${c === DEFAULT_CAT ? '' : `<button type="button" class="act" data-del="${esc(c)}" title="Delete category">🗑</button>`}
      </li>`).join('');
    const owner = n => Object.keys(state.catColors).find(c => state.catColors[c] === n);
    $('swatches').innerHTML = Array.from({ length: PALETTE_SIZE }, (_, i) => i + 1).map(n => {
        const o = owner(n);
        return `<button type="button" class="swatch ${n === pickedColor ? 'on' : ''} ${o ? 'used' : ''}" data-n="${n}"
          style="--c:var(--cat-${n})" title="${o ? 'Used by ' + esc(o) : 'Free'}"></button>`;
    }).join('');
}
$('swatches').addEventListener('click', e => {
    const b = e.target.closest('.swatch'); if (!b) return;
    pickedColor = +b.dataset.n; renderCatDialog();
});
$('catList').addEventListener('click', async e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const c = b.dataset.del, n = state.tasks.filter(t => t.cat === c).length;
    const text = n ? `Its ${n} tasks will move to ${DEFAULT_CAT}.` : 'No tasks use this category.';
    if (!await askConfirm(text, { title: `Delete "${c}"?`, ok: 'Delete', danger: true, from: b })) return;
    sfx('trash');
    [...state.tasks, ...state.archive].forEach(t => { if (t.cat === c) t.cat = DEFAULT_CAT; });
    delete state.catColors[c];
    if (catFilter === c) catFilter = 'All';
    if (lastCat === c) lastCat = DEFAULT_CAT;
    commit(); renderCatDialog();
});
$('catName').addEventListener('input', e => e.target.setCustomValidity(''));
$('catForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('catName'), name = input.value.trim().slice(0, 24);
    if (!name) return input.focus();
    // "All" is the filter chip that shows every category; "__new" / "__manage" are the dropdown's own entries
    const reserved = ['all', '__new', '__manage'].includes(name.toLowerCase());
    const taken = Object.keys(state.catColors).some(c => c.toLowerCase() === name.toLowerCase());
    if (reserved || taken) {
        sfx('error');
        input.setCustomValidity(reserved ? `"${name}" is a reserved name — pick another` : 'This category already exists');
        return input.reportValidity();
    }
    state.catColors[name] = pickedColor; sfx('create');
    lastCat = name; commit();
    $('newCat').value = name; paintSelect();
    popClose($('catDialog'));
});
wireDialog($('catDialog'), { closeBtn: $('catClose') });