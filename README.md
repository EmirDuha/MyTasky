<p align="center">
  <img src="img/logo.svg" alt="Clementask logo" width="110">
</p>

<h1 align="center">Clementask</h1>

<p align="center">
  <b>A cute orange task manager.</b><br>
  Tasks, daily routines, stats, a stopwatch &amp; timer, a scratchpad, and an orange tree that grows as you get things done.
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9P0ZF4W3GD9K?mode=direct">
    <img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Download from the Microsoft Store" width="200">
  </a>
</p>

<p align="center">
  <a href="https://emirduha.github.io/Clementask/"><b>🍊 Or open it in your browser</b></a>
  &nbsp;·&nbsp; works offline &nbsp;·&nbsp; no account needed &nbsp;·&nbsp; free
</p>

<p align="center">
  <img src="img/screenshots/tasks.png" alt="Clementask: the task list" width="820">
</p>

---

## ✨ Features

### ✅ Tasks
- **Priorities**: Emergency, Important, Whatever or No Priority, each with its own color
- **Categories** with colored dots (Casual, Project and Study to start; add your own)
- **Due dates** that show *Today*, *Tomorrow* or how many days late a task is
- **Subtasks, notes and attachments**: images, PDFs, text and audio open right in the app; PowerPoint, Word and Excel files are kept with the task
- **Search, filter and drag to reorder**
- **Select mode** to finish, re-prioritize, re-date, archive or delete many tasks at once
- **Undo** for deletions, plus an **archive** for finished tasks

### 🔁 Routines
A weekly grid for daily habits. Tick off each day and keep your streak going.

### 📊 Stats & 🏆 Progress
- Active, late and completed counts, donut charts by category and priority, and a heatmap of your routines
- **XP and levels**: every finished task and routine day earns points
- **Medals** to collect, including a few secret ones 🤫
- **Your orange tree**: each task you finish this week hangs on it as an orange, and on Monday they go into the basket

### 🧰 Little tools
- ⏱ **Stopwatch** with laps
- ⏳ **Timer** with a draggable dial and extra **alarms** at the times you choose
- ✏️ **Scratchpad** for quick sketches (save as PNG)
- 📅 **Calendar** that shows what's due each day

### 🎨 Feels nice
Light and dark themes, sound effects, confetti, cards that break apart when deleted, and a layout that works on phones too. Sounds and animations can each be turned off in ⚙ Settings.

### 🌍 English & Türkçe
The app follows your system's language, or you can pick one in ⚙ Settings. Every text, date and number is written the way that language writes it.

---

## 🔒 Your data stays yours

Everything lives **in your browser on your own device**. There's no account, no server, no tracking and no ads.
Use **⚙ Settings → Download** now and then to keep a backup file, and **Load** to bring it back (on another computer, for example).
See the [privacy policy](privacy.html).

## 📲 Get it

- **Windows:** install it from the [Microsoft Store](https://apps.microsoft.com/detail/9P0ZF4W3GD9K). It's free, and it updates itself.
- **Any computer or phone:** open [the web app](https://emirduha.github.io/Clementask/). In **Chrome** or **Edge**, choose **Install app** (the icon at the right end of the address bar) to give it its own window and icon.
- **iPhone / iPad:** open it in Safari, then **Share → Add to Home Screen**.

Every way runs the same app and **works without internet**.

---

## ⌨️ Shortcuts

| Key | What it does |
|---|---|
| <kbd>N</kbd> | Write a new task |
| <kbd>/</kbd> | Search |
| <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + click | Select several tasks |
| <kbd>Esc</kbd> | Stop selecting / close a pop-up |
| <kbd>P</kbd> / <kbd>E</kbd> | Scratchpad: pen / eraser |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Y</kbd> | Scratchpad: undo / redo |

---

## 🛠 For developers

Clementask is plain **HTML, CSS and JavaScript**: no framework, no build step, no dependencies.

### Run it locally
Open `index.html` in a browser, and it just works.
For offline support and "Install app", serve the folder over http instead, for example with the VS Code **Live Server** extension or:

```bash
python -m http.server
```

### Tests
Open the app with `?test` at the end of the address (for example `index.html?test`).
Around 650 checks run right in the page and a report appears in the corner. Your real data is never touched while they run.

### Project layout

```
index.html              the page
privacy.html            privacy policy
manifest.webmanifest    app name, colors and icons (for installing)
sw.js                   offline support (keeps a copy of every file)
css/                    styles, one file per part of the app (mobile.css loads last)
img/                    logo, icons, store screenshots
js/
  core/                 state & saving, languages, effects, pop-ups, sounds, backup, settings, start-up
  tasks/                the task list, cards, select mode, archive, categories, attachments
  routines/             daily routines
  progress/             XP, levels, medals, the orange tree, stats
  tools/                calendar, scratchpad, stopwatch & timer
  test/                 the in-browser tests
```

Texts are written in English in the code as `T('Add')`; the Turkish versions live in `js/core/lang-tr.js`.
The tests check that every text the app shows has a Turkish version.

The scripts are classic `<script>` tags (no modules), so the app also runs when opened straight from disk.
Their order in `index.html` matters a little: a file may use what the ones above it define.

---

<p align="center">Made with 🧡 and lots of oranges.</p>
