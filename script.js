/* =====================================================================
   TWO ZONES – script.js
   Same behavior as before, just organized and explained.

   MAP OF THIS FILE (search for the number to jump to a section):
   1. Settings & content   (questions, poses, emojis, frame colors)
   2. State                (variables the app remembers)
   3. Small helpers        (shortcuts used everywhere)
   4. Page look            (theme, fade-in, scroll effects, tabs)
   5. Clocks & status      (the two time zones)
   6. Logging in           (join a room, "keep me logged in")
   7. Listening to partner (everything that arrives from the other person)
   8. Tic-tac-toe
   9. Question cards
  10. Watch together
  11. Chat (emoji, stickers, pictures)
  12. Photo booth
  13. Memories             (saved moments)
  14. Auto login           (runs last)
   ===================================================================== */


/* ---------- 1. SETTINGS & CONTENT ---------- */

const QUESTIONS = [
  "What’s a tiny thing I do that you love?",
  "Describe our perfect first day together in the same city.",
  "What song reminds you of us?",
  "What’s the first thing we’ll do when we meet?",
  "Which trip should we take first?",
  "What did you notice about me first?",
  "What’s something you’re proud of this week?",
  "Which of my habits do you secretly miss?",
  "Where do you want us to live someday?",
  "What’s a meal we should cook together?",
  "What’s one thing that made you smile today?",
  "What would you put on our dream movie night list?"
];

const POSES = [
  "Both make a heart with your hands",
  "Silly faces, as silly as possible",
  "Pretend you’re sharing a couch",
  "Blow a kiss to the camera",
  "Both show three fingers: ‘3 months to go’",
  "Your best serious model pose"
];

const EMOJIS = "😀 😂 🥰 😍 😘 😭 😅 😴 🤗 😎 🥺 😡 🙄 😉 🤔 🥳 ❤️ 💕 💖 💋 💌 🌹 ✨ 🔥 👍 🙏 👏 🤝 🍿 🎬 🎮 📸 🌙 ☀️ 🍕 ☕ 🎂 🎁 🏠 ✈️".split(' ');
const STICKERS = ['🥰', '😘', '🤗', '😂', '😭', '💃', '🎉', '💞'];
const REACTIONS = ['❤️', '😂', '😭', '😮', '🍿', '⏸ Pause?'];

// Icon shown in front of each kind of saved memory
const MEMORY_ICONS = { game: '🎮', q: '💬', movie: '🍿', photo: '📸', pic: '🖼️', strip: '🎞️' };

// Photo strip themes (bg = background gradient, win = photo window color, fg = text color)
const FRAMES = [
  { name: 'Cloud',  theme: 'cloud',  bg: ['#b9dcff', '#eef7ff'], win: '#ffffff', fg: '#3d5f8f', swatch: 'linear-gradient(135deg,#b9dcff,#ffffff)' },
  { name: 'Ribbon', theme: 'ribbon', bg: ['#ffbcd3', '#ffe6ee'], win: '#fff8fb', fg: '#a23a62', swatch: 'linear-gradient(135deg,#ffbcd3,#fff0f5)' },
  { name: 'Film',   theme: 'film',   bg: ['#120e0b', '#2d2219'], win: '#d9b36a', fg: '#ecd29a', swatch: 'linear-gradient(135deg,#120e0b,#6b4e2b)' },
  { name: 'Cream',  theme: 'plain',  bg: ['#f6efe0', '#f6efe0'], win: '#ffffff', fg: '#222222', swatch: '#f6efe0' }
];

const PHOTO_MODE_TEXT = {
  duo:  'Take 4 photos at the same time as your partner. You’re on the left, they’re on the right.',
  solo: 'Take 4 photos just for yourself.',
  sur:  'Like Duo, but every round has a surprise pose to do together.',
  gal:  ''
};

const ALLOWED_VIDEO_SITES = ['youtube.com', 'youtu.be', 'netflix.com'];


/* ---------- 2. STATE (things the app remembers while it runs) ---------- */

// You
const me = {
  name: '',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
};

let partner = null;        // { name, timeZone } – filled in when your person says "hi"
let room = null;           // the live connection to your room (null = offline)
let db = null;             // the database for saved memories (null = saving off)
let roomKey = '';          // cleaned room id used to store memories

// Tic-tac-toe
let board = Array(9).fill('');   // 9 squares: '' or 'X' or 'O'
let lastMover = '';              // who played last: 'me', 'them' or ''

// Watch together
let countdownTimer = null;

// Photo booth
let cameraStream = null;
let photoMode = 'duo';     // 'duo' | 'solo' | 'sur' | 'gal'
let photoBusy = false;     // true while a photo round is running
let isHost = false;        // true if YOU pressed "Take 4 photos"
let stripSaved = false;
let frameIndex = 0;        // which FRAMES color is picked
let filterIndex = 0;       // 0 = color, 1 = black & white, 2 = warm
let myShots = [];          // my 4 photos (canvases)
let partnerShots = [];     // partner's 4 photos (images)


/* ---------- 3. SMALL HELPERS ---------- */

// $('#id') is a shortcut for "find this element on the page"
const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);

// Make any value into text and cut it to a max length (keeps incoming data safe)
function trim(value, maxLength) {
  return String(value == null ? '' : value).slice(0, maxLength);
}

// Send a message to your partner (does nothing if offline)
function send(type, data) {
  try { room && room.emit(type, data).catch(() => {}); } catch (e) {}
}

// Run a function when your partner sends a message of this type
function listen(type, handler) {
  try {
    room && room.on(type, message => {
      if (!message.isMe) handler(message.data || {});
    });
  } catch (e) {}
}

// Add one line "Name text" to a log box. top=true puts it at the top.
function addLogLine(box, who, text, top) {
  const line = document.createElement('p');
  const name = document.createElement('b');
  name.textContent = who + ' ';
  line.append(name, document.createTextNode(text));
  if (top) {
    box.prepend(line);
  } else {
    box.append(line);
    box.scrollTop = box.scrollHeight;
  }
}

// The name to show for your partner
const partnerName = () => (partner ? partner.name : 'Them');

// Time of day in a time zone, like "9:42 PM"
function formatTime(timeZone) {
  try {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: timeZone || undefined });
  } catch (e) { return '--:--'; }
}

// How many hours a time zone is ahead/behind this computer's clock
function hoursOffset(timeZone) {
  try {
    const there = new Date(new Date().toLocaleString('en-US', { timeZone }));
    return (there - new Date()) / 36e5;
  } catch (e) { return 0; }
}

// Only allow https links to YouTube or Netflix. Anything else becomes ''.
function safeUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.replace(/^(www|m)\./, '');
    return ALLOWED_VIDEO_SITES.includes(host) ? parsed.href : '';
  } catch (e) { return ''; }
}

const platformName = url => (/netflix/.test(url) ? 'Netflix' : 'YouTube');

// Turn "room code + passcode" into a private room id (a SHA-256 fingerprint)
async function hashKey(text) {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
  } catch (e) {
    // Fallback for browsers without crypto: a simple hash
    let h = 5381;
    for (const char of text) h = (h * 33 ^ char.charCodeAt(0)) >>> 0;
    return 'k' + h.toString(16);
  }
}

// Make a row of small buttons. Used for emoji, stickers, reactions, etc.
function addButtons(container, labels, makeButtonSetup) {
  labels.forEach(label => {
    const button = document.createElement('button');
    button.className = 'alt';
    button.textContent = label;
    makeButtonSetup(button, label);
    container.append(button);
  });
}

// Big images are cut into small pieces so they can be sent, then rebuilt.
function sendInPieces(type, dataUrl, extra) {
  const base64 = dataUrl.split(',')[1];
  const id = Math.random().toString(36).slice(2, 8);
  const total = Math.ceil(base64.length / 3000);
  for (let k = 0; k < total; k++) {
    send(type, Object.assign({ id, n: total, k, s: base64.slice(k * 3000, k * 3000 + 3000) }, extra || {}));
  }
}

// Collect the pieces of an image. When all arrived, call onDone(imageDataUrl).
function receivePiece(buffers, data, maxPieces, onDone) {
  const id = trim(data.id, 12);
  const item = buffers[id] || (buffers[id] = { total: +data.n || 0, pieces: [] });
  item.pieces[+data.k] = trim(data.s, 3100).replace(/[^A-Za-z0-9+\/=]/g, '');
  const allArrived = item.total > 0 && item.total <= maxPieces &&
                     item.pieces.filter(Boolean).length === item.total;
  if (allArrived) {
    delete buffers[id];
    onDone('data:image/jpeg;base64,' + item.pieces.join(''));
  }
}


/* ---------- 3B. ONLINE SYNC (connects the two of you over the internet) ---------- */
/* Uses PeerJS (free, no account). Your room code + passcode become a secret id,
   so the two devices that type the SAME code + passcode find each other. */

function createRoom(key) {
  const handlers = {};         // message type -> functions waiting for it
  const peerListeners = [];    // called when your partner joins or leaves
  const connectListeners = []; // called each time the connection opens
  const baseId = 'twozones-' + key;
  let peer = null, conn = null, mySlot = 0, status = 'connecting';
  const outCalls = {}, inCalls = {};          // live video calls I make / receive, by kind ('watch' or 'cam')
  const streamListeners = { watch: [], cam: [] }, streamEndListeners = { watch: [], cam: [] };

  function setStatus(next) {
    status = next;
    peerListeners.forEach(f => { try { f(); } catch (e) {} });
  }

  function dispatch(type, data) {
    (handlers[type] || []).forEach(f => { try { f({ isMe: false, data }); } catch (e) {} });
  }

  // Start using a connection to your partner
  function attach(connection) {
    if (conn && conn.open && conn !== connection) { try { connection.close(); } catch (e) {} return; }
    conn = connection;
    const opened = () => { setStatus('together'); connectListeners.forEach(f => { try { f(); } catch (e) {} }); };
    connection.on('open', opened);
    if (connection.open) opened();
    connection.on('data', msg => { if (msg && typeof msg.t === 'string') dispatch(msg.t, msg.d || {}); });
    connection.on('close', () => { if (conn === connection) { conn = null; setStatus('waiting'); } });
    connection.on('error', () => {});
  }

  // Person in slot 2 calls slot 1 (slot 1 just waits for the call)
  function dial() {
    if (mySlot !== 2 || !peer || peer.destroyed || !peer.open || (conn && conn.open)) return;
    try { if (conn) conn.close(); } catch (e) {}
    conn = null;
    attach(peer.connect(baseId + '-1', { reliable: true }));
  }

  // Take slot 1 if free, otherwise slot 2
  function start(slot) {
    if (typeof Peer === 'undefined') { setStatus('error'); return; }   // library did not load
    mySlot = slot;
    peer = new Peer(baseId + '-' + slot);
    const me = peer;
    me.on('open', () => { setStatus('waiting'); dial(); });
    me.on('connection', attach);
    me.on('call', call => {                       // partner is sharing video with me
      const kind = call.metadata && call.metadata.k === 'cam' ? 'cam' : 'watch';
      try { call.answer(); } catch (e) { return; }
      inCalls[kind] = call;
      call.on('stream', stream => streamListeners[kind].forEach(f => { try { f(stream); } catch (e) {} }));
      call.on('close', () => { if (inCalls[kind] === call) { inCalls[kind] = null; streamEndListeners[kind].forEach(f => { try { f(); } catch (e) {} }); } });
      call.on('error', () => {});
    });
    me.on('disconnected', () => { try { me.reconnect(); } catch (e) {} });
    me.on('error', err => {
      if (err.type === 'unavailable-id') {          // that slot is taken: try the other one
        try { me.destroy(); } catch (e) {}
        if (slot === 1) start(2); else setTimeout(() => start(1), 3000);
      } else if (err.type === 'peer-unavailable') { // partner not online yet (dial retries)
        conn = null;
      } else {                                       // network problem: try again soon
        setStatus('error');
        try { me.destroy(); } catch (e) {}
        setTimeout(() => start(1), 5000);
      }
    });
  }

  setInterval(dial, 4000);   // keep calling until your partner picks up
  start(1);

  return {
    emit(type, data) {
      try { if (conn && conn.open) conn.send({ t: type, d: data }); } catch (e) {}
      return Promise.resolve();
    },
    on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    peers() { return conn && conn.open ? ['me', 'partner'] : ['me']; },
    onPeers(fn) { peerListeners.push(fn); },
    onConnect(fn) { connectListeners.push(fn); },
    // Live video to the partner (kind: 'watch' = movie, 'cam' = photo booth camera)
    callPartner(stream, kind) {
      kind = kind || 'watch';
      try {
        if (!peer || peer.destroyed || !peer.open || !(conn && conn.open)) return false;
        if (outCalls[kind]) { const old = outCalls[kind]; outCalls[kind] = null; old.close(); }
        outCalls[kind] = peer.call(baseId + '-' + (mySlot === 1 ? 2 : 1), stream, { metadata: { k: kind } });
        return !!outCalls[kind];
      } catch (e) { return false; }
    },
    stopCall(kind) {
      kind = kind || 'watch';
      try { const c = outCalls[kind]; outCalls[kind] = null; c && c.close(); } catch (e) {}
    },
    onStream(fn, kind) { streamListeners[kind || 'watch'].push(fn); },
    onStreamEnd(fn, kind) { streamEndListeners[kind || 'watch'].push(fn); },
    get status() { return status; }
  };
}

/* Saved moments live on each device (localStorage) and are shared with your
   partner whenever you are both online. */
function createMemoryStore(roomKey, room) {
  const storageKey = 'zz-mem-' + roomKey;
  const watchers = [];
  let items = [];
  try { items = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch (e) {}
  if (!Array.isArray(items)) items = [];

  function persist() {
    items.sort((a, b) => b.t - a.t);
    items = items.slice(0, 150);
    for (;;) {   // if the phone storage is full, drop the oldest memory and retry
      try { localStorage.setItem(storageKey, JSON.stringify(items)); return; }
      catch (e) { if (!items.length) return; items.pop(); }
    }
  }

  // Clean a memory that came from your partner (never trust incoming data)
  function cleanRecord(r) {
    if (!r || typeof r !== 'object') return null;
    const record = { id: trim(r.id, 30), k: trim(r.k, 12), t: +r.t || Date.now(), by: trim(r.by, 24), text: trim(r.text, 300) };
    if (r.u) record.u = trim(r.u, 300);
    if (typeof r.img === 'string' && r.img.length < 400000 && isJpegDataUrl(r.img)) record.img = r.img;
    return record.id ? record : null;
  }

  function put(record) {
    if (!record || items.some(x => x.id === record.id)) return false;
    items.push(record);
    persist();
    watchers.forEach(f => f(items.slice()));
    return true;
  }

  // Sync with partner: swap lists of ids, then request the ones we are missing
  room.onConnect(() => room.emit('memids', { ids: items.map(x => x.id) }));
  room.on('memids', m => {
    const theirs = Array.isArray(m.data.ids) ? m.data.ids.map(String) : [];
    const have = items.map(x => x.id);
    const need = theirs.filter(id => !have.includes(id)).slice(0, 150);
    if (need.length) room.emit('memreq', { ids: need });
  });
  room.on('memreq', m => {
    (Array.isArray(m.data.ids) ? m.data.ids : []).forEach(id => {
      const record = items.find(x => x.id === id);
      if (record) room.emit('memrec', record);
    });
  });
  room.on('memrec', m => put(cleanRecord(m.data)));

  return {
    add(record) {
      const full = Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }, record);
      if (put(full)) room.emit('memrec', full);
    },
    watch(callback) { watchers.push(callback); callback(items.slice()); }
  };
}


/* ---------- 4. PAGE LOOK (theme, animations, tabs) ---------- */

const prefersReducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Dark / light theme (remembered on this device)
function setupTheme() {
  const html = document.documentElement;
  html.classList.add('js');
  let saved;
  try { saved = localStorage.getItem('zz-th'); } catch (e) {}
  html.dataset.theme = saved || 'dark';

  $('#th').onclick = () => {
    const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
    html.dataset.theme = next;
    try { localStorage.setItem('zz-th', next); } catch (e) {}
  };
}

// Fade in sections as you scroll, and highlight the "how it works" step in view
function setupRevealAnimations() {
  const reveal = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in'); });
  }, { threshold: 0.12 });
  $$('.rv').forEach((element, i) => {
    element.style.transitionDelay = (i % 4) * 70 + 'ms';
    reveal.observe(element);
  });

  const highlight = new IntersectionObserver(entries => {
    entries.forEach(e => e.target.classList.toggle('on', e.isIntersecting));
  }, { rootMargin: '-40% 0px -40% 0px' });
  $$('.step').forEach(step => highlight.observe(step));
}

// Scroll effects: tilting hero window + highlighting the current menu link
function setupScrollEffects() {
  const heroWindow = $('.win');
  const hero = $('.hero');

  function onScroll() {
    const y = scrollY;
    const progress = Math.min(1, Math.max(0, y / (innerHeight * 0.5)));

    if (!prefersReducedMotion) {
      heroWindow.style.setProperty('--tilt', 22 * (1 - progress) + 'deg');
      heroWindow.style.setProperty('--sc', 0.94 + 0.06 * progress);
      hero.style.setProperty('--sy', y * 0.25 + 'px');
    }

    let current = 'home';
    ['home', 'how', 'acts', 'app'].forEach(id => {
      if (document.getElementById(id).getBoundingClientRect().top < innerHeight * 0.4) current = id;
    });
    $$('.links a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + current));
  }

  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// Play / Watch / Photos / Talk / Memories tabs
function setupTabs() {
  $$('.tabs button').forEach(tab => {
    tab.onclick = () => {
      $$('.tabs button').forEach(other => {
        const isThis = other === tab;
        other.setAttribute('aria-selected', isThis);
        $('#s-' + other.dataset.t).hidden = !isThis;
      });
    };
  });
}

setupTheme();
setupRevealAnimations();
setupScrollEffects();
setupTabs();


/* ---------- 5. CLOCKS & STATUS ---------- */

function updateClocks() {
  $('#yt').textContent = formatTime(me.timeZone);
  $('#yz').textContent = me.timeZone.replace('_', ' ');

  if (partner && partner.timeZone) {
    $('#tn').textContent = partner.name;
    $('#tt').textContent = formatTime(partner.timeZone);
    $('#tz').textContent = partner.timeZone.replace('_', ' ');
    $('#pn').textContent = partner.name;

    // Difference in hours, rounded to the nearest half hour
    const gap = Math.round((hoursOffset(partner.timeZone) - hoursOffset(me.timeZone)) * 2) / 2;
    const hours = Math.abs(gap);
    $('#gap').textContent = gap === 0
      ? 'You’re in the same time zone.'
      : `${partner.name} is ${hours} hour${hours === 1 ? '' : 's'} ${gap > 0 ? 'ahead of' : 'behind'} you.`;
  }
}

function updateStatus() {
  $('#stat').textContent =
    !room                      ? 'Offline'
    : room.status === 'error'    ? 'Can’t reach the sync server. Retrying…'
    : room.status === 'together' ? 'Together now'
    : room.status === 'waiting'  ? 'Waiting for your partner to join'
    : 'Connecting…';
}

// Tell your partner who you are
const sayHi = () => send('hi', { name: me.name, tz: me.timeZone });

// Keep the clocks ticking while you are inside a room
setInterval(() => { if (!$('#room').hidden) updateClocks(); }, 1000);


/* ---------- 6. LOGGING IN ---------- */

// savedLogin is optional: { c: code, k: key } from "Keep me logged in"
async function enterRoom(savedLogin) {
  me.name = trim($('#nm').value.trim() || 'Me', 24);

  // Clean the room code: lowercase letters, numbers, _ . -
  const code = $('#rc').value.toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 40) || 'our-room';

  // The secret key comes from the saved login, or from code + passcode
  const passcode = $('#pw').value;
  let key = savedLogin && savedLogin.c && savedLogin.k;
  if (!key) {
    if (passcode.length < 4) {
      $('#jerr').textContent = 'Enter your room passcode (at least 4 characters).';
      return;
    }
    key = await hashKey(code + ':' + passcode);
  }
  $('#jerr').textContent = '';
  $('#pw').value = '';

  // "Keep me logged in on this device"
  if ($('#rm').checked) {
    try { localStorage.setItem('zz-room', JSON.stringify({ n: me.name, c: code, k: key })); } catch (e) {}
  }

  // Switch screens: login form -> room
  $('#join').hidden = true;
  $('#room').hidden = false;
  $('#rname').textContent = 'Room: ' + code;
  $('#yn').textContent = me.name;
  $('#who').textContent = 'Logged in as ' + me.name;

  // Connect online. Same code + passcode on both devices = same room.
  room = createRoom(key);

  listenToPartner();
  drawBoard();
  updateClocks();
  updateStatus();
  sayHi();
  send('hello');
  loadMemories(key);
}

$('#go').onclick = () => enterRoom();
$('#rc').addEventListener('keydown', e => { if (e.key === 'Enter') enterRoom(); });

$('#cp').onclick = () => {   // Copy code
  try {
    navigator.clipboard.writeText($('#rname').textContent.slice(6));
    $('#cp').textContent = 'Copied';
  } catch (e) {}
};

$('#lv').onclick = () => {   // Log out
  try { localStorage.removeItem('zz-room'); } catch (e) {}
  location.reload();
};

// Clicking "Log in" also scrolls down to the login area
$('#go').addEventListener('click', () => {
  setTimeout(() => $('#app').scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' }), 60);
});


/* ---------- 7. LISTENING TO YOUR PARTNER ---------- */
/* Each listen('name', ...) below handles one kind of message. */

function listenToPartner() {
  try { room && room.onPeers(updateStatus); } catch (e) {}
  room.onConnect(() => { sayHi(); send('hello'); });   // runs every time your partner connects

  // Partner just arrived: introduce ourselves and share the game board
  listen('hello', () => { sayHi(); sendBoard(); });

  // Partner told us their name and time zone
  listen('hi', data => {
    partner = { name: trim(data.name, 24) || 'Your person', timeZone: trim(data.tz, 60) };
    updateClocks();
    updateStatus();
  });

  // Tic-tac-toe board update
  listen('ttt', data => {
    if (Array.isArray(data.b) && data.b.length === 9) {
      board = data.b.map(x => (x === 'X' || x === 'O' ? x : ''));
      lastMover = data.last === 'me' ? 'me'
                : data.last === 'them' ? 'them'
                : (board.some(x => x) ? 'them' : '');
      drawBoard();
    }
  });

  // Question card
  listen('q', data => { $('#qq').textContent = QUESTIONS[+data.i] || ''; });

  // Watch: countdown started (the video then starts by itself)
  listen('count', data => { $('#mt').value = trim(data.t, 60); startCountdown(); });

  // Watch: partner loaded a video (or picked a file from their device)
  listen('watch', data => {
    const title = trim(data.t, 60);
    const link = trim(data.u, 300);
    $('#mt').value = title;
    $('#mu').value = link;
    const src = parseWatchLink(link);
    if (src) setWatchSource(src);
    showWatchPick(title, link, partnerName(), trim(data.f, 120));
  });

  // Watch: partner pressed play / pause / skipped
  listen('wctl', data => applyRemoteWatch(data));

  // Watch: partner is sharing their screen / a video file (arrives as live video)
  listen('wlive', data => {
    if (data.on) {
      $('#mt').value = trim(data.t, 60);
      watchMsg(partnerName() + ' is sharing ' + (data.k === 'screen' ? 'their screen' : 'a video') + '. It plays right here.');
    } else {
      hideLiveStream();
      watchMsg(partnerName() + ' stopped sharing.');
    }
  });
  try {
    room.onStream(showLiveStream);
    room.onStreamEnd(hideLiveStream);
    room.onStream(stream => { $('#pvid').srcObject = stream; $('#pph').hidden = true; $('#pvid').play().catch(() => {}); }, 'cam');
    room.onStreamEnd(() => { $('#pvid').srcObject = null; $('#pph').hidden = false; }, 'cam');
    room.onConnect(() => {              // partner (re)joined while I am sharing
      sendCam();
      if (liveStream) {
        send('wlive', { on: true, t: $('#mt').value.trim(), k: liveKind });
        room.callPartner(liveStream);
      }
    });
  } catch (e) {}

  // Watch: emoji reaction
  listen('react', data => addLogLine($('#wl'), partnerName(), trim(data.e, 20), true));

  // Chat: text, sticker, picture
  listen('chat', data => addLogLine($('#cl'), partnerName(), trim(data.m, 300)));
  listen('stk', data => { if (STICKERS.includes(data.e)) showSticker(partnerName(), data.e); });

  const chatPictureBuffers = {};
  listen('cimg', data => {
    receivePiece(chatPictureBuffers, data, 16, url => showChatImage(partnerName(), url));
  });

  // Photo booth: partner pressed "Take 4 photos"
  listen('pose', data => {
    if (!data.go || photoBusy) return;
    $('.tabs button[data-t="photo"]').click();

    if (!cameraStream) {
      $('#cmsg').textContent = partnerName() + ' started a photo round. Start your camera, then ask them to go again.';
      return;
    }
    isHost = false;
    setPhotoMode(data.m === 'sur' ? 'sur' : 'duo');
    const poses = Array.isArray(data.ps) ? data.ps.map(i => (+i || 0) % POSES.length) : null;
    runPhotoRound(photoMode, poses);
  });

  // Photo booth: one of partner's 4 photos arrived
  const photoBuffers = {};
  listen('pic', data => {
    const slot = +data.r;
    receivePiece(photoBuffers, data, 8, url => {
      if (!(slot >= 0 && slot < 4)) return;
      const image = new Image();
      image.onload = () => {
        partnerShots[slot] = image;
        if (!$('#strip').hidden) composeStrip();   // shows up live
      };
      image.src = url;
    });
  });
}


/* ---------- 8. TIC-TAC-TOE ---------- */

const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],   // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8],   // columns
  [0, 4, 8], [2, 4, 6]               // diagonals
];

const marksPlaced = () => board.filter(x => x).length;
const nextMark = () => (marksPlaced() % 2 ? 'O' : 'X');
const waitingForPartner = () => lastMover === 'me' && partner;

// Returns 'X', 'O', 'draw', or '' (game still going)
function getWinner() {
  for (const [a, b, c] of WINNING_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.every(x => x) ? 'draw' : '';
}

function drawBoard() {
  const grid = $('#bd');
  grid.textContent = '';
  board.forEach((mark, i) => {
    const square = document.createElement('button');
    square.textContent = mark;
    square.className = mark;
    square.setAttribute('aria-label', 'Square ' + (i + 1) + (mark ? ', ' + mark : ''));
    square.onclick = () => playSquare(i);
    grid.append(square);
  });

  const winner = getWinner();
  $('#tst').textContent =
    winner === 'draw' ? 'A draw. Rematch?'
    : winner ? `${winner} wins!`
    : waitingForPartner() ? `Waiting for ${partner.name} to play ${nextMark()}.`
    : `Your turn: place ${nextMark()}.`;
}

function playSquare(i) {
  if (board[i] || getWinner() || waitingForPartner()) return;   // not allowed
  board[i] = nextMark();
  lastMover = 'me';
  drawBoard();
  send('ttt', { b: board });

  const winner = getWinner();
  if (winner) saveMemory('game', winner === 'draw' ? 'Tic-tac-toe ended in a draw' : 'Tic-tac-toe: ' + winner + ' won');
}

// Send the board to the partner (their "lastMover" is the opposite of ours)
function sendBoard() {
  send('ttt', { b: board, last: lastMover === 'me' ? 'them' : lastMover === 'them' ? 'me' : '' });
}

$('#rs').onclick = () => {   // New game
  board = Array(9).fill('');
  lastMover = '';
  drawBoard();
  send('ttt', { b: board, last: '' });
};


/* ---------- 9. QUESTION CARDS ---------- */

$('#dq').onclick = () => {
  const i = Math.floor(Math.random() * QUESTIONS.length);
  $('#qq').textContent = QUESTIONS[i];
  send('q', { i });
  saveMemory('q', QUESTIONS[i]);
};


/* ---------- 10. WATCH TOGETHER ---------- */
/* The video plays INSIDE this page (YouTube player, .mp4/.webm link, or a file
   from your device). Countdown ends -> it starts on both screens. */

let watchSrc = null;        // {type:'yt', id} or {type:'vid', u, name?, local?} or {type:'netflix', u}
let ytPlayer = null;
let ytApiPromise = null;
let ytPoll = null;
let ytLastTime = 0;
let remoteUntil = 0;        // while Date.now() < this, changes came from the partner (do not echo)
let watchToken = 0;         // bumps every time a new video is loaded

// Work out what kind of link this is. Returns null if it can't be played here.
function parseWatchLink(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.replace(/^(www|m)\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1, 12);
      return /^[\w-]{11}$/.test(id) ? { type: 'yt', id } : null;
    }
    if (host === 'youtube.com' || host === 'music.youtube.com') {
      let id = u.searchParams.get('v') || '';
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([\w-]{11})/);
      if (m) id = m[2];
      return /^[\w-]{11}$/.test(id) ? { type: 'yt', id } : null;
    }
    if (/(^|\.)netflix\.com$/.test(host)) return { type: 'netflix', u: u.href };
    if (/\.(mp4|webm|ogv|ogg|mov|m4v)$/i.test(u.pathname)) return { type: 'vid', u: u.href };
  } catch (e) {}
  return null;
}

function loadYouTubeApi() {
  if (window.YT && YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise(resolve => {
    window.onYouTubeIframeAPIReady = () => resolve();
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => { ytApiPromise = null; resolve(); };
    document.head.append(tag);
  });
  return ytApiPromise;
}

function watchMsg(text) { $('#wp').textContent = text; }

// Tell the partner what I just did with the player
function sendWatchCtl(action) {
  if (Date.now() < remoteUntil) return;      // that change came from them
  send('wctl', { a: action, t: watchTime() });
}

function watchTime() {
  try { return watchSrc.type === 'yt' ? ytPlayer.getCurrentTime() : $('#wv').currentTime; }
  catch (e) { return 0; }
}

function watchSeek(t) {
  try {
    if (watchSrc.type === 'yt') ytPlayer.seekTo(t, true);
    else $('#wv').currentTime = t;
  } catch (e) {}
}

function watchPause() {
  try { watchSrc.type === 'yt' ? ytPlayer.pauseVideo() : $('#wv').pause(); } catch (e) {}
}

function watchPlay() {
  try {
    if (watchSrc.type === 'yt') {
      ytPlayer.playVideo();
    } else {
      const p = $('#wv').play();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { return; }
  // Some browsers block auto-play. If nothing started, ask for one tap.
  const token = watchToken;
  setTimeout(() => {
    if (token !== watchToken) return;
    let playing = false;
    try {
      playing = watchSrc.type === 'yt' ? ytPlayer.getPlayerState() === 1 : !$('#wv').paused;
    } catch (e) {}
    if (!playing) watchMsg('Your browser needs one tap: press ▶ on the video.');
  }, 1800);
}

// The partner pressed play / pause / skipped
function applyRemoteWatch(data) {
  if (!watchSrc || watchSrc.type === 'netflix') return;
  const t = Number(data.t) || 0;
  remoteUntil = Date.now() + 1500;
  if (Math.abs(watchTime() - t) > 1.5) watchSeek(t);
  if (data.a === 'play') watchPlay();
  else if (data.a === 'pause') watchPause();
}

// Remove the old player
function stopWatch() {
  watchToken++;
  clearInterval(ytPoll);
  try { ytPlayer && ytPlayer.destroy(); } catch (e) {}
  ytPlayer = null;
  $('#ytwrap').textContent = '';
  const vid = $('#wv');
  vid.pause();
  vid.removeAttribute('src');
  vid.load();
}

// Put a video on the stage (the movie plays here, on the website)
async function setWatchSource(src) {
  stopWatch();
  incomingLive = false;
  $('#wlive').srcObject = null;
  $('#wlive').hidden = true;
  watchSrc = src;
  const stage = $('#stage'), vid = $('#wv'), wrap = $('#ytwrap');
  if (!src || src.type === 'netflix') { stage.hidden = true; return; }
  const token = watchToken;
  stage.hidden = false;

  if (src.type === 'vid') {
    wrap.hidden = true;
    vid.hidden = false;
    vid.src = src.u;
    vid.load();
    return;
  }

  // YouTube
  vid.hidden = true;
  wrap.hidden = false;
  await loadYouTubeApi();
  if (token !== watchToken) return;                       // a newer video replaced this one
  if (!(window.YT && YT.Player)) { watchMsg('YouTube could not load. Check your connection.'); return; }

  const holder = document.createElement('div');
  wrap.append(holder);
  ytPlayer = new YT.Player(holder, {
    videoId: src.id,
    width: '100%',
    height: '100%',
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
    events: {
      onStateChange: e => {
        if (e.data === 1) sendWatchCtl('play');
        else if (e.data === 2) sendWatchCtl('pause');
      },
      onError: () => watchMsg('YouTube would not play this video here (the owner may have blocked embedding). Try another link.')
    }
  });

  // YouTube has no "skipped" event, so notice big jumps in the time
  ytLastTime = 0;
  ytPoll = setInterval(() => {
    try {
      const now = ytPlayer.getCurrentTime();
      const playing = ytPlayer.getPlayerState() === 1;
      const expected = ytLastTime + (playing ? 1 : 0);
      if (Math.abs(now - expected) > 2) sendWatchCtl(playing ? 'play' : 'pause');
      ytLastTime = now;
    } catch (e) {}
  }, 1000);
}

// Keep the two <video> players in sync (set up once)
['play', 'pause', 'seeked'].forEach(name => {
  $('#wv').addEventListener(name, () => {
    const v = $('#wv');
    sendWatchCtl(name === 'seeked' ? (v.paused ? 'pause' : 'play') : name);
  });
});

/* ----- LIVE SHARING: screen / video file goes to the partner as live video ----- */
let liveStream = null;      // what I am sending to my partner
let liveKind = '';          // 'screen' or 'file'
let incomingLive = false;   // my partner is sending me live video

function stopLive(notify) {
  if (liveStream) liveStream.getTracks().forEach(t => { t.onended = null; try { t.stop(); } catch (e) {} });
  liveStream = null;
  liveKind = '';
  try { room && room.stopCall(); } catch (e) {}
  if (notify) send('wlive', { on: false });
  $('#stopshare').hidden = true;
}

function beginLive(stream, kind) {
  stopLive(false);
  liveStream = stream;
  liveKind = kind;
  $('#stopshare').hidden = false;
  send('wlive', { on: true, t: $('#mt').value.trim(), k: kind });
  return room && room.callPartner(stream);
}

// My partner's live video arrived: show it on the stage
function showLiveStream(stream) {
  incomingLive = true;
  stopWatch();
  watchSrc = null;
  $('#stage').hidden = false;
  $('#ytwrap').hidden = true;
  $('#wv').hidden = true;
  const live = $('#wlive');
  live.hidden = false;
  live.srcObject = stream;
  const p = live.play();
  if (p && p.catch) p.catch(() => watchMsg('Tap ▶ on the video to start (your browser blocked auto-start).'));
}

function hideLiveStream() {
  incomingLive = false;
  const live = $('#wlive');
  live.srcObject = null;
  live.hidden = true;
  if (!watchSrc) $('#stage').hidden = true;
}

$('#ss').onclick = async () => {   // Share my screen
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    watchMsg('Screen sharing works in Chrome, Edge or Firefox on a laptop or computer (phones can’t share their screen from a web page). Your partner can still watch on a phone.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    setWatchSource(null);                    // I watch in my other tab
    const sent = beginLive(stream, 'screen');
    stream.getVideoTracks()[0].onended = () => { stopLive(true); watchMsg('You stopped sharing.'); };
    let text = sent ? 'Sharing your screen. Go to your movie tab and keep it paused, then start the countdown here.'
                    : 'Sharing is ready. It starts as soon as your partner joins the room.';
    if (!stream.getAudioTracks().length) text += ' No sound is being shared. Share a browser TAB and tick “Share tab audio” so your partner can hear it.';
    watchMsg(text);
  } catch (e) {
    watchMsg('Sharing was cancelled. Press “Share my screen” and pick the tab with your movie.');
  }
};

$('#stopshare').onclick = () => { stopLive(true); setWatchSource(null); watchMsg('Stopped sharing.'); };

function startCountdown() {
  clearInterval(countdownTimer);
  let seconds = 5;
  const tick = () => {
    if (seconds > 0) {
      $('#cd').textContent = seconds;
    } else if (seconds === 0) {
      if (liveKind === 'screen') {
        $('#cd').textContent = 'Press play on your movie ▶';
      } else if (incomingLive) {
        $('#cd').textContent = 'Starting ▶';
      } else if (watchSrc && watchSrc.type !== 'netflix') {
        $('#cd').textContent = 'Playing ▶';
        remoteUntil = Date.now() + 1500;     // both sides start on their own; do not echo
        watchSeek(0);
        watchPlay();
      } else {
        $('#cd').textContent = 'Press play ▶';
      }
    } else {
      $('#cd').textContent = '';
      clearInterval(countdownTimer);
    }
    seconds--;
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

// Show "<who> loaded: <title>" and any extra help
function showWatchPick(title, url, who, fileName) {
  const box = $('#wp');
  box.textContent = '';
  const src = parseWatchLink(url);
  if (fileName && !src) {
    box.append(who + ' picked the file "' + fileName + '". Pick the same file on your device: ');
    const b = document.createElement('button');
    b.className = 'alt';
    b.textContent = 'Pick a video file';
    b.onclick = () => $('#wf').click();
    box.append(b);
    return;
  }
  box.append(who + ' loaded: ' + (title || 'a video') + '. ');
  if (src && src.type === 'netflix') {
    box.append('Netflix links can’t be embedded. Open it in another tab, pause at the start, then press “Share my screen” here and pick that tab. ');
    const a = document.createElement('a');
    a.href = src.u;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'cta sm';
    a.textContent = 'Open on Netflix';
    box.append(a);
  }
}

$('#sw').onclick = () => {   // Load for both of us
  const title = $('#mt').value.trim();
  const typed = $('#mu').value.trim();
  const src = parseWatchLink(typed);
  if (!src) {
    watchMsg('Paste a full https link: a YouTube link or a direct .mp4 / .webm link. Or pick a video file.');
    return;
  }
  stopLive(true);
  setWatchSource(src);
  showWatchPick(title, typed, 'You');
  send('watch', { t: title, u: typed });
};

// Stream a video file from this device: I play it, my partner sees it live
$('#wfb').onclick = () => $('#wf').click();
$('#wf').onchange = () => {
  const file = $('#wf').files[0];
  if (!file) return;
  if (!$('#mt').value.trim()) $('#mt').value = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
  $('#mu').value = '';
  const vid = $('#wv');
  const capture = vid.captureStream || vid.mozCaptureStream;
  stopLive(true);
  setWatchSource({ type: 'vid', u: URL.createObjectURL(file), local: true, name: file.name });
  $('#wf').value = '';
  if (!capture) {
    watchMsg('Loaded "' + file.name + '" for you, but this browser can’t stream a file to your partner. Use Chrome, Edge or Firefox on a computer.');
    return;
  }
  vid.addEventListener('loadedmetadata', () => {
    const sent = beginLive(capture.call(vid), 'file');
    watchMsg(sent ? 'Streaming "' + file.name + '" to your partner. Start the countdown when you are both ready.'
                  : 'Loaded "' + file.name + '". Streaming starts as soon as your partner joins the room.');
  }, { once: true });
};

$('#sc').onclick = () => {   // Start 5-second countdown
  const title = $('#mt').value.trim();
  const url = $('#mu').value.trim();
  if (!watchSrc) watchMsg('Load a video first, so it can start when the countdown ends.');
  send('count', { t: title });
  startCountdown();
  saveMemory('movie', title || 'Movie night', parseWatchLink(url) ? { u: url } : {});
};

addButtons($('#rx'), REACTIONS, (button, emoji) => {
  button.onclick = () => {
    addLogLine($('#wl'), 'You', emoji, true);
    send('react', { e: emoji });
  };
});


/* ---------- 11. CHAT ---------- */

function sendChat() {
  const text = $('#ci').value.trim();
  if (!text) return;
  addLogLine($('#cl'), 'You', text);
  send('chat', { m: text });
  saveMemory('chat', text);
  $('#ci').value = '';
}

$('#cs').onclick = sendChat;
$('#ci').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });

// Start a new empty chat line for "who" and return it (used for stickers/pictures)
function newChatLine(who) {
  const line = document.createElement('p');
  const name = document.createElement('b');
  name.textContent = who + ' ';
  line.append(name);
  $('#cl').append(line);
  return line;
}

function showSticker(who, emoji) {
  const sticker = document.createElement('span');
  sticker.className = 'stk';
  sticker.textContent = emoji;
  newChatLine(who).append(sticker);
  $('#cl').scrollTop = 1e9;
}

function showChatImage(who, source) {
  const image = document.createElement('img');
  image.className = 'cimg';
  image.alt = 'Picture from ' + who;
  image.src = source;
  newChatLine(who).append(image);
  $('#cl').scrollTop = 1e9;
}

// Emoji picker: tapping an emoji adds it to the message box
addButtons($('#ep'), EMOJIS, (button, emoji) => {
  button.setAttribute('aria-label', 'Add ' + emoji);
  button.onclick = () => { $('#ci').value += emoji; $('#ci').focus(); };
});

// Stickers: tapping one shows it on both screens
addButtons($('#st'), STICKERS, (button, emoji) => {
  button.setAttribute('aria-label', 'Send sticker ' + emoji);
  button.onclick = () => { showSticker('You', emoji); send('stk', { e: emoji }); };
});

$('#eb').onclick = () => { $('#ep').hidden = !$('#ep').hidden; };   // show/hide emoji list
$('#pb').onclick = () => $('#fi').click();                          // open file picker

// Picture chosen: shrink it (max 320px), show it, send it, save it
$('#fi').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file || !/^image\//.test(file.type)) return;

  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 320 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      showChatImage('You', dataUrl);
      sendInPieces('cimg', dataUrl);
      saveMemory('pic', 'Picture shared in chat', { img: dataUrl });
    };
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
};


/* ---------- 12. PHOTO BOOTH ---------- */

const haveAllMyShots = () => myShots.filter(Boolean).length === 4;

// Switch between Duo / Solo / Surprise / Gallery
function setPhotoMode(mode) {
  photoMode = mode;
  $$('#pm button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === mode));
  $('#pbooth').hidden = mode === 'gal';
  $('#pgal').hidden = mode !== 'gal';
  $('#pdesc').textContent = PHOTO_MODE_TEXT[mode] || '';
  $('#live2').classList.toggle('solo', mode === 'solo');
  sendCam();
}

// Show my camera live to my partner (not in Solo or Gallery mode)
function sendCam() {
  try {
    if (!room) return;
    if (cameraStream && photoMode !== 'solo' && photoMode !== 'gal') room.callPartner(cameraStream, 'cam');
    else room.stopCall('cam');
  } catch (e) {}
}
$$('#pm button').forEach(b => { b.onclick = () => setPhotoMode(b.dataset.m); });
setPhotoMode('duo');

// Camera
$('#cam').onclick = async () => {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    $('#vid').srcObject = cameraStream;
    sendCam();
    $('#go4').disabled = false;
    $('#cmsg').textContent = '';
    $('#pose').textContent = 'Ready when you are.';
  } catch (e) {
    $('#cmsg').textContent = 'Camera isn’t available here. Allow camera access in your browser and try again.';
  }
};

// "Take 4 photos" button: you become the host and tell your partner to start too
$('#go4').onclick = () => {
  if (photoBusy) return;
  const mode = photoMode === 'gal' ? 'duo' : photoMode;
  const poses = mode === 'sur' ? [0, 1, 2, 3].map(() => Math.floor(Math.random() * POSES.length)) : null;
  isHost = true;
  if (mode !== 'solo') send('pose', { go: 1, m: mode, ps: poses });
  runPhotoRound(mode, poses);
};

// Take ONE photo from the video and store it in slot number "slot" (0-3)
function takeShot(slot) {
  const video = $('#vid');
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');

  // Fill the 240x180 box with the video (cropped), mirrored like a selfie
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  const scale = Math.max(240 / vw, 180 / vh);
  const w = vw * scale, h = vh * scale;
  ctx.translate(240, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (240 - w) / 2, (180 - h) / 2, w, h);

  myShots[slot] = canvas;
  if (photoMode !== 'solo') sendInPieces('pic', canvas.toDataURL('image/jpeg', 0.6), { r: slot });

  // Quick white "flash"
  video.classList.add('fl');
  setTimeout(() => video.classList.remove('fl'), 160);
}

// The 4-photo round: countdown 3-2-1, shoot, repeat
function runPhotoRound(mode, poses) {
  if (!cameraStream || photoBusy) return;
  photoBusy = true;
  stripSaved = false;
  myShots = [];
  partnerShots = [];
  composeStrip();            // empty strip appears right away, photos land in it live

  let round = 0;
  const nextRound = () => {
    if (round > 3) {
      photoBusy = false;
      $('#pose').textContent = 'Nice! Here’s your strip.';
      composeStrip();
      return;
    }
    $('#pose').textContent = (mode === 'sur' && poses ? POSES[poses[round]] : 'Smile!') + ' (' + (round + 1) + ' of 4)';

    let count = 3;
    const tick = () => {
      if (count > 0) { $('#cd2').textContent = count--; return; }
      clearInterval(timer);
      $('#cd2').textContent = '';
      takeShot(round);
      composeStrip();
      round++;
      setTimeout(nextRound, 1200);
    };
    const timer = setInterval(tick, 1000);
    tick();
  };
  nextRound();
}

// Apply the chosen filter to one photo area of the strip
function applyFilter(ctx, x, y, w, h) {
  if (!filterIndex) return;
  const image = ctx.getImageData(x, y, w, h);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    if (filterIndex === 1) {                      // black & white
      const gray = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
      px[i] = px[i + 1] = px[i + 2] = gray;
    } else {                                      // warm
      px[i] = Math.min(255, px[i] * 1.1 + 8);
      px[i + 2] *= 0.88;
    }
  }
  ctx.putImageData(image, x, y);
}

/* ----- strip drawing helpers ----- */
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h) {
  const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
  const k = Math.max(w / sw, h / sh);
  ctx.drawImage(img, x + (w - sw * k) / 2, y + (h - sh * k) / 2, sw * k, sh * k);
}

function drawCloud(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  [[0, 0, .5], [.55, -.28, .65], [1.18, -.06, .55], [1.65, .06, .4], [.75, .16, .5]].forEach(([dx, dy, r]) => {
    ctx.moveTo(x + dx * s + r * s, y + dy * s);
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
  });
  ctx.fill();
}

function drawSparkle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

function drawHeart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * .35);
  ctx.bezierCurveTo(x - s, y - s * .3, x - s * .5, y - s * .95, x, y - s * .4);
  ctx.bezierCurveTo(x + s * .5, y - s * .95, x + s, y - s * .3, x, y + s * .35);
  ctx.fill();
}

function drawMoon(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x + r * .3, y - r * .05, r * .7, 0, Math.PI * 2, true);   // cut-out makes the crescent
  ctx.fill();
}

function drawBow(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ff9ebc';
  ctx.strokeStyle = '#ff6f9d';
  ctx.lineWidth = 3;
  [-1, 1].forEach(side => {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(-.3);
    ctx.beginPath();
    ctx.ellipse(s * .62, 0, s * .6, s * .4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();                               // ribbon tail
    ctx.moveTo(0, s * .1);
    ctx.quadraticCurveTo(side * s * .35, s * .6, side * s * .55, s * .95);
    ctx.lineTo(side * s * .2, s * .8);
    ctx.lineTo(side * s * .08, s * .95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  ctx.fillStyle = '#ff6f9d';
  ctx.beginPath();
  ctx.arc(0, 0, s * .26, 0, Math.PI * 2);
  ctx.fill();
  drawHeart(ctx, 0, 0, s * .2, '#ffffff');
  ctx.restore();
}

function drawCamera(ctx, cx, cy) {
  ctx.fillStyle = '#4a3828';
  ctx.strokeStyle = '#d9b36a';
  ctx.lineWidth = 3;
  rr(ctx, cx - 48, cy - 22, 96, 60, 10); ctx.fill(); ctx.stroke();
  rr(ctx, cx - 36, cy - 32, 28, 12, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#15100b';
  ctx.beginPath(); ctx.arc(cx + 8, cy + 8, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d9b36a';
  ctx.beginPath(); ctx.arc(cx + 8, cy + 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ecd29a';
  rr(ctx, cx - 38, cy - 12, 14, 10, 3); ctx.fill();
}

// The decorations around the photos (top, sides, bottom) for each theme
function drawTheme(ctx, frame, width, height, top) {
  const cx = width / 2;
  if (frame.theme === 'cloud') {
    drawMoon(ctx, 62, 56, 26, '#fff3b0');
    drawSparkle(ctx, 110, 34, 9, '#ffffff');
    drawSparkle(ctx, width - 70, 40, 11, '#ffffff');
    drawSparkle(ctx, width - 118, 76, 7, '#ffffff');
    drawCloud(ctx, cx - 70, 74, 52, '#ffffff');
    drawCloud(ctx, width - 150, 26, 36, 'rgba(255,255,255,.9)');
    for (let y = top + 40; y < height - 140; y += 190) {          // clouds peeking from the sides
      drawCloud(ctx, -22, y, 30, 'rgba(255,255,255,.95)');
      drawCloud(ctx, width - 40, y + 70, 30, 'rgba(255,255,255,.95)');
    }
    for (let x = -20; x < width; x += 74) drawCloud(ctx, x, height - 8, 46, '#ffffff');   // cloud floor
    drawSparkle(ctx, 30, height - 150, 8, '#ffffff');
  } else if (frame.theme === 'ribbon') {
    drawBow(ctx, cx, 40, 44);
    [[48, 40, 14], [width - 52, 34, 12], [92, 92, 9], [width - 96, 90, 10]].forEach(([x, y, r]) => drawHeart(ctx, x, y, r, '#ff9ebc'));
    for (let y = top + 50; y < height - 150; y += 120) {          // little hearts down the sides
      drawHeart(ctx, 22, y, 8, 'rgba(255,111,157,.7)');
      drawHeart(ctx, width - 22, y + 55, 8, 'rgba(255,111,157,.7)');
    }
    for (let x = 40; x < width; x += 70) drawHeart(ctx, x, height - 14, 8, 'rgba(255,111,157,.6)');
  } else if (frame.theme === 'film') {
    drawCamera(ctx, cx - 8, 52);
    ctx.fillStyle = '#050403';
    ctx.strokeStyle = 'rgba(217,179,106,.55)';
    ctx.lineWidth = 2;
    for (let y = 16; y < height - 10; y += 38) {                   // film sprocket holes
      [12, width - 28].forEach(x => { rr(ctx, x, y, 16, 22, 5); ctx.fill(); ctx.stroke(); });
    }
  }
}

// Draw the photo strip on the canvas (called again each time a photo arrives, so it fills in live)
function composeStrip() {
  const duo = photoMode !== 'solo';
  const cellW = 240, cellH = 210, margin = 46, gap = 20, top = 112, bottom = 124, line = 6;
  const rowW = duo ? cellW * 2 + line : cellW;
  const width = margin * 2 + rowW;
  const height = top + 4 * cellH + 3 * gap + bottom;
  const frame = FRAMES[frameIndex];

  const canvas = $('#strip');
  const ctx = canvas.getContext('2d');
  canvas.width = width;
  canvas.height = height;
  canvas.hidden = false;

  // Background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, frame.bg[0]);
  grad.addColorStop(1, frame.bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  drawTheme(ctx, frame, width, height, top);

  // The 4 rows: one rounded window each, you on the left, your partner on the right
  for (let row = 0; row < 4; row++) {
    const y = top + row * (cellH + gap);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = frame.win;
    rr(ctx, margin - line, y - line, rowW + line * 2, cellH + line * 2, 18);
    ctx.fill();
    ctx.restore();

    ctx.save();
    rr(ctx, margin, y, rowW, cellH, 12);
    ctx.clip();
    for (let col = 0; col < (duo ? 2 : 1); col++) {
      const x = margin + col * (cellW + line);
      const photo = col === 0 ? myShots[row] : partnerShots[row];
      if (photo) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cellW, cellH);       // keep each photo inside its own half
        ctx.clip();
        drawCover(ctx, photo, x, y, cellW, cellH);
        ctx.restore();
        applyFilter(ctx, x, y, cellW, cellH);
      } else {
        ctx.fillStyle = 'rgba(120,130,150,.28)';
        ctx.fillRect(x, y, cellW, cellH);
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.font = '800 34px Nunito,sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('…', x + cellW / 2, y + cellH / 2 + 10);
      }
    }
    ctx.restore();
  }

  // Names, date and app name at the bottom
  ctx.fillStyle = frame.fg;
  ctx.textAlign = 'center';
  const names = duo ? trim(me.name, 14) + '  &  ' + trim(partner ? partner.name : 'Partner', 14) : trim(me.name, 14);
  ctx.font = '800 24px Nunito,sans-serif';
  ctx.fillText(names, width / 2, height - 76);
  ctx.font = '800 18px Nunito,sans-serif';
  ctx.fillText(new Date().toLocaleDateString([], { dateStyle: 'medium' }), width / 2, height - 50);
  ctx.font = '700 13px Nunito,sans-serif';
  ctx.fillText('Two Zones', width / 2, height - 30);

  // Buttons work once my 4 photos are in
  $('#dls').disabled = $('#svs').disabled = !haveAllMyShots();

  // The host saves the strip automatically once everything has arrived
  const partnerDone = !duo || partnerShots.filter(Boolean).length === 4;
  if (isHost && !stripSaved && haveAllMyShots() && partnerDone) saveStrip();
}

function saveStrip() {
  stripSaved = true;
  const names = trim(me.name, 14) + (photoMode === 'solo' ? '' : ' & ' + trim(partner ? partner.name : 'partner', 14));
  saveMemory('strip', 'Photo strip: ' + names, { img: $('#strip').toDataURL('image/jpeg', 0.72) });
}

// Frame color buttons + filter buttons
FRAMES.forEach((frame, i) => {
  const swatch = document.createElement('button');
  swatch.className = 'sw';
  swatch.style.background = frame.swatch;
  swatch.title = frame.name;
  swatch.setAttribute('aria-label', frame.name + ' frame');
  swatch.setAttribute('aria-pressed', i === 0);
  swatch.onclick = () => {
    frameIndex = i;
    $$('#fr .sw').forEach((s, j) => s.setAttribute('aria-pressed', j === i));
    if (haveAllMyShots()) composeStrip();
  };
  $('#fr').append(swatch);
});

['Color', 'B&W', 'Warm'].forEach((name, i) => {
  const button = document.createElement('button');
  button.className = 'alt';
  button.textContent = name;
  button.onclick = () => { filterIndex = i; if (haveAllMyShots()) composeStrip(); };
  $('#fr').append(button);
});

$('#svs').onclick = () => {   // Save to gallery
  if (haveAllMyShots()) { saveStrip(); $('#cmsg').textContent = 'Saved to your gallery.'; }
};

$('#dls').onclick = () => {   // Download strip
  $('#strip').toBlob(blob => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'two-zones-strip.jpg';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, 'image/jpeg', 0.92);
};


/* ---------- 13. MEMORIES (saved moments) ---------- */

const isJpegDataUrl = text => /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(text || '');

// Save one moment (kind: 'game', 'q', 'movie', 'chat', 'pic', 'strip')
function saveMemory(kind, text, extra) {
  if (!db) return;
  try { db.add(Object.assign({ k: kind, t: Date.now(), by: me.name, text: trim(text, 300) }, extra || {})); } catch (e) {}
}

// Draw the Memories tab list (chat messages are not shown here)
function renderMemories(items) {
  renderGallery(items);

  const list = $('#ml');
  list.textContent = '';
  const moments = items.filter(x => x.k !== 'chat');
  if (!moments.length) {
    list.textContent = 'Nothing saved yet. Play a game, pick a movie or take a photo.';
    return;
  }

  moments.forEach(item => {
    const card = document.createElement('div');
    card.className = 'mem';

    const title = document.createElement('b');
    title.textContent = (MEMORY_ICONS[item.k] || '✨') + ' ' + trim(item.text, 300);

    const info = document.createElement('div');
    info.className = 'small';
    info.textContent = trim(item.by, 24) + ' · ' +
      new Date(+item.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    card.append(title, info);

    const link = safeUrl(trim(item.u, 300));
    if (link) {
      const a = document.createElement('a');
      a.href = link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = 'Open again on ' + platformName(link);
      a.style.color = 'var(--lime)';
      card.append(a);
    }

    if (isJpegDataUrl(item.img)) {
      const image = document.createElement('img');
      image.src = item.img;
      image.alt = 'Saved photo';
      card.append(image);
    }
    list.append(card);
  });
}

// Draw the photo gallery (Photos tab -> Gallery)
function renderGallery(items) {
  const gallery = $('#pgal');
  gallery.textContent = '';
  const photos = items.filter(x => isJpegDataUrl(x.img));
  if (!photos.length) {
    gallery.textContent = 'No saved strips yet. Take 4 photos together.';
    return;
  }
  photos.forEach(item => {
    const figure = document.createElement('figure');
    const image = document.createElement('img');
    const caption = document.createElement('figcaption');
    image.src = item.img;
    image.alt = 'Saved photo';
    caption.textContent = trim(item.by, 24) + ' · ' + new Date(+item.t).toLocaleDateString();
    figure.append(image, caption);
    gallery.append(figure);
  });
}

// Open the memory store and keep the Memories list live
function loadMemories(key) {
  roomKey = key.replace(/[^a-z0-9_-]/g, '-');
  db = createMemoryStore(roomKey, room);

  let firstLoad = true;
  db.watch(items => {
    renderMemories(items);

    if (firstLoad) {
      firstLoad = false;
      const count = items.filter(x => x.k !== 'chat').length;
      if (items.length) {
        $('#wb').textContent = 'Welcome back! ' + count + ' saved moment' + (count === 1 ? '' : 's') + ' from your time together.';
      }
      // Restore the last 40 chat messages (oldest first)
      items.filter(x => x.k === 'chat').slice(0, 40).reverse().forEach(x => {
        addLogLine($('#cl'), x.by === me.name ? 'You' : trim(x.by, 24), trim(x.text, 300));
      });
    }
  });
}


/* ---------- 14. AUTO LOGIN (must stay at the very bottom) ---------- */
// If "Keep me logged in" was ticked before, log in again automatically.

try {
  const saved = JSON.parse(localStorage.getItem('zz-room') || 'null');
  if (saved && saved.c && saved.k) {
    $('#nm').value = trim(saved.n, 24);
    $('#rc').value = trim(saved.c, 40);
    enterRoom(saved);
    setTimeout(() => $('#app').scrollIntoView(), 300);
  }
} catch (e) {}