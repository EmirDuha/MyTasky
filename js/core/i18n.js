// ===== LANGUAGES =====
// The app is written in English; T('English text') gives the text in the chosen language.
//   T('Add')                              → 'Ekle' in Turkish, 'Add' in English
//   T('{n} XP to level {level}', { n, level }) → fills in the {…} parts (in any language)
// The Turkish texts are in lang-tr.js (TR), keyed by the English text.
// Settings → Language: Auto (the browser's language), English or Türkçe, saved as state.lang.
// Changing it reloads the page, so the language never changes while the app is running;
// the texts written in index.html are translated once, as soon as this file runs (translateStatic).
// Test runs (?test) are always in English.

const LANGS = { en: 'English', tr: 'Türkçe' };
const LANG_SETTING = (() => {             // what was picked in Settings: 'auto', 'en' or 'tr'
    try { const v = JSON.parse(localStorage.getItem('MyTasky.v1'))?.lang; if (v in LANGS) return v; } catch (e) { }
    return 'auto';
})();
const browserLang = () => ((navigator.languages || [navigator.language])[0] || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
let LANG = new URLSearchParams(location.search).has('test') ? 'en'
    : LANG_SETTING === 'auto' ? browserLang() : LANG_SETTING;
const LOCALE = { en: 'en-US', tr: 'tr-TR' }[LANG];        // how dates and numbers are written
document.documentElement.lang = LANG;                     // also makes CAPITALS correct (i → İ in Turkish)

const usedTexts = new Set();   // every text the app has asked for (the tests check that each one has a Turkish version)
function T(text, vars) {
    let s = text;
    usedTexts.add(text);
    if (LANG === 'tr' && TR[text] != null) s = TR[text];
    return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
}
// numbers with the right thousands mark (1,234 / 1.234), percentages the way each language writes them (50% / %50)
const num = n => Number(n).toLocaleString(LOCALE);
const pctText = p => LANG === 'tr' ? '%' + p : p + '%';

// a text with a count in it: Tn(n, '{n} active task', '{n} active tasks') — both keys get a Turkish text
const Tn = (n, one, many, vars) => T(n === 1 ? one : many, { n: num(n), ...vars });
// "3 tasks" / "1 task" in English; Turkish never adds a plural ending after a number ("3 görev")
const plural = (n, word) => LANG === 'tr' ? `${num(n)} ${T(word)}` : `${num(n)} ${word}${n === 1 ? '' : 's'}`;

// ----- the texts written in index.html -----
// Every text, title, placeholder and label is looked up once, before anything is drawn (the lists are still
// empty then, so nothing you typed can be translated by accident).
// In English nothing changes, the texts are only noted (so the tests can check them too).
function translateStatic(root = document.body) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
        const t = n.nodeValue.trim();
        if (t && /[A-Za-z]/.test(t) && !n.parentElement.closest('[translate="no"]') && T(t) !== t) n.nodeValue = n.nodeValue.replace(t, T(t));
    }
    root.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(el => {
        if (el.closest('[translate="no"]')) return;
        for (const a of ['title', 'placeholder', 'aria-label', 'alt']) {
            const v = el.getAttribute(a);
            if (v && /[A-Za-z]/.test(v) && T(v) !== v) el.setAttribute(a, T(v));
        }
    });
    // a dropdown shows a copy of its chosen option, made before the options were translated: renew it
    if (LANG !== 'en') root.querySelectorAll('select').forEach(sel => { const v = sel.value; sel.selectedIndex = -1; sel.value = v; });
}
translateStatic();   // right away: the scripts sit at the end of the page, so it is all there, and nothing is drawn yet