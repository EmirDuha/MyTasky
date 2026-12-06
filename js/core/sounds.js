// ===== SOUND EFFECTS =====
// Small sounds made on the fly with the Web Audio API (no audio files needed).
//   sfx('done')  → plays a sound, unless sounds are switched off (state.sound === false)
//   sfx('alarm', { always: true }) → plays even when sounds are off (the timer alarm)
//   sfx('alarm', { volume: 0.5 })  → quieter (Settings → Timer alarm volume)
// Each recipe draws into any audio context, so the same sounds can also be rendered offline
// (that's how the tests check they're audible and not clipping).
// The list at the bottom says when each one plays.
// Uses core.js (state).

let audioCtx = null;

// browsers only allow sound after the first real click / tap / key press, so get ready on the first one.
// Before that, don't even try: the browser would refuse and print a warning every time.
const userHasInteracted = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
function unlockAudio() {
    if (!audioCtx && !userHasInteracted()) return null;
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended' && userHasInteracted()) audioCtx.resume().catch(() => { });
    } catch (e) { audioCtx = null; }
    return audioCtx;
}
document.addEventListener('pointerdown', unlockAudio, { capture: true });
document.addEventListener('keydown', unlockAudio, { capture: true });

function soundOn() { return state.sound !== false; }
// Settings → Master volume: 0 … 1, for every sound (the timer alarm too); 1 = 100% (the default)
function masterVolume() { const v = state.masterVolume; return typeof v === 'number' && v >= 0 && v <= 1 ? v : 1; }
// Settings → Timer alarm volume: 0 … 2, on top of the master volume; 1 = 100% (the default)
const ALARM_MAX = 2;   // the alarm can be turned up to 200% (Settings); keep it in step with the slider's max in index.html
function alarmVolume() { const v = state.alarmVolume; return typeof v === 'number' && v >= 0 && v <= ALARM_MAX ? v : 1; }
// volume: 1 = normal, below 1 quieter, above 1 louder (the timer's alarms use alarmVolume()); the master volume applies on top
function sfx(name, { always = false, volume = 1 } = {}) {
    volume *= masterVolume();
    if ((!soundOn() && !always) || !SOUNDS[name] || volume <= 0) return;
    const ctx = unlockAudio(); if (!ctx) return;
    try {
        let out = ctx.destination;
        if (volume !== 1) { out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination); }
        SOUNDS[name](ctx, out, ctx.currentTime + 0.01);
    } catch (e) { }
}

// ----- building blocks -----
// a tone with a soft attack and fade-out; `to` slides the pitch
function tone(ctx, out, t, { freq, to, dur = 0.15, type = 'sine', gain = 0.2, attack = 0.008 }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    g.gain.value = 0.0001;              // silent until its start (otherwise a rounding slip can let one loud sample through)
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.02);
}
// a burst of filtered noise (cracks, whooshes); `to` sweeps the filter
function noise(ctx, out, t, { dur = 0.2, filter = 'bandpass', freq = 1000, to, q = 1, gain = 0.3, attack = 0.005 }) {
    const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = filter; f.Q.value = q;
    g.gain.value = 0.0001;              // silent until its start (see tone)
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t); src.stop(t + dur + 0.02);
}

// ----- the sounds -----
const SOUNDS = {
    // task added: a small bubble pop
    pop: (c, o, t) => tone(c, o, t, { freq: 520, to: 880, dur: 0.09, gain: 0.16 }),
    // task done: two bright rising notes
    done: (c, o, t) => {
        tone(c, o, t, { freq: 880, dur: 0.14, type: 'triangle', gain: 0.18 });
        tone(c, o, t + 0.08, { freq: 1318.5, dur: 0.26, type: 'triangle', gain: 0.17 });
    },
    // un-ticked: a soft falling note
    undo: (c, o, t) => tone(c, o, t, { freq: 560, to: 360, dur: 0.14, gain: 0.13 }),
    // subtask / lap: a tiny tick
    tick: (c, o, t) => tone(c, o, t, { freq: 1900, dur: 0.035, type: 'triangle', gain: 0.09, attack: 0.002 }),
    // the dial passing a minute: an even quieter tick, like a kitchen timer
    dial: (c, o, t) => tone(c, o, t, { freq: 2600, dur: 0.018, type: 'triangle', gain: 0.045, attack: 0.001 }),
    // card breaking: a sharp crack, a smaller one, and a low thud as the pieces fall
    crack: (c, o, t) => {
        noise(c, o, t, { dur: 0.09, filter: 'highpass', freq: 1800, gain: 0.24, attack: 0.002 });
        noise(c, o, t + 0.05, { dur: 0.06, filter: 'highpass', freq: 2600, gain: 0.14, attack: 0.002 });
        tone(c, o, t + 0.02, { freq: 150, to: 55, dur: 0.22, gain: 0.22, attack: 0.004 });
    },
    // sent to the archive: an airy whoosh going up
    whoosh: (c, o, t) => noise(c, o, t, { dur: 0.38, freq: 350, to: 2600, q: 0.8, gain: 0.55, attack: 0.12 }),
    // back from the archive: a whoosh coming down + a little note
    restore: (c, o, t) => {
        noise(c, o, t, { dur: 0.3, freq: 2400, to: 400, q: 0.8, gain: 0.45, attack: 0.09 });
        tone(c, o, t + 0.2, { freq: 988, dur: 0.18, type: 'triangle', gain: 0.13 });
    },
    // routine ticked for today: a clear bell-like ding
    ding: (c, o, t) => {
        tone(c, o, t, { freq: 1046.5, dur: 0.45, gain: 0.17, attack: 0.004 });
        tone(c, o, t, { freq: 2093, dur: 0.25, gain: 0.05, attack: 0.004 });
    },
    // every task done: a quick happy arpeggio
    cheer: (c, o, t) => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(c, o, t + i * 0.075, { freq: f, dur: i === 3 ? 0.4 : 0.16, type: 'triangle', gain: 0.15 })),
    // timer started
    start: (c, o, t) => {
        tone(c, o, t, { freq: 660, dur: 0.07, type: 'triangle', gain: 0.13 });
        tone(c, o, t + 0.07, { freq: 990, dur: 0.1, type: 'triangle', gain: 0.13 });
    },
    // a timer alarm (time left) is reached: a short, bright double beep
    chime: (c, o, t) => {
        tone(c, o, t, { freq: 1318.5, dur: 0.09, type: 'triangle', gain: 0.2, attack: 0.004 });
        tone(c, o, t + 0.12, { freq: 1760, dur: 0.16, type: 'triangle', gain: 0.2, attack: 0.004 });
    },
    // countdown finished: three beeps
    alarm: (c, o, t) => [0, 0.35, 0.7].forEach(d => tone(c, o, t + d, { freq: 880, dur: 0.25, gain: 0.25, attack: 0.02 })),

    // ----- moving around (kept very quiet: you hear these a lot) -----
    // a pop-up opens / closes: a soft bubble rising / sinking
    open: (c, o, t) => tone(c, o, t, { freq: 420, to: 720, dur: 0.12, gain: 0.07, attack: 0.02 }),
    close: (c, o, t) => tone(c, o, t, { freq: 620, to: 380, dur: 0.1, gain: 0.06, attack: 0.015 }),
    // switching tabs: a light wooden tock
    tab: (c, o, t) => {
        tone(c, o, t, { freq: 1180, to: 880, dur: 0.045, type: 'triangle', gain: 0.06, attack: 0.002 });
        noise(c, o, t, { dur: 0.025, filter: 'bandpass', freq: 3000, q: 2, gain: 0.04, attack: 0.001 });
    },
    // theme: lights on (rising) / lights off (falling, softer), each with a switch click
    day: (c, o, t) => {
        noise(c, o, t, { dur: 0.02, filter: 'highpass', freq: 3500, gain: 0.12, attack: 0.001 });
        tone(c, o, t + 0.02, { freq: 523.25, to: 1046.5, dur: 0.28, gain: 0.09, attack: 0.03 });
    },
    night: (c, o, t) => {
        noise(c, o, t, { dur: 0.02, filter: 'highpass', freq: 3000, gain: 0.1, attack: 0.001 });
        tone(c, o, t + 0.02, { freq: 784, to: 392, dur: 0.38, gain: 0.08, attack: 0.03 });
    },

    // ----- select mode & bulk changes -----
    select: (c, o, t) => { tone(c, o, t, { freq: 700, dur: 0.05, type: 'triangle', gain: 0.09 }); tone(c, o, t + 0.06, { freq: 1050, dur: 0.07, type: 'triangle', gain: 0.09 }); },
    deselect: (c, o, t) => { tone(c, o, t, { freq: 1050, dur: 0.05, type: 'triangle', gain: 0.08 }); tone(c, o, t + 0.06, { freq: 700, dur: 0.07, type: 'triangle', gain: 0.08 }); },
    // a card picked / let go: a small click, higher when picked
    pick: (c, o, t) => tone(c, o, t, { freq: 1500, dur: 0.035, type: 'triangle', gain: 0.1, attack: 0.002 }),
    unpick: (c, o, t) => tone(c, o, t, { freq: 1000, dur: 0.035, type: 'triangle', gain: 0.08, attack: 0.002 }),
    // several tasks changed at once: a rubber stamp — a soft thud and a ping
    stamp: (c, o, t) => {
        noise(c, o, t, { dur: 0.06, filter: 'lowpass', freq: 900, gain: 0.3, attack: 0.002 });
        tone(c, o, t, { freq: 160, to: 90, dur: 0.08, gain: 0.16, attack: 0.002 });
        tone(c, o, t + 0.05, { freq: 1480, dur: 0.18, type: 'triangle', gain: 0.1 });
    },

    // ----- small things -----
    // subtask added: a tiny pop, lighter than a task's
    blip: (c, o, t) => tone(c, o, t, { freq: 760, to: 1150, dur: 0.06, gain: 0.11 }),
    // a new category / routine: a pop with a sparkle on top
    create: (c, o, t) => {
        tone(c, o, t, { freq: 520, to: 880, dur: 0.09, gain: 0.15 });
        tone(c, o, t + 0.08, { freq: 1760, dur: 0.12, gain: 0.06 });
        tone(c, o, t + 0.13, { freq: 2349, dur: 0.16, gain: 0.05 });
    },
    // something small thrown away (subtask, category): a quick paper crumple
    trash: (c, o, t) => [0, 0.035, 0.075].forEach((d, i) =>
        noise(c, o, t + d, { dur: 0.05, filter: 'bandpass', freq: [2200, 1500, 2800][i], q: 1.5, gain: 0.16, attack: 0.002 })),
    // "that didn't work": a gentle two-note "uh-uh"
    error: (c, o, t) => {
        tone(c, o, t, { freq: 330, dur: 0.1, type: 'triangle', gain: 0.14 });
        tone(c, o, t + 0.13, { freq: 247, dur: 0.16, type: 'triangle', gain: 0.14 });
    },
    // a question that deletes something: one low, serious note
    warn: (c, o, t) => tone(c, o, t, { freq: 294, to: 262, dur: 0.22, type: 'triangle', gain: 0.12, attack: 0.02 }),

    // ----- rewards -----
    // the last task due today: a quick "yay" — three notes and a sparkle
    yay: (c, o, t) => {
        [659.25, 783.99, 1046.5].forEach((f, i) => tone(c, o, t + i * 0.07, { freq: f, dur: i === 2 ? 0.3 : 0.12, type: 'triangle', gain: 0.15 }));
        tone(c, o, t + 0.25, { freq: 2093, dur: 0.2, gain: 0.05 });
    },
    // big confetti burst: paper rustling out
    confetti: (c, o, t) => [0, 0.045, 0.1, 0.16, 0.23, 0.31].forEach((d, i) =>
        noise(c, o, t + d, { dur: 0.07, filter: 'highpass', freq: 3000 + (i % 3) * 900, gain: 0.09 - i * 0.011, attack: 0.002 })),
    // level up: a little fanfare climbing up, a warm chord and sparkles
    levelup: (c, o, t) => {
        [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(c, o, t + i * 0.08, { freq: f, dur: 0.14, type: 'triangle', gain: 0.13 }));
        [523.25, 659.25, 783.99, 1046.5].forEach(f => tone(c, o, t + 0.34, { freq: f, dur: 0.75, type: 'triangle', gain: 0.07, attack: 0.02 }));
        [2093, 2637, 3136].forEach((f, i) => tone(c, o, t + 0.42 + i * 0.07, { freq: f, dur: 0.18, gain: 0.04 }));
    },
    // a medal: two clinks of a small bell (bells ring with "out of tune" overtones)
    medal: (c, o, t) => [[1568, 0], [2093, 0.13]].forEach(([f, d]) => {
        tone(c, o, t + d, { freq: f, dur: 0.9, gain: 0.11, attack: 0.002 });
        tone(c, o, t + d, { freq: f * 2.76, dur: 0.4, gain: 0.035, attack: 0.002 });
        tone(c, o, t + d, { freq: f * 5.4, dur: 0.18, gain: 0.015, attack: 0.002 });
    })
};