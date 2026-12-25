{
const D = window.DATA, $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const clone = o => JSON.parse(JSON.stringify(o ?? {}));
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const merge = (a, b) => { for (const k in b) a[k] = isObj(b[k]) ? merge(isObj(a[k]) ? a[k] : {}, b[k]) : b[k]; return a; };
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const die = n => 1 + Math.floor(Math.random() * n);

/* ---------- what is saved ----------
   Five small documents. A change is written as a patch, so two devices don't overwrite each other.
   Without the page's database (opened from the repo) it all stays in this browser. */
const KEYS = ["session", "party", "fight", "checks", "notes"], LS = "night-train-s1";
let S = Object.fromEntries(KEYS.map(k => [k, {}])), db = null, saveState = "local";
try { merge(S, JSON.parse(localStorage.getItem(LS) || "{}")); } catch {}
const waiting = {}, busy = {}, ready = {}, sending = {};
const keep = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch {} };
function save(k, patch) { merge(S[k], clone(patch)); keep(); waiting[k] = merge(waiting[k] || {}, clone(patch)); pump(k); }
async function pump(k) {
  if (!db || busy[k] || !waiting[k]) return;
  busy[k] = true;
  const p = sending[k] = waiting[k]; delete waiting[k];
  try {
    const ref = db.doc("run/" + k);
    if (!ready[k]) ready[k] = (await ref.get()).exists;
    if (ready[k]) await ref.update(p); else { await ref.set(clone(S[k])); ready[k] = true; }
    setSaved("saved");
  } catch (e) {
    waiting[k] = merge(clone(p), waiting[k] || {}); setSaved("failed");
    setTimeout(() => pump(k), 4000);
    busy[k] = false; delete sending[k]; return;
  }
  busy[k] = false; delete sending[k]; pump(k);
}
function setSaved(s) { saveState = s; const e = $("saved"); if (e) e.textContent = savedText(); }
const savedText = () => saveState === "saved" ? "Saved. It follows you to your other devices." : saveState === "failed" ? "Not saved yet. Trying again." : "Saved on this device only.";
async function connect() {
  try { db = await window.claude?.use?.("db"); } catch { db = null; }
  if (!db) return;
  db.collection("run").onSnapshot(q => {
    if (q.metadata.fromCache) return;
    for (const d of q.docs) if (KEYS.includes(d.id)) {
      ready[d.id] = true;
      S[d.id] = merge(merge(clone(d.data()), clone(sending[d.id])), clone(waiting[d.id]));
    }
    if (saveState === "local") setSaved("saved");
    keep(); refresh();
  }, () => { db = null; setSaved("local"); });
  KEYS.forEach(pump);
}

/* ---------- music ---------- */
const A = [new Audio(), new Audio()];
let cur = 0, track = -1, mode = "one", region = null, vol = 0.8, fades = true, raf = 0, dragging = false;
A.forEach(a => { a.preload = "auto"; });
A[0].volume = 0.5; fades = A[0].volume === 0.5; // an iPhone keeps its own volume, so no fade there
try { vol = +(localStorage.getItem(LS + "-vol") ?? 0.8); mode = localStorage.getItem(LS + "-mode") || "one"; } catch {}
const blobs = {};
const el = () => A[cur];
function playTrack(i) {
  if (i === track && !el().paused) return;
  if (i === track) return go(el());
  region = null;
  const old = el(), swap = fades && !old.paused;
  if (swap) cur = 1 - cur;
  const a = el();
  track = i;
  a.src = blobs[i] || D.tracks[i].file;
  a.loop = mode === "one";
  if (fades) a.volume = swap ? 0 : vol;
  go(a);
  if (swap) fade(old, a);
  drawBar(); drawTracks();
}
function go(a) {
  const p = a.play();
  p?.catch(e => { if (e.name !== "AbortError") { $("state").textContent = e.name === "NotAllowedError" ? "Press play once more" : "This track didn't load"; drawBar(true); } });
}
let ft = 0;
function fade(from, to) {
  clearInterval(ft); const v0 = from.volume, t0 = Date.now();
  ft = setInterval(() => {
    const x = Math.min(1, (Date.now() - t0) / 1800);
    from.volume = v0 * (1 - x); to.volume = vol * x;
    if (x === 1) { clearInterval(ft); from.pause(); }
  }, 60);
}
const step = d => playTrack(((track < 0 ? (d > 0 ? -1 : 0) : track) + d + D.tracks.length) % D.tracks.length);
function toggle() { if (track < 0) return playTrack(D.scenes[scene()].tracks[0] ?? 0); el().paused ? go(el()) : A.forEach(a => a.pause()); }
A.forEach(a => {
  for (const ev of ["play", "pause", "loadedmetadata"]) a.addEventListener(ev, () => { drawBar(); drawTracks(); });
  a.addEventListener("ended", () => { if (a === el() && mode === "all") { const i = (track + 1) % D.tracks.length; track = i; a.src = blobs[i] || D.tracks[i].file; a.loop = false; go(a); drawBar(); drawTracks(); } });
  a.addEventListener("error", () => { if (a === el() && a.src && !blobs[track]) fetchTrack(track).then(() => { a.src = blobs[track]; go(a); }).catch(() => { $("state").textContent = "This track didn't load"; }); });
});
async function fetchTrack(i) {
  if (blobs[i]) return;
  const r = await fetch(D.tracks[i].file); if (!r.ok) throw new Error(r.status);
  blobs[i] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: "audio/mpeg" }));
}
async function fetchAll(b) {
  b.disabled = true;
  try { for (let i = 0; i < D.tracks.length; i++) { b.textContent = `Loading ${i + 1} of ${D.tracks.length}`; await fetchTrack(i); } b.textContent = "All nine tracks are ready"; }
  catch { b.disabled = false; b.textContent = "Loading stopped. Try again"; }
}
/* Jumping needs a server that can send part of a file. If it can't, the whole track is loaded first. */
let jumping = false;
function jump(t) {
  const a = el(), i = track, s = a.seekable;
  if (blobs[i] || (s?.length && s.end(s.length - 1) >= t)) { a.currentTime = t; return; }
  if (jumping) return; jumping = true;
  fetchTrack(i).then(() => { if (i !== track) return; const on = !a.paused; a.src = blobs[i]; a.loop = mode === "one"; a.addEventListener("loadedmetadata", () => { a.currentTime = t; }, { once: true }); if (on) go(a); })
    .catch(() => toast("Couldn't jump in this track.")).finally(() => { jumping = false; });
}
setInterval(() => {
  const a = el(); if (track < 0) return;
  if (region?.b && !a.paused && a.currentTime >= region.b) jump(region.a);
  if (!dragging && a.duration) { const v = a.currentTime / a.duration; $("seek").value = v * 1000; $("seek").style.setProperty("--p", v * 100 + "%"); $("t0").textContent = mmss(a.currentTime); $("t1").textContent = mmss(a.duration); }
}, 120);
function drawBar(err) {
  const a = el(), t = D.tracks[track], on = t && !a.paused;
  $("play").innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="${on ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4l13 8-13 8z"}"/></svg>`; $("play").setAttribute("aria-label", on ? "Pause" : "Play");
  $("now").textContent = t ? t.title : "Pick a track";
  $("loop").textContent = mode === "one" ? "Loop track" : "Play in order"; $("loop").className = mode === "one" ? "on" : "";
  $("part").textContent = !region ? "Loop a part" : region.b ? "Stop part loop" : "End the part here"; $("part").className = region ? "on" : "";
  if (!err) $("state").textContent = !t ? "Loops until you stop it" : region?.b ? `Looping ${mmss(region.a)} to ${mmss(region.b)}` : region ? `Part starts at ${mmss(region.a)}` : mode === "one" ? "Looping this track" : "Then the next track";
  $("vol").value = vol * 100; $("vol").style.setProperty("--p", vol * 100 + "%"); $("vol").hidden = !fades;
  if (t && "mediaSession" in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: "Night Train to Sharn" });
}
try { for (const [k, f] of [["play", toggle], ["pause", toggle], ["previoustrack", () => step(-1)], ["nexttrack", () => step(1)]]) navigator.mediaSession.setActionHandler(k, f); } catch {}
$("play").onclick = toggle; $("prev").onclick = () => step(-1); $("next").onclick = () => step(1);
$("loop").onclick = () => { mode = mode === "one" ? "all" : "one"; A.forEach(a => a.loop = mode === "one"); try { localStorage.setItem(LS + "-mode", mode); } catch {} drawBar(); };
$("part").onclick = () => { if (track < 0) return toast("Start a track first."); const t = el().currentTime; if (!region) region = { a: t }; else if (!region.b && t > region.a + 0.5) region.b = t; else region = null; drawBar(); };
$("vol").oninput = e => { vol = e.target.value / 100; clearInterval(ft); A.forEach((a, i) => { if (i === cur) a.volume = vol; else a.pause(); }); try { localStorage.setItem(LS + "-vol", vol); } catch {} e.target.style.setProperty("--p", vol * 100 + "%"); };
$("seek").oninput = e => { dragging = true; $("t0").textContent = mmss(e.target.value / 1000 * (el().duration || 0)); e.target.style.setProperty("--p", e.target.value / 10 + "%"); };
$("seek").onchange = e => { if (el().duration) jump(e.target.value / 1000 * el().duration); dragging = false; };

/* ---------- frame ---------- */
const TABS = [["scene", "Scene"], ["music", "Music"], ["fight", "Fight"], ["party", "Party"], ["people", "People"], ["tables", "Tables and dice"], ["notes", "Notes"], ["find", "Search"]];
let tab = "scene";
const scene = () => Math.min(D.scenes.length - 1, S.session.scene | 0);
const level = () => S.session.level || (scene() === 0 ? "l20" : "l3");
const survivor = () => D.party[S.session.survivor]?.name;
$("tabs").innerHTML = TABS.map(([k, n]) => `<button id="t-${k}" data-tab="${k}">${n}</button>`).join("");
$("train").innerHTML = D.scenes.map((s, i) => `<button class="car" data-scene="${i}"><i aria-hidden="true"><b></b><b></b><b></b></i><span>${i} ${esc(s.car)}</span></button>`).join("") +
  `<svg viewBox="0 0 112 76" aria-hidden="true"><path d="M0 14Q0 6 8 6H52C84 6 106 34 111 66Q112 72 106 72H0Z" fill="#7d3a35"/><path d="M0 14Q0 6 8 6H52C66 6 78 12 88 22H0Z" fill="#9a4b41"/><path d="M58 16Q78 18 91 40H58Z" fill="#ffe9b8"/><rect x="10" y="22" width="16" height="22" rx="4" fill="#200b0e"/><rect x="32" y="22" width="16" height="22" rx="4" fill="#200b0e"/><path d="M0 54H105" stroke="#9bd8ff" stroke-width="3"/><circle cx="101" cy="60" r="5" fill="#fff6dc"/><path d="M0 74H112" stroke="#e2bd78" stroke-width="4"/></svg>`;
function drawTrain() {
  document.querySelectorAll(".car").forEach((c, i) => {
    c.setAttribute("aria-current", i === scene());
    const n = D.scenes[i].beats.length, k = D.scenes[i].beats.filter((_, j) => S.checks["b" + i + "_" + j]).length;
    c.classList.toggle("done", n === k);
  });
}
function show(t, top = true) {
  tab = t; document.body.dataset.tab = t;
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
  VIEW[t]?.(); if (top) $("tabs").parentElement.scrollIntoView({ block: "start" });
}
function setScene(i) {
  save("session", { scene: i, level: i === 0 ? "l20" : "l3" });
  drawTrain(); drawFight(); show("scene");
  document.querySelectorAll(".car")[i].scrollIntoView({ block: "nearest", inline: "center" });
}
let tt = 0;
function toast(m) { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tt); tt = setTimeout(() => $("toast").hidden = true, 4500); }
function open(title, html) { $("dt").textContent = title; $("db").innerHTML = html; label($("db")); dice($("db")); $("dlg").showModal(); }
$("dx").onclick = () => $("dlg").close();
$("dlg").onclick = e => { if (e.target === $("dlg")) $("dlg").close(); };
const label = r => r.querySelectorAll(".stack").forEach(t => { const h = [...t.rows[0].cells].map(c => c.textContent); t.querySelectorAll("tbody td").forEach(c => c.dataset.l = h[c.cellIndex] || ""); });
const dice = r => r.querySelectorAll("code").forEach(c => { if (/\d+d\d+/.test(c.textContent)) { c.className = "die"; c.tabIndex = 0; c.setAttribute("role", "button"); } });

/* ---------- session 1 visuals ---------- */
const sceneArt = [
  ["The Night Sharn Burned", "A many-handed silhouette looms over burning bridges and towers."],
  ["Thronehold Station", "A rain-soaked queue gathers outside the glowing station hall."],
  ["Boarding the Firefly", "The brass lightning rail crosses the new bridge on its maiden voyage."],
  ["Dinner with Secrets", "Guests gather for a toast under warm lamps in the dining car."],
  ["The Heist Begins", "Captain Ash steps through the dining-car door as the lights fail."],
  ["Train Combat", "Raiders and guards clash among the overturned dining tables."],
  ["The Statue Car", "A golden crack glows in a veiled basalt sentinel surrounded by cargo."],
  ["Dawn in Sharn", "The Firefly approaches Sharn's stacked towers in the morning mist."]
];
const battleMaps = {
  sharn: ["The creature over Sharn", "A skybridge links the two tower platforms. Open air separates the other edges; rubble offers cover."],
  train: ["Firefly interior", "Lounge, dining and crew cars joined by narrow couplers, with furniture as cover. Use for either Scene 5 preset."],
  roof: ["Firefly rooftops", "Flat roofs with a dining-car hatch and open sides. The two couplers are below roof level."],
  cargo: ["Cargo car / second wave", "The cold cargo car connects crew quarters and the security car. Crates flank the center aisle; the tarp is by the wall."]
};
const mapsByScene = {0: ["sharn"], 4: ["train"], 5: ["train", "roof"], 6: ["cargo"]};
const mapsByFight = {creature: ["sharn"], raiders: ["train", "roof"], deneith: ["train", "roof"], second: ["cargo"]};
function mapButtons(keys = []) {
  return keys.map(k => `<button data-map="${k}">${esc(battleMaps[k][0])} map</button>`).join("");
}
function showArt(i) {
  const item = sceneArt[i];
  if (!item) return;
  open(item[0], `<figure class="visual"><img src="media/scene-${i}.webp" alt="${esc(item[1])}"><figcaption>${esc(item[1])}</figcaption></figure>`);
}
function showMap(key) {
  const item = battleMaps[key];
  if (!item) return;
  const file = `media/map-${key}`;
  const local = location.protocol === "file:";
  const fileAction = local ? 'target="_blank" rel="noopener"' : 'download';
  const verb = local ? "Open" : "Download";
  open(item[0], `<div class="row visual-tools"><button data-motion aria-pressed="false">Animate map</button>
    <a href="${file}.png" ${fileAction}>${verb} still (PNG)</a><a href="${file}.gif" ${fileAction}>${verb} loop (GIF)</a></div>
    <figure class="visual map-visual"><div class="map-scroll" tabindex="0" aria-label="Battle map; scroll to pan on smaller screens"><img id="map-image" src="${file}.png" data-still="${file}.png" data-loop="${file}.gif" alt="${esc(item[1])}"></div>
    <figcaption>1 square = 5 feet. ${esc(item[1])}</figcaption></figure>`);
}

/* ---------- scenes ---------- */
const sayHTML = b => `<div class="say"><div class="bar">${b.label ? `<span>${esc(b.label)}</span>` : ""}${b.track != null ? `<button data-track="${b.track}">Play ${esc(D.tracks[b.track].title)}</button>` : ""}</div><div lang="en">${b.en}</div>${b.he ? `<div lang="he">${b.he}</div>` : ""}</div>`;
const blockHTML = b => b.t === "say" ? sayHTML(b) : b.t === "he" ? `<div class="he" lang="he">${b.he}</div>` : `<div>${b.html}</div>`;
const VIEW = {
  scene() {
    const i = scene(), s = D.scenes[i], who = survivor();
    const f = D.fights.filter(f => f.scene === i);
    let n = -1;
    $("view").innerHTML = `<div class="head"><h2>${esc(s.title)}</h2><div class="row">${s.tracks.map(t => `<button data-track="${t}">Play ${esc(D.tracks[t].title)}</button>`).join("")}${f.map(f => `<button data-load="${f.id}">Load: ${esc(f.name)}</button>`).join("")}<button data-big>Larger text</button></div></div>
      <p class="small soft">${i <= 1 ? "Draft. You haven't approved this scene yet." : "The read-aloud that goes with the music is a draft."}</p>
      <div class="row visual-tools"><button data-art="${i}">Scene art</button>${mapButtons(mapsByScene[i])}</div>
      <ul class="beats">${s.beats.map((b, j) => `<li><label class="tick"><input type="checkbox" data-check="b${i}_${j}"><span>${esc(b)}</span></label></li>`).join("")}</ul>
      ${s.feel ? `<div class="feel"><b>${who ? "Only for " + esc(who) : "Only for the one who came back"}:</b> ${esc(s.feel)}</div>` : ""}
      <div class="jump">${s.s.map((x, j) => x.h && x.lv < 3 ? `<button data-jump="${j}">${esc(x.h.replace(/^\d+\. /, ""))}</button>` : "").join("")}</div>
      ${s.s.map((x, j) => x.lv === 1 ? `<h2 class="part" id="s${j}">${esc(x.h)}</h2>` : x.h ? `<details class="sec" id="s${j}" open><summary>${esc(x.h)}</summary><div>${x.b.map(blockHTML).join("")}</div></details>` : `<div class="soft">${x.b.map(blockHTML).join("")}</div>`).join("")}
      <div class="row" style="margin-top:20px">${i ? `<button data-scene="${i - 1}">Back: ${esc(D.scenes[i - 1].title)}</button>` : ""}${D.scenes[i + 1] ? `<button class="on" data-scene="${i + 1}">Next: ${esc(D.scenes[i + 1].title)}</button>` : ""}</div>`;
    label($("view")); dice($("view")); ticks();
  },
  music() {
    $("view").innerHTML = `<div class="head"><h2>Music</h2><button id="all">Load all nine now, for weak Wi-Fi</button></div>
      <p class="soft">Tap a track to switch. Keys 1 to 9 do the same, and the space bar pauses. "Loop a part" repeats only the piece you mark.</p><div class="tracks" id="tracks"></div>`;
    $("all").onclick = e => fetchAll(e.target); drawTracks();
  },
  fight() {},
  party() {
    const L = level();
    $("view").innerHTML = `<div class="head"><h2>Party</h2><div class="row"><button data-level="l3" class="${L === "l3" ? "on" : ""}">Level 3</button><button data-level="l20" class="${L === "l20" ? "on" : ""}">Level 20</button></div></div><div class="cards">${Object.entries(D.party).map(([id, p]) => {
      const c = p[L]; return `<div class="card"><div class="row" style="justify-content:space-between"><h3>${p.name} <span lang="he">${p.he}</span></h3><span class="hp">${hpOf(id, L)}<small> / ${c.hp}</small></span></div>
      <div class="soft small">${esc(p.what)}</div>
      <div class="nums"><div><b>${c.ac}</b>AC</div><div><b>+${c.init}</b>Init</div><div><b>${c.pp ?? "–"}</b>Passive</div><div><b>${c.dc ?? "–"}</b>Save DC</div></div>
      <p class="small">${esc(c.note)}</p>${c.left.map((x, j) => { const [n, m] = x.split("|"), used = S.party[`${id}_${L}`]?.["u" + j] | 0; return `<div class="pips"><span class="small">${esc(n)}</span><span>${Array.from({ length: +m }, (_, k) => `<button class="${k < m - used ? "on" : ""}" data-pip="${id}|${j}|${m}|${k}" aria-label="${esc(n)} ${k + 1}"></button>`).join("")}</span></div>`; }).join("")}
      <p class="small"><b>Hook, my suggestion:</b> ${esc(p.hook)}</p>
      <div class="row"><button data-sheet="${id}">Open sheet</button><button data-surv="${id}" class="${S.session.survivor === id ? "on" : ""}">${S.session.survivor === id ? "Came back" : "Came back?"}</button></div></div>`; }).join("")}</div>
      <div class="row" style="margin-top:14px"><button data-rest>Long rest: refill everyone</button></div>`;
  },
  people() {
    $("view").innerHTML = `<div class="head"><h2>People</h2></div><div class="cards">${D.people.map((p, i) => `<div class="card"><h3>${esc(p.name)}</h3>${p.s[0].b.filter(b => b.t === "note").slice(0, 1).map(b => `<div class="small">${b.html}</div>`).join("")}<div class="row"><button data-person="${i}">Open</button>${p.stat ? `<button data-stat="${esc(p.stat)}">Stat block</button>` : ""}</div></div>`).join("")}</div>
      <h2 class="part">More stat blocks</h2><div class="row">${Object.keys(D.stats).filter(n => !D.people.some(p => p.stat === n)).map(n => `<button data-stat="${esc(n)}">${esc(n)}</button>`).join("")}</div>`;
  },
  tables() {
    $("view").innerHTML = `<div class="head"><h2>Tables and dice</h2></div><div class="dice" style="max-width:520px">${[4, 6, 8, 10, 12, 20, 100].map(n => `<button data-die="${n}">d${n}</button>`).join("")}<button data-die="adv">Adv.</button></div><div id="roll">Tap a die, or a table</div>
      <div class="row">${D.tables.map((t, i) => `<button data-table="${i}">${esc(t.name)}</button>`).join("")}</div><div id="tres"></div>
      <details class="sec"><summary>Skill challenges</summary><div>${D.skills}</div></details><details class="sec"><summary>Names on the spot</summary><div>${D.names}</div></details>`;
    label($("view")); dice($("view"));
  },
  notes() {
    const i = scene();
    $("view").innerHTML = `<div class="head"><h2>Notes</h2><button id="copy">Copy all notes</button></div>
      <label for="n_scene">${esc(D.scenes[i].title)}</label><textarea id="n_scene" data-note="s${i}"></textarea>
      <label for="n_all">The whole session</label><textarea id="n_all" data-note="all"></textarea><p class="small soft" id="saved">${savedText()}</p>
      ${Object.entries(D.choices).map(([g, l], a) => `<h2 class="part">${esc(g)}</h2>${l.map((c, b) => `<label class="tick"><input type="checkbox" data-check="c${a}_${b}"><span style="text-decoration:none">${esc(c)}</span></label>`).join("")}`).join("")}`;
    document.querySelectorAll("[data-note]").forEach(t => { t.value = S.notes[t.dataset.note] || ""; });
    $("copy").onclick = () => navigator.clipboard.writeText(notesText()).then(() => toast("Notes copied."), () => open("Your notes", `<textarea style="min-height:300px">${esc(notesText())}</textarea>`));
    ticks();
  },
  find() {
    $("view").innerHTML = `<div class="head"><h2>Search</h2></div><input id="q" type="search" placeholder="A name, a place, a word in either language" style="width:100%" autocomplete="off"><div id="res" class="res"></div>`;
    $("q").oninput = find; $("q").focus();
  },
};
const notesText = () => [...D.scenes.map((s, i) => S.notes["s" + i] ? s.title + "\n" + S.notes["s" + i] : ""), S.notes.all ? "The whole session\n" + S.notes.all : "",
  ...Object.entries(D.choices).map(([g, l], a) => { const y = l.filter((_, b) => S.checks[`c${a}_${b}`]); return y.length ? g + "\n" + y.map(x => "- " + x).join("\n") : ""; })].filter(Boolean).join("\n\n");
const ticks = () => document.querySelectorAll("[data-check]").forEach(c => { c.checked = !!S.checks[c.dataset.check]; });
function drawTracks() { const e = $("tracks"); if (e) e.innerHTML = D.tracks.map((t, i) => `<button data-track="${i}" class="${i === track && !el().paused ? "on" : ""}"><b>${i + 1}. ${esc(t.title)}</b><span class="small">${esc(t.feel)}</span><span class="small soft">${t.len}, ${esc(D.scenes[t.scene].title)}</span></button>`).join(""); }
const plain = h => { const d = document.createElement("div"); d.innerHTML = h; return d.textContent; };
let index = null;
function find() {
  index ||= [
    ...D.scenes.flatMap((s, i) => s.s.map((x, j) => ({ n: s.title + (x.h ? ": " + x.h : ""), t: x.b.map(b => plain((b.en || "") + " " + (b.he || "") + " " + (b.html || ""))).join(" "), a: `data-go="${i}|${j}"` }))),
    ...D.people.map((p, i) => ({ n: p.name, t: p.s.map(s => s.h + " " + s.b.map(b => plain((b.en || "") + (b.he || "") + (b.html || ""))).join(" ")).join(" "), a: `data-person="${i}"` })),
    ...Object.values(D.stats).map(s => ({ n: s.name + ", stat block", t: JSON.stringify(s), a: `data-stat="${esc(s.name)}"` })),
    ...D.tables.flatMap((t, i) => t.rows.map((r, k) => ({ n: `${t.name}, ${k + 1}`, t: plain(r), a: `data-row="${i}|${k}"` })))];
  const q = $("q").value.trim().toLowerCase();
  if (q.length < 2) return $("res").innerHTML = "";
  const hit = index.filter(x => (x.n + " " + x.t).toLowerCase().includes(q)).sort((a, b) => b.n.toLowerCase().includes(q) - a.n.toLowerCase().includes(q));
  $("res").innerHTML = hit.slice(0, 30).map(x => { const k = x.t.toLowerCase().indexOf(q), s = k < 0 ? x.t.slice(0, 90) : x.t.slice(Math.max(0, k - 40), k + 80); return `<button ${x.a}><b>${esc(x.n)}</b><br><span class="small soft">${esc(s)}</span></button>`; }).join("") || "<p>Nothing with that word.</p>";
}

/* ---------- fight ---------- */
const hpOf = (id, L = level()) => S.party[`${id}_${L}`]?.hp ?? D.party[id][L].hp;
let undo = null;
const life = (hp, max) => `<div class="life"><i class="${hp <= max * 0.3 ? "low" : ""}" style="width:${Math.max(0, Math.min(100, hp / max * 100))}%"></i></div>`;
const hitRow = k => `<div class="hit"><input id="amt_${k}" type="number" inputmode="numeric" min="0" placeholder="1" aria-label="Amount"><button data-hurt="${k}">Damage</button><button data-heal="${k}">Heal</button></div>`;
function order() {
  const f = S.fight, foes = Object.entries(f.foes || {}).filter(([, v]) => v).map(([id, v]) => ({ k: "f:" + id, init: v.init, ...v }));
  const pcs = Object.keys(D.party).map((id, i) => ({ k: "p:" + id, pc: id, name: D.party[id].name, init: f.init?.[id], max: D.party[id][level()].hp, hp: hpOf(id), ac: D.party[id][level()].ac, n: i - 10 }));
  return [...pcs, ...foes].sort((a, b) => (b.init ?? -99) - (a.init ?? -99) || (a.n ?? 0) - (b.n ?? 0));
}
function drawFight(force) {
  const box = $("fight"), act = document.activeElement;
  if (!force && box.contains(act) && act.tagName === "INPUT") return;
  const f = S.fight, on = Object.values(f.foes || {}).some(Boolean), pre = D.fights.find(x => x.id === f.preset), list = order(), round = f.round || 1;
  box.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="font-size:28px">${on ? "Round " + round : "Hit points"}</h2>${undo ? `<button data-undo>Undo</button>` : ""}</div>
    ${on ? `<p class="small soft">${esc(pre?.note || "")}</p><div class="row"><button data-next class="on grow">Next turn</button><button data-rollinit>Roll initiative</button></div>
      ${pre?.scene >= 5 ? `<div class="row" style="margin-top:8px"><button data-hazard class="grow">Initiative 20: roll the hazard</button></div>` : ""}` : `<div class="row">${D.fights.map(x => `<button data-load="${x.id}">${esc(x.name)}</button>`).join("")}</div>`}
    ${on && pre ? `<div class="row visual-tools">${mapButtons(mapsByFight[pre.id])}</div>` : ""}
    ${list.map(c => { const later = c.joins > round, st = c.stat && D.stats[c.stat];
      return `<div class="${c.pc ? "pc" : "foe"} ${f.turn === c.k && on ? "turn" : ""} ${c.hp <= 0 || later ? "down" : ""}"><div class="row" style="justify-content:space-between"><button class="nm" ${c.pc ? `data-sheet="${c.pc}"` : st ? `data-stat="${esc(c.stat)}"` : "disabled"}>${esc(c.name)}</button><span class="hp">${c.hp}<small> / ${c.max}</small></span></div>${life(c.hp, c.max)}
      <div class="row meta small soft" style="margin-bottom:6px">${c.ac ? `<span>AC ${c.ac}</span>` : ""}${on ? `<label>Init <input type="number" inputmode="numeric" data-init="${c.k}" value="${c.init ?? ""}"></label>` : ""}${later ? `<span>Joins in round ${c.joins}</span>` : ""}${c.hp <= 0 ? "<span>Down</span>" : ""}${c.pc ? "" : `<button class="nm small" data-drop="${c.k}" style="margin-inline-start:auto;font-weight:400">Remove</button>`}</div>${hitRow(c.k.replace(":", "_"))}</div>`; }).join("")}
    ${on ? `<div class="row"><button data-add>Add someone</button><button data-end>End the fight</button></div>` : ""}`;
}
function setHP(k, d) {
  const [t, id] = k.split("_"), L = level();
  if (t === "p") { const max = D.party[id][L].hp, h = hpOf(id); undo = () => save("party", { [`${id}_${L}`]: { hp: h } }); save("party", { [`${id}_${L}`]: { hp: Math.max(0, Math.min(max, h + d)) } }); }
  else { const c = S.fight.foes[id], h = c.hp; undo = () => save("fight", { foes: { [id]: { hp: h } } }); save("fight", { foes: { [id]: { hp: Math.max(0, Math.min(c.max, h + d)) } } });
    if (S.fight.preset === "creature" && h > 0 && h + d <= 0) toast("Silence. Wait for it. Then every hand opens again."); }
  drawFight(true); if (tab === "party") VIEW.party();
}
function load(id) {
  const p = D.fights.find(x => x.id === id), foes = {};
  for (const k in S.fight.foes || {}) foes[k] = null;
  p.foes.forEach(([name, stat, hp, ac, mod, joins], i) => foes[id + i] = { name, stat, hp, max: hp, ac, mod, joins, init: null, n: i });
  save("session", { level: p.level });
  save("fight", { preset: id, round: 1, turn: null, foes, init: { pik: null, mir: null, darius: null } });
  undo = null; drawFight(true); if (matchMedia("(max-width:1079px)").matches) show("fight"); else toast(p.name + " is in the tracker.");
}
function next() {
  const l = order().filter(c => c.hp > 0 && !(c.joins > (S.fight.round || 1))); if (!l.length) return;
  const i = l.findIndex(c => c.k === S.fight.turn), wrap = i === l.length - 1;
  const patch = { turn: l[(i + 1) % l.length].k };
  if (wrap) { patch.round = (S.fight.round || 1) + 1; const j = order().filter(c => c.joins === patch.round); if (j.length) toast(`Round ${patch.round}: ${j.map(c => c.name).join(", ")} joins.`); }
  save("fight", patch); drawFight(true);
}
function rollInit() {
  const foes = {}, init = {};
  for (const [k, c] of Object.entries(S.fight.foes || {})) if (c) foes[k] = { init: S.fight.preset === "creature" ? 0 : die(20) + (c.mod || 0) };
  for (const id in D.party) init[id] = S.fight.init?.[id] ?? die(20) + D.party[id][level()].init;
  save("fight", { foes, init, turn: null }); drawFight(true);
}
const mod = n => (n >= 10 ? "+" : "") + Math.floor((n - 10) / 2);
function stat(n) {
  const s = D.stats[n]; if (!s) return;
  const list = (h, a) => a?.length ? `<h3 style="font-size:21px;margin-top:14px;color:var(--brass)">${h}</h3>${a.map(x => `<p><b>${esc(x.name)}.</b> ${esc(x.desc).replace(/\n/g, "<br>").replace(/\d+d\d+(?:[+-]\d+)?/g, "<code>$&</code>")}</p>`).join("")}` : "";
  const kv = o => Object.entries(o || {}).map(([k, v]) => `${esc(k.replace(/_/g, " "))} ${esc(v)}`).join(", ");
  open(s.name, `<p><b>AC</b> ${esc(s.ac)}, <b>HP</b> ${esc(s.hp)}, <b>Speed</b> ${esc(s.speed)}, <b>CR</b> ${esc(s.cr)}</p><div class="nums" style="grid-template-columns:repeat(6,1fr)">${["STR", "DEX", "CON", "INT", "WIS", "CHA"].map((k, i) => `<div><b>${mod(s.stats[i])}</b>${k}</div>`).join("")}</div>
    <p class="small">${s.saves ? "Saves: " + kv(s.saves) + ". " : ""}${s.skillsaves ? "Skills: " + kv(s.skillsaves) + ". " : ""}${esc(s.senses || "")}</p>${/Ash|Serik/.test(n) ? `<p class="small soft">For the level 3 train fight, use the lighter numbers in the tracker.</p>` : ""}${list("Traits", s.traits)}${list("Actions", s.actions)}${list("Bonus actions", s.bonus_actions)}${list("Reactions", s.reactions)}`);
}
function sheet(id) {
  const L = level(), n = L === "l20" ? [`l20-${id}`] : Array.from({ length: { pik: 3, mir: 2, darius: 2 }[id] }, (_, i) => `l3-${id}-${i + 1}`);
  open(D.party[id].name + (L === "l20" ? ", level 20" : ", level 3"), n.map(x => `<img src="sheets/${x}.webp" alt="${esc(D.party[id].name)} sheet">`).join("") + `<p id="nosheet" hidden>This sheet isn't in the folder. It's on your private dashboard page.</p>`);
  $("db").querySelectorAll("img").forEach(i => i.onerror = () => { i.remove(); $("nosheet").hidden = false; });
}
function person(i) {
  const p = D.people[i];
  open(p.name, p.s.map(s => `${s.h ? `<h3 style="font-size:21px;margin-top:14px;color:var(--brass)">${esc(s.h)}</h3>` : ""}${s.b.map(blockHTML).join("")}`).join("") + (p.stat ? `<button data-stat="${esc(p.stat)}">Stat block</button>` : ""));
}
function rollText(t) {
  const m = t.match(/(\d+)\s*d\s*(\d+)\s*([+-]\s*\d+)?/); if (!m) return;
  const r = Array.from({ length: Math.min(60, +m[1]) }, () => die(+m[2])), b = +(m[3] || "0").replace(/\s/g, "");
  toast(`${m[0]}: ${r.reduce((a, x) => a + x, 0) + b}` + (r.length > 1 || b ? `  (${r.join(" + ")}${b ? " " + (b > 0 ? "+ " : "- ") + Math.abs(b) : ""})` : ""));
}
const rowHTML = (t, k) => `<div class="result"><b>${esc(t.name)}, ${k + 1}</b>${t.rows[k]}</div>`;

/* ---------- clicks, keys, saves ---------- */
document.addEventListener("click", e => {
  const c = e.target.closest("button,code.die"); if (!c) return;
  if (c.matches("code.die")) return rollText(c.textContent);
  const d = c.dataset, has = k => k in d;
  if (has("tab")) show(d.tab);
  else if (has("scene")) setScene(+d.scene);
  else if (has("track")) playTrack(+d.track);
  else if (has("jump")) { const x = $("s" + d.jump); if (x.tagName === "DETAILS") x.open = true; x.scrollIntoView({ block: "start" }); }
  else if (has("big")) { document.body.classList.toggle("big"); c.classList.toggle("on"); }
  else if (has("art")) showArt(+d.art);
  else if (has("map")) showMap(d.map);
  else if (has("motion")) {
    const im = $("map-image"), moving = c.getAttribute("aria-pressed") === "true";
    im.src = moving ? im.dataset.still : im.dataset.loop;
    c.setAttribute("aria-pressed", String(!moving));
    c.textContent = moving ? "Animate map" : "Pause animation";
  }
  else if (has("load")) load(d.load);
  else if (has("hurt") || has("heal")) { const k = d.hurt || d.heal, v = Math.abs(parseInt($("amt_" + k).value) || 1); setHP(k, has("hurt") ? -v : v); }
  else if (has("undo")) { undo?.(); undo = null; drawFight(true); if (tab === "party") VIEW.party(); }
  else if (has("next")) next();
  else if (has("rollinit")) rollInit();
  else if (has("hazard")) { const t = D.tables[0], k = die(t.die) - 1; open("Hazard", rowHTML(t, k)); }
  else if (has("drop")) { const id = d.drop.slice(2), was = clone(S.fight.foes[id]); undo = () => save("fight", { foes: { [id]: was } }); save("fight", { foes: { [id]: null } }); drawFight(true); }
  else if (has("end")) { const foes = {}; for (const k in S.fight.foes) foes[k] = null; const was = clone(S.fight); undo = () => save("fight", was); save("fight", { foes, preset: null, round: 1, turn: null }); drawFight(true); }
  else if (has("add")) open("Add someone", `<div class="row"><select id="who" aria-label="Who">${Object.keys(D.stats).map(n => `<option>${esc(n)}</option>`).join("")}</select><button id="addb" class="on">Add</button></div><p class="small soft">They join at the end of the round with an initiative roll.</p>`);
  else if (c.id === "addb") { const s = D.stats[$("who").value], hp = parseInt(s.hp), m = Math.floor((s.stats[1] - 10) / 2); save("fight", { foes: { ["x" + Date.now().toString(36)]: { name: s.name, stat: s.name, hp, max: hp, ac: parseInt(s.ac), mod: m, init: die(20) + m, joins: 1, n: 50 } } }); $("dlg").close(); drawFight(true); }
  else if (has("stat")) stat(d.stat);
  else if (has("sheet")) sheet(d.sheet);
  else if (has("person")) person(+d.person);
  else if (has("level")) { save("session", { level: d.level }); VIEW.party(); drawFight(true); }
  else if (has("surv")) { save("session", { survivor: S.session.survivor === d.surv ? null : d.surv }); VIEW.party(); }
  else if (has("pip")) { const [id, j, m, k] = d.pip.split("|"), L = `${id}_${level()}`, left = m - (S.party[L]?.["u" + j] | 0); save("party", { [L]: { ["u" + j]: +k < left ? m - k : m - k - 1 } }); VIEW.party(); }
  else if (has("rest")) { const L = level(), p = {}; for (const id in D.party) { p[`${id}_${L}`] = { hp: D.party[id][L].hp }; D.party[id][L].left.forEach((_, j) => p[`${id}_${L}`]["u" + j] = 0); } const was = clone(S.party); undo = () => save("party", was); save("party", p); VIEW.party(); drawFight(true); toast("Everyone is back to full."); }
  else if (has("die")) { if (d.die === "adv") { const a = die(20), b = die(20); $("roll").textContent = `${Math.max(a, b)} with advantage, ${Math.min(a, b)} without`; } else $("roll").textContent = `d${d.die}: ${die(+d.die)}`; }
  else if (has("table")) { const t = D.tables[d.table], k = die(t.die) - 1; $("tres").innerHTML = rowHTML(t, k); dice($("tres")); $("roll").textContent = `d${t.die}: ${k + 1}`; }
  else if (has("row")) { const [i, k] = d.row.split("|"); open(D.tables[i].name, rowHTML(D.tables[i], +k)); }
  else if (has("go")) { const [i, j] = d.go.split("|"); setScene(+i); $("s" + j)?.scrollIntoView({ block: "start" }); }
});
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if (d.check) { save("checks", { [d.check]: t.checked }); drawTrain(); }
  else if (d.init) { const v = t.value === "" ? null : +t.value, [k, id] = d.init.split(":"); save("fight", k === "p" ? { init: { [id]: v } } : { foes: { [id]: { init: v } } }); t.blur(); drawFight(true); }
  else if (t.id === "lang") { document.body.dataset.lang = t.value; save("session", { lang: t.value }); }
});
let nt = {};
document.addEventListener("input", e => { const k = e.target.dataset.note; if (k) { clearTimeout(nt[k]); const v = e.target.value; S.notes[k] = v; keep(); nt[k] = setTimeout(() => save("notes", { [k]: v }), 700); } });
document.addEventListener("focusout", e => { if ($("fight").contains(e.target)) setTimeout(() => drawFight(), 200); });
document.addEventListener("keydown", e => {
  if (e.target.matches("code.die") && e.key === "Enter") return rollText(e.target.textContent);
  if (e.target.matches("input,textarea,select") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[1-9]$/.test(e.key)) playTrack(e.key - 1);
  else if (e.key === " " && !e.target.matches("button,summary")) { e.preventDefault(); toggle(); }
});
$("clockb").onclick = () => { const s = S.session; save("session", s.since ? { since: null, spent: (s.spent || 0) + Date.now() - s.since } : { since: Date.now() }); tick(); };
function tick() { const s = S.session, t = (s.spent || 0) + (s.since ? Date.now() - s.since : 0); $("clock").textContent = !t ? "Start clock" : `${Math.floor(t / 36e5)}:${String(Math.floor(t / 6e4) % 60).padStart(2, "0")} ${s.since ? "playing" : "paused"}`; }
setInterval(tick, 5000);

/* a change from another device: redraw what isn't being typed in */
let seen = "";
function refresh() {
  drawTrain(); drawFight(); tick();
  $("lang").value = document.body.dataset.lang = S.session.lang || "both";
  ticks();
  document.querySelectorAll("[data-note]").forEach(t => { if (t !== document.activeElement && !waiting.notes) t.value = S.notes[t.dataset.note] || ""; });
  const now = [scene(), S.session.survivor, tab === "party" ? JSON.stringify(S.party) + level() : ""].join();
  if (now !== seen) { if (seen && (tab === "scene" || tab === "party")) VIEW[tab](); seen = now; }
}
refresh(); drawBar(); show("scene", false); connect();
}
