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

// Photo strip frame colors (bg = background, fg = text color)
const FRAMES = [
  { name: 'Black', bg: '#111111', fg: '#ffffff' },
  { name: 'Cream', bg: '#f6efe0', fg: '#222222' },
  { name: 'Pink',  bg: '#ffc6dc', fg: '#5a1a36' },
  { name: 'Butter', bg: '#ffe9a8', fg: '#5a3a00' }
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
  let people = 1;
  try { people = room ? room.peers().length : 1; } catch (e) {}
  $('#stat').textContent = !room ? 'Offline mode: games work, syncing is off.'
                         : people > 1 ? 'Together now'
                         : 'Waiting for your partner to join';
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

  // Connect to the live room (if this fails we simply run offline)
  try {
    const roomTool = await claude.use('room');
    if (roomTool) room = await roomTool.join('zz-' + key);
  } catch (e) { room = null; }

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

  // Watch: countdown started
  listen('count', data => { $('#mt').value = trim(data.t, 60); startCountdown(); });

  // Watch: partner picked a title/link
  listen('watch', data => {
    $('#mt').value = trim(data.t, 60);
    $('#mu').value = safeUrl(trim(data.u, 300));
    showWatchPick(trim(data.t, 60), data.u, partnerName());
  });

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
        if (haveAllMyShots()) composeStrip();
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

function startCountdown() {
  clearInterval(countdownTimer);
  let seconds = 5;
  const tick = () => {
    $('#cd').textContent = seconds > 0 ? seconds : 'Press play ▶';
    if (seconds-- < 0) clearInterval(countdownTimer);
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

// Show "<who> picked: <title>" with an "Open on ..." button
function showWatchPick(title, url, who) {
  const box = $('#wp');
  box.textContent = '';
  const link = safeUrl(trim(url, 300));
  box.append(who + ' picked: ' + (title || 'a video') + '. ');
  if (link) {
    const a = document.createElement('a');
    a.href = link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'cta sm';
    a.textContent = 'Open on ' + platformName(link);
    box.append(a);
  }
}

$('#sw').onclick = () => {   // Share with partner
  const title = $('#mt').value.trim();
  const typed = $('#mu').value.trim();
  const url = safeUrl(typed);
  if (typed && !url) {
    $('#wp').textContent = 'Paste a full https link from YouTube or Netflix.';
    return;
  }
  showWatchPick(title, url, 'You');
  send('watch', { t: title, u: url });
};

$('#sc').onclick = () => {   // Start 5-second countdown
  const title = $('#mt').value.trim();
  const url = safeUrl($('#mu').value.trim());
  send('count', { t: title });
  startCountdown();
  saveMemory('movie', title || 'Movie night', url ? { u: url } : {});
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
}
$$('#pm button').forEach(b => { b.onclick = () => setPhotoMode(b.dataset.m); });
setPhotoMode('duo');

// Camera
$('#cam').onclick = async () => {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    $('#vid').srcObject = cameraStream;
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
  $('#strip').hidden = true;
  $('#dls').disabled = $('#svs').disabled = true;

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

// Draw the finished photo strip on the canvas
function composeStrip() {
  const duo = photoMode !== 'solo';
  const photoW = 240, photoH = 180, pad = 20, gap = 12, topSpace = 64, bottomSpace = 72;
  const width = duo ? pad * 3 + photoW * 2 : pad * 2 + photoW;
  const height = topSpace + 4 * photoH + 3 * gap + bottomSpace;
  const frame = FRAMES[frameIndex];

  const canvas = $('#strip');
  const ctx = canvas.getContext('2d');
  canvas.width = width;
  canvas.height = height;
  canvas.hidden = false;

  // Background + names at the top
  ctx.fillStyle = frame.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = frame.fg;
  ctx.textAlign = 'center';
  ctx.font = '800 24px Nunito,sans-serif';
  ctx.fillText(trim(me.name, 14), pad + photoW / 2, 40);
  if (duo) ctx.fillText(trim(partner ? partner.name : 'Partner', 14), pad * 2 + photoW + photoW / 2, 40);

  // The 4 rows of photos (left = me, right = partner)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < (duo ? 2 : 1); col++) {
      const x = pad + col * (photoW + pad);
      const y = topSpace + row * (photoH + gap);
      const photo = col === 0 ? myShots[row] : partnerShots[row];
      if (photo) {
        ctx.drawImage(photo, x, y, photoW, photoH);
        applyFilter(ctx, x, y, photoW, photoH);
      } else {
        ctx.fillStyle = 'rgba(128,128,128,.35)';   // grey box while waiting
        ctx.fillRect(x, y, photoW, photoH);
      }
    }
  }

  // Date + app name at the bottom
  ctx.fillStyle = frame.fg;
  ctx.font = '800 22px Nunito,sans-serif';
  ctx.fillText(new Date().toLocaleDateString([], { dateStyle: 'medium' }), width / 2, height - 38);
  ctx.font = '700 14px Nunito,sans-serif';
  ctx.fillText('Two Zones', width / 2, height - 16);

  $('#dls').disabled = $('#svs').disabled = false;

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
  swatch.style.background = frame.bg;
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

$('#dls').onclick = async () => {   // Download strip
  let downloads = null;
  try { downloads = await claude.use('downloads'); } catch (e) {}
  if (!downloads) {
    $('#cmsg').textContent = 'Downloads aren’t available here. Screenshot the strip instead.';
    return;
  }
  $('#strip').toBlob(blob => {
    downloads.save({ filename: 'two-zones-strip.jpg', data: blob }).catch(() => {});
  }, 'image/jpeg', 0.92);
};


/* ---------- 13. MEMORIES (saved moments) ---------- */

const isJpegDataUrl = text => /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(text || '');

// Save one moment to the database (kind: 'game', 'q', 'movie', 'chat', 'pic', 'strip')
function saveMemory(kind, text, extra) {
  if (!db || !roomKey) return;
  try {
    const record = Object.assign({ k: kind, t: Date.now(), by: me.name, text: trim(text, 300) }, extra || {});
    db.collection('rooms/' + roomKey + '/mem').add(record).catch(() => {});
  } catch (e) {}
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

// Connect to the database and keep the Memories list live
async function loadMemories(key) {
  roomKey = key.replace(/[^a-z0-9_-]/g, '-');
  try {
    const database = await claude.use('db');
    if (!database) {
      $('#wb').textContent = 'Saving is off. Sign in to Claude to keep your memories.';
      return;
    }
    db = database;

    let firstLoad = true;
    db.collection('rooms/' + roomKey + '/mem').orderBy('t', 'desc').limit(150).onSnapshot(snapshot => {
      const items = snapshot.docs.map(doc => doc.data());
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
    }, () => {});
  } catch (e) {}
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