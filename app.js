/* ═══════════════════════════════════════════════════════
   MY CALENDAR & VILE SECRET MESSENGER — APPLICATION
   ═══════════════════════════════════════════════════════ */

const $  = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

// ──────────────────────────────────────────────
//  SECRET TRIGGER & SECURITY CONFIG
// ──────────────────────────────────────────────
const SECURITY_STORAGE_KEY = 'vile_security_settings';
const CAL_EVENTS_KEY       = 'vile_calendar_events';
const STARRED_STORAGE_KEY  = 'vile_starred_messages';

const VILE_THEMES = {
  purple:  { accent: '#7c3aed', light: '#a78bfa', hover: '#6d28d9', glow: 'rgba(124, 58, 237, 0.3)' },
  matrix:  { accent: '#059669', light: '#34d399', hover: '#047857', glow: 'rgba(16, 185, 129, 0.3)' },
  crimson: { accent: '#dc2626', light: '#f87171', hover: '#b91c1c', glow: 'rgba(220, 38, 38, 0.3)' },
  ocean:   { accent: '#0284c7', light: '#38bdf8', hover: '#0369a1', glow: 'rgba(2, 132, 199, 0.3)' },
  amber:   { accent: '#d97706', light: '#fbbf24', hover: '#b45309', glow: 'rgba(217, 119, 6, 0.3)' }
};

function getSecuritySettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SECURITY_STORAGE_KEY) || '{}');
    return {
      secretDate: raw.secretDate || '2026-11-18',
      accessPin:  raw.accessPin  || '012424',
      decoyPin:   raw.decoyPin   || '',
      e2eeKey:    raw.e2eeKey    || '',
      soundOn:    raw.soundOn !== undefined ? raw.soundOn : true,
      theme:      raw.theme || 'purple',
      autoLock:   Number(raw.autoLock || 0),
      blurOnBlur: raw.blurOnBlur !== undefined ? raw.blurOnBlur : true,
      lockOnHide: !!raw.lockOnHide,
      wipeOnFail: !!raw.wipeOnFail,
      blockCopy:  !!raw.blockCopy
    };
  } catch (_) {
    return { secretDate: '2026-11-18', accessPin: '012424', decoyPin: '', e2eeKey: '', soundOn: true, theme: 'purple', autoLock: 0, blurOnBlur: true, lockOnHide: false, wipeOnFail: false, blockCopy: false };
  }
}

let secSettings = getSecuritySettings();
let [SECRET_YEAR, SECRET_MONTH, SECRET_DAY] = secSettings.secretDate.split('-').map((n, i) => i === 1 ? Number(n) - 1 : Number(n));
let ACCESS_PIN    = secSettings.accessPin;
let DECOY_PIN     = secSettings.decoyPin;
let E2EE_KEY      = secSettings.e2eeKey;
let SOUND_ENABLED = secSettings.soundOn;
let VILE_THEME    = secSettings.theme;
let AUTO_LOCK_SEC = secSettings.autoLock;
let BLUR_ON_BLUR  = secSettings.blurOnBlur;
let LOCK_ON_HIDE  = secSettings.lockOnHide;
let WIPE_ON_FAIL  = secSettings.wipeOnFail;
let BLOCK_COPY    = secSettings.blockCopy;
let failedPinAttempts = 0;
let walkieMode        = false;

function applyVileTheme(themeKey) {
  const t = VILE_THEMES[themeKey] || VILE_THEMES.purple;
  const r = document.documentElement.style;
  r.setProperty('--accent', t.accent);
  r.setProperty('--accent-light', t.light);
  r.setProperty('--accent-hover', t.hover);
  r.setProperty('--accent-glow', t.glow);
  r.setProperty('--border-focus', t.glow);
}
applyVileTheme(VILE_THEME);

function applyAntiCopyMode() {
  const appEl = $('#messengerApp');
  if (appEl) appEl.classList.toggle('anti-copy', BLOCK_COPY);
}
applyAntiCopyMode();

function reloadSecuritySettings() {
  secSettings = getSecuritySettings();
  [SECRET_YEAR, SECRET_MONTH, SECRET_DAY] = secSettings.secretDate.split('-').map((n, i) => i === 1 ? Number(n) - 1 : Number(n));
  ACCESS_PIN    = secSettings.accessPin;
  DECOY_PIN     = secSettings.decoyPin;
  E2EE_KEY      = secSettings.e2eeKey;
  SOUND_ENABLED = secSettings.soundOn;
  VILE_THEME    = secSettings.theme;
  AUTO_LOCK_SEC = secSettings.autoLock;
  BLUR_ON_BLUR  = secSettings.blurOnBlur;
  LOCK_ON_HIDE  = secSettings.lockOnHide;
  WIPE_ON_FAIL  = secSettings.wipeOnFail;
  BLOCK_COPY    = secSettings.blockCopy;
  applyVileTheme(VILE_THEME);
  applyAntiCopyMode();
}

// ──────────────────────────────────────────────
//  FIREBASE CONFIG
// ──────────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyCy_Q796zbmnd3LWVNJv3wWCqNcKHnW5FE",
  authDomain:        "veil-bca91.firebaseapp.com",
  projectId:         "veil-bca91",
  storageBucket:     "veil-bca91.firebasestorage.app",
  messagingSenderId: "593419781060",
  appId:             "1:593419781060:web:47ccb1a3a50a8b08505a91",
  measurementId:     "G-V8BFEBW8JY"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db   = firebase.firestore();

// ──────────────────────────────────────────────
//  STATE
// ──────────────────────────────────────────────
let currentUser     = null;
let currentChatId   = null;
let currentPartner  = null;
let currentChatData = null;
let chatUnsubscribe = null;
let partnerUnsub    = null;
let chatMetaUnsub   = null;
let convsUnsubscribe  = null;
let onlineUnsubscribe = null;
let typingTimeout   = null;
let pendingImage    = null;
let groupDraftMembers = [];
let convsInitialized = false;
const lastNotifiedTimes = {};
let isDecoyMode     = false;
let replyingTo      = null; // { id, senderName, snippet }
let selectedTtlSec  = 0;    // 0, 10, 60, 3600
let mediaRecorder   = null;
let audioChunks     = [];
let isRecording     = false;
let lastEscTime     = 0;

const _nowInit = new Date();
let calYear  = _nowInit.getFullYear();
let calMonth = _nowInit.getMonth();
let enteredPin = "";

// Layers
const calendarApp  = $('#calendarApp');
const pinGate      = $('#pinGate');
const messengerApp = $('#messengerApp');

function showLayer(layer) {
  [calendarApp, pinGate, messengerApp].forEach(l => l.classList.remove('active'));
  layer.classList.add('active');
}

// ══════════════════════════════════════════════
//  LAYER 1: CALENDAR DISGUISE
// ══════════════════════════════════════════════
const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

// Plausible fake calendar events
const FAKE_EVENTS = {
  '2026-10-3':  [{ title: 'Sprint Planning', color: '#4285f4' }],
  '2026-10-8':  [{ title: 'Gym', color: '#34a853' }],
  '2026-10-12': [{ title: '1:1 Sync', color: '#8e24aa' }],
  '2026-10-23': [{ title: 'Team Standup', color: '#4285f4' }],
  '2026-10-24': [{ title: 'Dentist', color: '#34a853' }],
  '2026-10-27': [{ title: 'Deadline', color: '#ea4335' }],
  '2026-10-28': [{ title: 'Dinner w/ Alex', color: '#fbbc04' }]
};

let selectedCalDate = null;

function openFakeEventModal(year, month, day) {
  selectedCalDate = { year, month, day };
  $('#fakeEventDate').textContent = `${MONTHS[month]} ${day}, ${year}`;
  $$('#fakeEventModal .fake-input').forEach(inp => inp.value = '');
  $('#fakeEventModal').classList.remove('hidden');
}

function renderCalendar() {
  $('#calMonthYear').textContent = `${MONTHS[calMonth]} ${calYear}`;
  $('#miniMonthLabel').textContent = `${MONTHS[calMonth]} ${calYear}`;

  const grid = $('#calGrid');
  grid.innerHTML = '';

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const prevDays = new Date(calYear, calMonth, 0).getDate();

  const today = new Date();
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'cal-cell';

    let dayNum, cellMonth = calMonth, cellYear = calYear;
    if (i < firstDay) {
      dayNum = prevDays - firstDay + 1 + i;
      cellMonth = calMonth - 1;
      if (cellMonth < 0) { cellMonth = 11; cellYear--; }
      cell.classList.add('other-month');
    } else if (i >= firstDay + daysInMonth) {
      dayNum = i - firstDay - daysInMonth + 1;
      cellMonth = calMonth + 1;
      if (cellMonth > 11) { cellMonth = 0; cellYear++; }
      cell.classList.add('other-month');
    } else {
      dayNum = i - firstDay + 1;
    }

    if (cellYear === today.getFullYear() && cellMonth === today.getMonth() && dayNum === today.getDate()) {
      cell.classList.add('today');
    }

    const numEl = document.createElement('div');
    numEl.className = 'cal-day-num';
    numEl.textContent = dayNum;
    cell.appendChild(numEl);

    const key = `${cellYear}-${cellMonth}-${dayNum}`;
    const userEvents = getLocalCalendarEvents()[key] || [];
    const allEvents = [...(FAKE_EVENTS[key] || []), ...userEvents];
    allEvents.forEach(ev => {
      const pill = document.createElement('div');
      pill.className = 'cal-event-pill';
      pill.style.background = ev.color || '#1a73e8';
      pill.textContent = ev.title;
      cell.appendChild(pill);
    });

    // Click handler: always opens normal New Event modal
    cell.addEventListener('click', () => {
      openFakeEventModal(cellYear, cellMonth, dayNum);
    });

    grid.appendChild(cell);
  }

  renderMiniCalendar();
  renderUpcomingSidebar();
}

function renderUpcomingSidebar() {
  const container = $('.cal-upcoming');
  if (!container) return;

  const base = new Date();
  const sampleOffsets = [
    { offset: 1, title: 'Team Standup',        time: '10:00 AM', color: '#4285f4' },
    { offset: 2, title: 'Dentist Appointment', time: '2:30 PM',  color: '#34a853' },
    { offset: 4, title: 'Project Deadline',    time: '11:59 PM', color: '#ea4335' },
    { offset: 5, title: 'Dinner with Alex',    time: '7:00 PM',  color: '#fbbc04' }
  ];

  const items = sampleOffsets.map(s => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + s.offset);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return `
      <div class="upcoming-event">
        <div class="event-dot" style="background:${s.color}"></div>
        <div>
          <strong>${s.title}</strong>
          <span>${label} · ${s.time}</span>
        </div>
      </div>`;
  }).join('');

  container.innerHTML = `<h3>Upcoming</h3>${items}`;
}

function renderMiniCalendar() {
  const mini = $('#miniGrid');
  mini.innerHTML = '';
  ['S','M','T','W','T','F','S'].forEach(w => {
    const el = document.createElement('div');
    el.className = 'mini-weekday';
    el.textContent = w;
    mini.appendChild(el);
  });

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const prevDays = new Date(calYear, calMonth, 0).getDate();
  const today = new Date();

  for (let i = 0; i < firstDay; i++) {
    const el = document.createElement('div');
    el.className = 'mini-day other-month';
    el.textContent = prevDays - firstDay + 1 + i;
    mini.appendChild(el);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const el = document.createElement('div');
    el.className = 'mini-day';
    if (calYear === today.getFullYear() && calMonth === today.getMonth() && d === today.getDate()) {
      el.classList.add('today');
    }
    el.textContent = d;
    el.addEventListener('click', () => {
      openFakeEventModal(calYear, calMonth, d);
    });
    mini.appendChild(el);
  }
}

$('#prevMonth').addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
$('#nextMonth').addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });
$('#miniPrev').addEventListener('click', () => $('#prevMonth').click());
$('#miniNext').addEventListener('click', () => $('#nextMonth').click());
$('#todayBtn').addEventListener('click', () => {
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  renderCalendar();
});
function getLocalCalendarEvents() {
  try { return JSON.parse(localStorage.getItem(CAL_EVENTS_KEY) || '{}'); }
  catch (_) { return {}; }
}

$('#calMenuBtn').addEventListener('click', () => $('#calSidebar').classList.toggle('collapsed'));
$('#calFab').addEventListener('click', () => {
  const now = new Date();
  openFakeEventModal(now.getFullYear(), now.getMonth(), now.getDate());
});
$('#closeFakeModal').addEventListener('click', () => $('#fakeEventModal').classList.add('hidden'));
$('#fakeSaveBtn').addEventListener('click', () => {
  $('#fakeEventModal').classList.add('hidden');
  if (
    selectedCalDate &&
    selectedCalDate.year === SECRET_YEAR &&
    selectedCalDate.month === SECRET_MONTH &&
    selectedCalDate.day === SECRET_DAY
  ) {
    openPinGate();
  } else {
    const title = $('#fakeEventTitle')?.value.trim();
    if (title && selectedCalDate) {
      const all = getLocalCalendarEvents();
      const key = `${selectedCalDate.year}-${selectedCalDate.month}-${selectedCalDate.day}`;
      if (!all[key]) all[key] = [];
      all[key].push({ title, color: '#1a73e8' });
      localStorage.setItem(CAL_EVENTS_KEY, JSON.stringify(all));
      renderCalendar();
    }
    showToast('Event saved to calendar', 'info');
  }
});

// Start on mobile with sidebar collapsed
if (window.innerWidth <= 768) $('#calSidebar').classList.add('collapsed');
renderCalendar();

// ══════════════════════════════════════════════
//  LAYER 2: SECRET PIN GATE
// ══════════════════════════════════════════════
function openPinGate() {
  enteredPin = "";
  updatePinDots();
  $('#pinError').textContent = '';
  showLayer(pinGate);
}

function updatePinDots() {
  const dots = $$('#pinDots span');
  dots.forEach((dot, idx) => {
    dot.classList.toggle('filled', idx < enteredPin.length);
  });
}

function verifyPin() {
  if (enteredPin === ACCESS_PIN) {
    enteredPin = "";
    failedPinAttempts = 0;
    isDecoyMode = false;
    showLayer(messengerApp);
    if (currentUser) {
      loadConversations();
      listenOnlineUsers();
    }
  } else if (DECOY_PIN && enteredPin === DECOY_PIN) {
    enteredPin = "";
    failedPinAttempts = 0;
    isDecoyMode = true;
    chatList.innerHTML = '';
    onlineUsers.innerHTML = '<li style="padding:8px 12px;font-size:12px;color:var(--text-muted)">No agents online</li>';
    activeChat.classList.add('hidden');
    emptyState.style.display = '';
    showLayer(messengerApp);
  } else {
    failedPinAttempts++;
    if (WIPE_ON_FAIL && failedPinAttempts >= 5) {
      localStorage.clear();
      auth.signOut().catch(() => {});
      failedPinAttempts = 0;
      enteredPin = "";
      reloadSecuritySettings();
      renderCalendar();
      showLayer(calendarApp);
      return;
    }
    $('#pinError').textContent = WIPE_ON_FAIL ? `Incorrect PIN (${5 - failedPinAttempts} left)` : 'Incorrect PIN';
    $('#pinDots').classList.add('shake');
    setTimeout(() => {
      $('#pinDots').classList.remove('shake');
      enteredPin = "";
      updatePinDots();
    }, 450);
  }
}

function panicLock() {
  $$('.modal, .lightbox, .fake-modal').forEach(m => m.classList.add('hidden'));
  if (chatUnsubscribe) chatUnsubscribe();
  if (partnerUnsub) partnerUnsub();
  if (chatMetaUnsub) chatMetaUnsub();
  currentChatId = null;
  currentPartner = null;
  currentChatData = null;
  isDecoyMode = false;
  showLayer(calendarApp);
}

$$('#pinPad button').forEach(btn => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.num;
    $('#pinError').textContent = '';
    if (val === 'clear') {
      enteredPin = enteredPin.slice(0, -1);
      updatePinDots();
    } else if (val === 'enter') {
      verifyPin();
    } else if (enteredPin.length < 6) {
      enteredPin += val;
      updatePinDots();
      if (enteredPin.length === 6) {
        setTimeout(verifyPin, 150);
      }
    }
  });
});

// Keyboard support for PIN
document.addEventListener('keydown', e => {
  if (!pinGate.classList.contains('active')) return;
  if (/^[0-9]$/.test(e.key) && enteredPin.length < 6) {
    enteredPin += e.key;
    updatePinDots();
    if (enteredPin.length === 6) setTimeout(verifyPin, 150);
  } else if (e.key === 'Backspace') {
    enteredPin = enteredPin.slice(0, -1);
    updatePinDots();
  } else if (e.key === 'Enter') {
    verifyPin();
  } else if (e.key === 'Escape') {
    showLayer(calendarApp);
  }
});

$('#pinBackBtn').addEventListener('click', () => showLayer(calendarApp));
$('#exitMessenger').addEventListener('click', () => showLayer(calendarApp));

// ══════════════════════════════════════════════
//  PARTICLES (PIN & MESSENGER)
// ══════════════════════════════════════════════
function startParticles(canvasId) {
  const canvas = $(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let particles = [];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  for (let i = 0; i < 50; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 1.5 + 0.5,
      a: Math.random() * 0.3 + 0.1
    });
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(124, 58, 237, ${p.a})`;
      ctx.fill();
    });
    requestAnimationFrame(draw);
  }
  draw();
}
startParticles('#pinParticles');
startParticles('#msgParticles');

// ══════════════════════════════════════════════
//  LAYER 3: SECRET MESSENGER (VILE)
// ──────────────────────────────────────────────
const authScreen        = $('#authScreen');
const chatScreen        = $('#chatScreen');
const loginForm         = $('#loginForm');
const signupForm        = $('#signupForm');
const authError         = $('#authError');
const chatList          = $('#chatList');
const onlineUsers       = $('#onlineUsers');
const messagesDiv       = $('#messages');
const messagesCont      = $('#messagesContainer');
const messageInput      = $('#messageInput');
const sendBtn           = $('#sendBtn');
const emptyState        = $('#emptyState');
const activeChat        = $('#activeChat');
const chatPartnerName   = $('#chatPartnerName');
const chatPartnerStatus = $('#chatPartnerStatus');
const chatAvatar        = $('#chatAvatar');
const imageInput        = $('#imageInput');
const imagePreview      = $('#imagePreview');
const previewImg        = $('#previewImg');
const lightbox          = $('#lightbox');
const lightboxImg       = $('#lightboxImg');
const newChatModal      = $('#newChatModal');
const searchResult      = $('#searchResult');
const myAvatar          = $('#myAvatar');
const myDisplayName     = $('#myDisplayName');

function showToast(msg, type = 'info') {
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fas ${icons[type]}"></i><span>${msg}</span>`;
  $('#toastContainer').appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function formatTime(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const y = new Date(today); y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

function getChatId(uid1, uid2) {
  return [uid1, uid2].sort().join('_');
}

function switchMsgScreen(show) {
  authScreen.classList.remove('active');
  chatScreen.classList.remove('active');
  show.classList.add('active');
}

// Auth toggles
$('#showSignup').addEventListener('click', e => {
  e.preventDefault();
  loginForm.classList.remove('active');
  signupForm.classList.add('active');
  authError.textContent = '';
});

$('#showLogin').addEventListener('click', e => {
  e.preventDefault();
  signupForm.classList.remove('active');
  loginForm.classList.add('active');
  authError.textContent = '';
});

$$('.toggle-pass').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = btn.parentElement.querySelector('input');
    const icon = btn.querySelector('i');
    if (input.type === 'password') {
      input.type = 'text';
      icon.classList.replace('fa-eye', 'fa-eye-slash');
    } else {
      input.type = 'password';
      icon.classList.replace('fa-eye-slash', 'fa-eye');
    }
  });
});

// Signup
signupForm.addEventListener('submit', async e => {
  e.preventDefault();
  const displayName = $('#signupDisplayName').value.trim();
  const username    = $('#signupUsername').value.trim().toLowerCase();
  const password    = $('#signupPassword').value;
  const confirm     = $('#signupConfirm').value;

  if (password !== confirm) { authError.textContent = 'Passwords do not match'; return; }
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    authError.textContent = 'Username: 3-20 chars, letters/numbers/underscore only';
    return;
  }

  const btn = signupForm.querySelector('.btn-primary');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';

  try {
    const snap = await db.collection('usernames').doc(username).get();
    if (snap.exists) {
      authError.textContent = 'Username already taken';
      btn.disabled = false;
      btn.innerHTML = '<span>Initialize Identity</span><i class="fas fa-fingerprint"></i>';
      return;
    }

    const fakeEmail = `${username}@vile.secret`;
    const cred = await auth.createUserWithEmailAndPassword(fakeEmail, password);

    const batch = db.batch();
    batch.set(db.collection('users').doc(cred.user.uid), {
      uid: cred.user.uid, username, displayName,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      online: true
    });
    batch.set(db.collection('usernames').doc(username), { uid: cred.user.uid });
    await batch.commit();

    showToast('Identity created. Welcome, agent.', 'success');
  } catch (err) {
    authError.textContent = err.message;
    btn.disabled = false;
    btn.innerHTML = '<span>Initialize Identity</span><i class="fas fa-fingerprint"></i>';
  }
});

// Login
loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  const username = $('#loginUsername').value.trim().toLowerCase();
  const password = $('#loginPassword').value;

  const btn = loginForm.querySelector('.btn-primary');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';

  try {
    await auth.signInWithEmailAndPassword(`${username}@vile.secret`, password);
    showToast('Access granted.', 'success');
  } catch (err) {
    authError.textContent = 'Invalid credentials. Access denied.';
    btn.disabled = false;
    btn.innerHTML = '<span>Access Terminal</span><i class="fas fa-arrow-right"></i>';
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  if (currentUser) {
    await db.collection('users').doc(currentUser.uid).update({ online: false });
  }
  await auth.signOut();
});

auth.onAuthStateChanged(async user => {
  if (user) {
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists) {
      currentUser = { uid: user.uid, ...doc.data() };
      await db.collection('users').doc(user.uid).update({ online: true });
      myAvatar.textContent = getInitials(currentUser.displayName);
      myDisplayName.textContent = currentUser.displayName;
      switchMsgScreen(chatScreen);
      loadConversations();
      listenOnlineUsers();
      listenForPresence();
    }
  } else {
    currentUser = null;
    currentChatId = null;
    currentPartner = null;
    switchMsgScreen(authScreen);
    loginForm.classList.add('active');
    signupForm.classList.remove('active');
    authError.textContent = '';
    loginForm.querySelector('.btn-primary').disabled = false;
    loginForm.querySelector('.btn-primary').innerHTML = '<span>Access Terminal</span><i class="fas fa-arrow-right"></i>';
    signupForm.querySelector('.btn-primary').disabled = false;
    signupForm.querySelector('.btn-primary').innerHTML = '<span>Initialize Identity</span><i class="fas fa-fingerprint"></i>';
  }
});

function listenForPresence() {
  setInterval(() => {
    if (currentUser) {
      db.collection('users').doc(currentUser.uid).update({
        online: true,
        lastSeen: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  }, 60000);
}

let sharedAudioCtx = null;
function getUnlockedAudioCtx() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}
['click', 'touchstart', 'keydown'].forEach(evt => {
  document.addEventListener(evt, () => { getUnlockedAudioCtx(); }, { once: true, passive: true });
});

function playIncomingChime() {
  if (!SOUND_ENABLED) return;
  try {
    const ctx = getUnlockedAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.08, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.24);
    });
  } catch (_) {}
}

function playWalkieRing() {
  try {
    const ctx = getUnlockedAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1046.5, 1318.5, 1046.5, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.11, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.1);
    });
  } catch (_) {}
}

// ──────────────────────────────────────────────
//  WEB CRYPTO E2EE (AES-GCM)
// ──────────────────────────────────────────────
async function deriveAesKey(passphrase) {
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode('vile-secret-salt-v1'), iterations: 100000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptText(plain, passphrase) {
  if (!passphrase || !plain || !window.crypto?.subtle) return plain;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  let bin = '';
  combined.forEach(b => bin += String.fromCharCode(b));
  return 'ENC::' + btoa(bin);
}

async function decryptText(text, passphrase) {
  if (!text || typeof text !== 'string' || !text.startsWith('ENC::')) return text;
  if (!passphrase || !window.crypto?.subtle) return '🔒 Encrypted message (set passphrase in Security)';
  try {
    const raw = atob(text.slice(5));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const iv = bytes.slice(0, 12);
    const data = bytes.slice(12);
    const key = await deriveAesKey(passphrase);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return new TextDecoder().decode(plainBuf);
  } catch (_) {
    return '🔒 Encrypted message (wrong passphrase)';
  }
}

function listenOnlineUsers() {
  if (isDecoyMode) return;
  if (onlineUnsubscribe) onlineUnsubscribe();
  onlineUnsubscribe = db.collection('users').where('online', '==', true).onSnapshot(snap => {
    if (isDecoyMode) return;
    onlineUsers.innerHTML = '';
    snap.forEach(doc => {
      const u = doc.data();
      if (u.uid === currentUser.uid) return;
      const li = document.createElement('li');
      li.className = 'online-item';
      li.innerHTML = `
        <div class="online-dot-small"></div>
        <span>${u.displayName} <span style="color:var(--text-muted);font-size:11px">@${u.username}</span></span>
      `;
      li.addEventListener('click', () => startChat(u));
      onlineUsers.appendChild(li);
    });
    if (!onlineUsers.children.length) {
      onlineUsers.innerHTML = '<li style="padding:8px 12px;font-size:12px;color:var(--text-muted)">No agents online</li>';
    }
  });
}

function loadConversations() {
  if (isDecoyMode) return;
  if (convsUnsubscribe) convsUnsubscribe();
  convsInitialized = false;
  convsUnsubscribe = db.collection('chats')
    .where('members', 'array-contains', currentUser.uid)
    .onSnapshot(snap => {
      if (isDecoyMode) return;
      const docs = [];
      snap.forEach(doc => docs.push({ id: doc.id, ...doc.data() }));

      // Trigger disguised calendar notifications + chime for new incoming messages
      if (!convsInitialized) {
        docs.forEach(c => {
          lastNotifiedTimes[c.id] = c.lastMessageTime?.toMillis ? c.lastMessageTime.toMillis() : 0;
        });
        convsInitialized = true;
      } else {
        snap.docChanges().forEach(change => {
          if (change.type === 'added' || change.type === 'modified') {
            const c = change.doc.data();
            const msgMs = c.lastMessageTime?.toMillis ? c.lastMessageTime.toMillis() : 0;
            const prevMs = lastNotifiedTimes[change.doc.id] || 0;
            const unreadCount = c.unread?.[currentUser.uid] || 0;
            const isIncoming = c.lastMessageSender ? (c.lastMessageSender !== currentUser.uid) : (unreadCount > 0);
            const isViewingThis = (currentChatId === change.doc.id) && !document.hidden && document.hasFocus() && messengerApp.classList.contains('active');

            if (msgMs > prevMs && isIncoming) {
              lastNotifiedTimes[change.doc.id] = msgMs;
              const isWalkieMsg = (c.lastMessage || '').includes('Walkie-Talkie');
              if (isWalkieMsg) playWalkieRing();
              else playIncomingChime();
              if (!isViewingThis) {
                sendDisguisedCalendarNotification(false, isWalkieMsg);
              }
            } else if (msgMs > prevMs) {
              lastNotifiedTimes[change.doc.id] = msgMs;
            }
          }
        });
      }

      docs.sort((a, b) => {
        const ta = a.lastMessageTime?.toMillis ? a.lastMessageTime.toMillis() : 0;
        const tb = b.lastMessageTime?.toMillis ? b.lastMessageTime.toMillis() : 0;
        return tb - ta;
      });

      chatList.innerHTML = '';
      docs.forEach(chat => {
        const isGroup = !!chat.isGroup;
        const partnerId = isGroup ? null : chat.members.find(m => m !== currentUser.uid);
        const partnerInfo = partnerId ? chat.memberInfo?.[partnerId] : null;

        const li = document.createElement('li');
        li.className = 'chat-item' + (currentChatId === chat.id ? ' active' : '');
        li.dataset.chatId = chat.id;

        const name = isGroup ? (chat.groupName || 'Personal Group') : (partnerInfo?.displayName || 'Unknown');
        const lastMsg = chat.lastMessage || 'No messages yet';
        const time = chat.lastMessageTime ? formatTime(chat.lastMessageTime) : '';
        const unread = chat.unread?.[currentUser.uid] || 0;

        li.innerHTML = `
          <div class="avatar ${isGroup ? 'group-avatar' : ''}">${isGroup ? '<i class="fas fa-users" style="font-size:16px"></i>' : getInitials(name)}</div>
          <div class="chat-item-info">
            <div class="name">${escapeHtml(name)}</div>
            <div class="last-msg">${escapeHtml(lastMsg.length > 40 ? lastMsg.slice(0, 40) + '…' : lastMsg)}</div>
          </div>
          <div class="chat-item-meta">
            <span class="time">${time}</span>
            ${unread > 0 ? `<span class="unread-badge">${unread}</span>` : ''}
          </div>
        `;
        li.addEventListener('click', async () => {
          if (isGroup) {
            openChat(chat.id, chat);
          } else {
            const pDoc = await db.collection('users').doc(partnerId).get();
            if (pDoc.exists) openChat(chat.id, pDoc.data(), chat);
          }
        });
        chatList.appendChild(li);
      });
    });
}

async function startChat(partner) {
  const chatId = getChatId(currentUser.uid, partner.uid);
  const chatRef = db.collection('chats').doc(chatId);
  const doc = await chatRef.get();

  if (!doc.exists) {
    await chatRef.set({
      isGroup: false,
      members: [currentUser.uid, partner.uid],
      memberInfo: {
        [currentUser.uid]: { displayName: currentUser.displayName, username: currentUser.username },
        [partner.uid]: { displayName: partner.displayName, username: partner.username }
      },
      lastMessage: '',
      lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
      unread: { [currentUser.uid]: 0, [partner.uid]: 0 },
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }
  openChat(chatId, partner);
  newChatModal.classList.add('hidden');
}

function openChat(chatId, partnerOrGroup, chatDocData = null) {
  if (chatUnsubscribe) chatUnsubscribe();
  if (partnerUnsub) partnerUnsub();
  if (chatMetaUnsub) chatMetaUnsub();

  const isGroup = !!partnerOrGroup.isGroup;
  currentChatId = chatId;
  currentPartner = isGroup ? null : partnerOrGroup;
  currentChatData = isGroup ? partnerOrGroup : chatDocData;

  const title = isGroup ? (partnerOrGroup.groupName || 'Personal Group') : partnerOrGroup.displayName;
  chatPartnerName.textContent = title;
  chatAvatar.className = 'avatar' + (isGroup ? ' group-avatar' : '');
  chatAvatar.innerHTML = isGroup ? '<i class="fas fa-users" style="font-size:15px"></i>' : getInitials(title);

  emptyState.style.display = 'none';
  activeChat.classList.remove('hidden');
  chatScreen.classList.add('chat-open');

  db.collection('chats').doc(chatId).update({
    [`unread.${currentUser.uid}`]: 0,
    [`lastRead.${currentUser.uid}`]: firebase.firestore.FieldValue.serverTimestamp()
  });
  $$('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.chatId === chatId));

  if (isGroup) {
    const count = partnerOrGroup.members?.length || 1;
    chatPartnerStatus.textContent = `${count} members`;
    chatPartnerStatus.className = 'status-text online';

    chatMetaUnsub = db.collection('chats').doc(chatId).onSnapshot(doc => {
      if (!doc.exists) return;
      const data = doc.data();
      currentChatData = data;
      updateReadReceipts();
      renderPinnedBanner(data.pinnedMessage);
      const typingUsers = Object.entries(data.typing || {})
        .filter(([uid, val]) => val && uid !== currentUser.uid)
        .map(([uid]) => data.memberInfo?.[uid]?.displayName || 'Someone');
      if (typingUsers.length) {
        chatPartnerStatus.textContent = `${typingUsers.join(', ')} typing…`;
        chatPartnerStatus.className = 'status-text typing';
      } else {
        chatPartnerStatus.textContent = `${data.members?.length || count} members`;
        chatPartnerStatus.className = 'status-text online';
      }
    });
  } else {
    partnerUnsub = db.collection('users').doc(partnerOrGroup.uid).onSnapshot(doc => {
      if (doc.exists) {
        const isOnline = doc.data().online;
        chatPartnerStatus.textContent = isOnline ? 'online' : 'offline';
        chatPartnerStatus.className = 'status-text ' + (isOnline ? 'online' : 'offline');
      }
    });

    chatMetaUnsub = db.collection('chats').doc(chatId).onSnapshot(doc => {
      if (doc.exists) {
        currentChatData = doc.data();
        updateReadReceipts();
        renderPinnedBanner(doc.data().pinnedMessage);
        if (doc.data().typing?.[partnerOrGroup.uid]) {
          chatPartnerStatus.textContent = 'typing…';
          chatPartnerStatus.className = 'status-text typing';
        }
      }
    });
  }

  renderPinnedBanner(currentChatData?.pinnedMessage);
  $('#chatSearchBar')?.classList.add('hidden');
  if ($('#chatSearchInput')) $('#chatSearchInput').value = '';

  messagesDiv.innerHTML = '';
  let lastDate = '';
  let chatInitialLoadDone = false;
  chatUnsubscribe = db.collection('chats').doc(chatId)
    .collection('messages').orderBy('timestamp', 'asc')
    .onSnapshot(async snap => {
      for (const change of snap.docChanges()) {
        const msgId = change.doc.id;
        const msg = change.doc.data();

        if (change.type === 'removed') {
          const existing = messagesDiv.querySelector(`[data-msg-id="${msgId}"]`);
          if (existing) existing.remove();
          continue;
        }

        // Skip / auto-delete expired disappearing messages
        if (msg.expiresAt && msg.expiresAt <= Date.now()) {
          const existing = messagesDiv.querySelector(`[data-msg-id="${msgId}"]`);
          if (existing) existing.remove();
          db.collection('chats').doc(chatId).collection('messages').doc(msgId).delete().catch(() => {});
          continue;
        }

        if (change.type === 'added') {
          const msgDate = msg.timestamp ? formatDate(msg.timestamp) : '';
          if (msgDate && msgDate !== lastDate) {
            lastDate = msgDate;
            const sep = document.createElement('div');
            sep.className = 'date-separator';
            sep.innerHTML = `<span>${msgDate}</span>`;
            messagesDiv.appendChild(sep);
          }
          const el = await buildMessageElement(chatId, msgId, msg, isGroup);
          messagesDiv.appendChild(el);
          scheduleExpiry(chatId, msgId, msg.expiresAt, el);

          // Walkie-Talkie auto-play for incoming live audio
          if (chatInitialLoadDone && walkieMode && msg.senderId !== currentUser.uid && msg.type === 'audio' && msg.audioData) {
            playRadioBeep('start');
            try {
              const player = new Audio(msg.audioData);
              player.play().catch(() => {
                const audioEl = el.querySelector('audio');
                if (audioEl) audioEl.play().catch(() => {});
              });
            } catch (_) {}
          }
        } else if (change.type === 'modified') {
          const existing = messagesDiv.querySelector(`[data-msg-id="${msgId}"]`);
          if (existing) {
            const el = await buildMessageElement(chatId, msgId, msg, isGroup);
            existing.replaceWith(el);
            scheduleExpiry(chatId, msgId, msg.expiresAt, el);
          }
        }
      }
      chatInitialLoadDone = true;
      updateReadReceipts();
      scrollToBottom();
      if (snap.docChanges().length > 0 && !document.hidden && messengerApp.classList.contains('active')) {
        db.collection('chats').doc(chatId).update({
          [`unread.${currentUser.uid}`]: 0,
          [`lastRead.${currentUser.uid}`]: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
    });
}

function scheduleExpiry(chatId, msgId, expiresAt, el) {
  if (!expiresAt) return;
  const msLeft = expiresAt - Date.now();
  if (msLeft <= 0) {
    el.remove();
    db.collection('chats').doc(chatId).collection('messages').doc(msgId).delete().catch(() => {});
    return;
  }
  setTimeout(() => {
    if (el.isConnected) el.remove();
    db.collection('chats').doc(chatId).collection('messages').doc(msgId).delete().catch(() => {});
  }, Math.min(msLeft, 2147483647));
}

function getPartnerMaxReadMs() {
  if (!currentChatData?.lastRead) return 0;
  let maxMs = 0;
  Object.entries(currentChatData.lastRead).forEach(([uid, ts]) => {
    if (uid !== currentUser.uid && ts?.toMillis) {
      maxMs = Math.max(maxMs, ts.toMillis());
    }
  });
  return maxMs;
}

function updateReadReceipts() {
  const maxRead = getPartnerMaxReadMs();
  messagesDiv.querySelectorAll('.message.sent .msg-receipt').forEach(el => {
    const msgMs = Number(el.dataset.ts || 0);
    if (msgMs > 0 && maxRead >= msgMs) {
      el.className = 'msg-receipt seen';
      el.innerHTML = '<i class="fas fa-check-double"></i>';
    } else {
      el.className = 'msg-receipt';
      el.innerHTML = '<i class="fas fa-check"></i>';
    }
  });
}

async function buildMessageElement(chatId, msgId, msg, isGroup) {
  const isSent = msg.senderId === currentUser.uid;
  const div = document.createElement('div');
  div.className = `message ${isSent ? 'sent' : 'received'}`;
  div.dataset.msgId = msgId;

  const plainText = msg.text ? await decryptText(msg.text, E2EE_KEY) : '';
  const senderDisplay = msg.senderName || currentChatData?.memberInfo?.[msg.senderId]?.displayName || 'Agent';

  const senderLabel = (isGroup && !isSent)
    ? `<span class="msg-sender">${escapeHtml(senderDisplay)}</span>`
    : '';

  let replyHtml = '';
  if (msg.replyTo) {
    replyHtml = `
      <div class="msg-reply-quote">
        <strong>${escapeHtml(msg.replyTo.senderName || 'Agent')}</strong>
        <span>${escapeHtml(msg.replyTo.snippet || '')}</span>
      </div>`;
  }

  let content = '';
  if (msg.type === 'image') {
    content = `<img class="msg-image" src="${msg.imageData}" alt="shared image" onclick="openLightbox(this.src)" />`;
    if (plainText) content += `<p style="margin-top:8px">${escapeHtml(plainText)}</p>`;
  } else if (msg.type === 'audio') {
    content = `<audio class="msg-audio" controls src="${msg.audioData}"></audio>`;
  } else {
    content = `<p>${escapeHtml(plainText)}${msg.edited ? '<span class="msg-edited">(edited)</span>' : ''}</p>`;
  }

  const reactions = msg.reactions || {};
  const reactionEntries = Object.entries(reactions).filter(([, users]) => Array.isArray(users) && users.length > 0);
  const reactionsHtml = reactionEntries.length
    ? `<div class="msg-reactions">${reactionEntries.map(([emoji, users]) => {
        const mine = users.includes(currentUser.uid) ? 'mine' : '';
        return `<button class="reaction-pill ${mine}" data-emoji="${emoji}">${emoji} ${users.length}</button>`;
      }).join('')}</div>`
    : '';

  const tsMs = msg.timestamp?.toMillis ? msg.timestamp.toMillis() : 0;
  const ttlBadge = msg.expiresAt ? `<span class="msg-ttl-badge"><i class="fas fa-hourglass-half"></i></span>` : '';
  const receiptHtml = isSent ? `<span class="msg-receipt" data-ts="${tsMs}"><i class="fas fa-check"></i></span>` : '';

  const editBtn = (isSent && msg.type === 'text') ? `<button class="msg-act-btn act-edit" title="Edit"><i class="fas fa-pen"></i></button>` : '';
  const delBtn = isSent ? `<button class="msg-act-btn danger act-del" title="Delete"><i class="fas fa-trash"></i></button>` : '';

  div.innerHTML = `
    ${senderLabel}
    <div class="message-bubble" data-action-toggle>${replyHtml}${content}</div>
    ${reactionsHtml}
    <div class="message-actions">
      ${['❤️','😂','👍','🔥','😮'].map(em => `<button class="msg-act-btn act-react" data-emoji="${em}">${em}</button>`).join('')}
      <button class="msg-act-btn act-reply" title="Reply"><i class="fas fa-reply"></i></button>
      ${msg.type === 'text' ? '<button class="msg-act-btn act-copy" title="Copy"><i class="fas fa-copy"></i></button>' : ''}
      <button class="msg-act-btn act-pin" title="Pin"><i class="fas fa-thumbtack"></i></button>
      <button class="msg-act-btn act-star" title="Star"><i class="fas fa-star"></i></button>
      <button class="msg-act-btn act-fwd" title="Forward"><i class="fas fa-share"></i></button>
      ${editBtn}
      ${delBtn}
    </div>
    <div class="msg-meta-row">
      ${ttlBadge}
      <span class="message-time">${formatTime(msg.timestamp)}</span>
      ${receiptHtml}
    </div>
  `;

  div.querySelector('[data-action-toggle]').addEventListener('click', e => {
    if (e.target.closest('.msg-reply-quote') && msg.replyTo?.id) {
      jumpToMessage(msg.replyTo.id);
      return;
    }
    if (e.target.tagName === 'IMG' || e.target.tagName === 'AUDIO') return;
    div.classList.toggle('show-actions');
  });

  // Swipe right to reply on touch devices
  let touchStartX = 0;
  div.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
  div.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (dx > 60) {
      const snip = msg.type === 'image' ? '📷 Image' : msg.type === 'audio' ? '🎤 Voice note' : plainText;
      setReplyTarget(msgId, senderDisplay, snip);
    }
  }, { passive: true });

  div.querySelectorAll('.act-react, .reaction-pill').forEach(btn => {
    btn.addEventListener('click', () => toggleReaction(chatId, msgId, btn.dataset.emoji, msg.reactions || {}));
  });

  const msgSnippet = msg.type === 'image' ? '📷 Image' : msg.type === 'audio' ? '🎤 Voice note' : plainText;

  div.querySelector('.act-reply')?.addEventListener('click', () => {
    setReplyTarget(msgId, senderDisplay, msgSnippet);
  });

  div.querySelector('.act-copy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      showToast('Copied to clipboard', 'success');
    } catch (_) {
      showToast('Copy failed', 'error');
    }
  });

  div.querySelector('.act-pin')?.addEventListener('click', async () => {
    await db.collection('chats').doc(chatId).update({
      pinnedMessage: { id: msgId, senderName: senderDisplay, snippet: msgSnippet.slice(0, 80) }
    });
    showToast('Message pinned', 'success');
  });

  div.querySelector('.act-star')?.addEventListener('click', () => {
    starMessage(msgId, senderDisplay, msgSnippet);
  });

  div.querySelector('.act-fwd')?.addEventListener('click', () => {
    openForwardModal(msg, plainText);
  });

  div.querySelector('.act-edit')?.addEventListener('click', async () => {
    const updated = prompt('Edit message:', plainText);
    if (updated === null || !updated.trim() || updated.trim() === plainText) return;
    const stored = await encryptText(updated.trim(), E2EE_KEY);
    await db.collection('chats').doc(chatId).collection('messages').doc(msgId).update({
      text: stored,
      edited: true
    });
  });

  div.querySelector('.act-del')?.addEventListener('click', async () => {
    if (!confirm('Delete this message for everyone?')) return;
    await db.collection('chats').doc(chatId).collection('messages').doc(msgId).delete();
  });

  return div;
}

async function toggleReaction(chatId, msgId, emoji, currentReactions) {
  const list = Array.isArray(currentReactions[emoji]) ? [...currentReactions[emoji]] : [];
  const idx = list.indexOf(currentUser.uid);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(currentUser.uid);
  await db.collection('chats').doc(chatId).collection('messages').doc(msgId).update({
    [`reactions.${emoji}`]: list
  });
}

function setReplyTarget(id, senderName, snippet) {
  replyingTo = { id, senderName, snippet: (snippet || '').slice(0, 60) };
  $('#replySender').textContent = senderName;
  $('#replySnippet').textContent = replyingTo.snippet;
  $('#replyPreview').classList.remove('hidden');
  messageInput.focus();
}

function clearReplyTarget() {
  replyingTo = null;
  $('#replyPreview').classList.add('hidden');
}

function scrollToBottom() {
  requestAnimationFrame(() => { messagesCont.scrollTop = messagesCont.scrollHeight; });
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

window.openLightbox = function(src) {
  lightboxImg.src = src;
  lightbox.classList.remove('hidden');
};

$('#closeLightbox').addEventListener('click', () => lightbox.classList.add('hidden'));
lightbox.addEventListener('click', e => { if (e.target === lightbox) lightbox.classList.add('hidden'); });

async function sendMessage(audioDataUrl = null) {
  const text = messageInput.value.trim();
  if (!text && !pendingImage && !audioDataUrl) return;
  if (!currentChatId) return;

  messageInput.value = '';
  messageInput.style.height = 'auto';

  const msgData = {
    senderId: currentUser.uid,
    senderName: currentUser.displayName,
    timestamp: firebase.firestore.FieldValue.serverTimestamp()
  };

  if (replyingTo) {
    msgData.replyTo = replyingTo;
    clearReplyTarget();
  }

  if (selectedTtlSec > 0) {
    msgData.expiresAt = Date.now() + selectedTtlSec * 1000;
  }

  const storedText = text ? await encryptText(text, E2EE_KEY) : '';

  if (audioDataUrl) {
    msgData.type = 'audio';
    msgData.audioData = audioDataUrl;
  } else if (pendingImage) {
    msgData.type = 'image';
    msgData.imageData = pendingImage.dataUrl;
    msgData.text = storedText;
    clearImagePreview();
  } else {
    msgData.type = 'text';
    msgData.text = storedText;
  }

  try {
    await db.collection('chats').doc(currentChatId).collection('messages').add(msgData);
    const previewPlain = E2EE_KEY ? '🔒 Encrypted message' : text;
    const lastMsg = msgData.type === 'audio'
      ? '🎤 Voice note'
      : msgData.type === 'image'
        ? (text ? `📷 ${previewPlain}` : '📷 Image')
        : previewPlain;
    const updateData = {
      lastMessage: currentChatData?.isGroup ? `${currentUser.displayName}: ${lastMsg}` : lastMsg,
      lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
      lastMessageSender: currentUser.uid,
      [`typing.${currentUser.uid}`]: false
    };
    const members = currentChatData?.members || (currentPartner ? [currentUser.uid, currentPartner.uid] : []);
    members.forEach(uid => {
      if (uid !== currentUser.uid) {
        updateData[`unread.${uid}`] = firebase.firestore.FieldValue.increment(1);
      }
    });
    await db.collection('chats').doc(currentChatId).update(updateData);
  } catch (err) {
    showToast('Failed to send message', 'error');
  }
}

sendBtn.addEventListener('click', () => sendMessage());
messageInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';
  if (currentChatId) {
    db.collection('chats').doc(currentChatId).update({ [`typing.${currentUser.uid}`]: true });
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      db.collection('chats').doc(currentChatId).update({ [`typing.${currentUser.uid}`]: false });
    }, 2000);
  }
});

// Image compression (< 1MB for Firestore)
imageInput.addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { showToast('Only image files allowed', 'error'); return; }

  showToast('Compressing image…', 'info');
  try {
    const compressed = await compressImage(file, 800, 0.6);
    pendingImage = compressed;
    previewImg.src = compressed.dataUrl;
    imagePreview.classList.remove('hidden');
    showToast('Image ready to send', 'success');
  } catch (err) {
    showToast('Failed to process image', 'error');
  }
  imageInput.value = '';
});

function compressImage(file, maxDim = 800, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
          else { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl, q = quality;
        do {
          dataUrl = canvas.toDataURL('image/jpeg', q);
          q -= 0.1;
        } while (dataUrl.length > 1_000_000 && q > 0.1);

        if (dataUrl.length > 1_048_576) {
          canvas.width = Math.round(width * 0.5);
          canvas.height = Math.round(height * 0.5);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.5);
        }
        resolve({ dataUrl });
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

$('#cancelImage').addEventListener('click', clearImagePreview);
function clearImagePreview() {
  pendingImage = null;
  previewImg.src = '';
  imagePreview.classList.add('hidden');
}

// New Chat Modal
$('#newChatBtn').addEventListener('click', () => {
  newChatModal.classList.remove('hidden');
  $('#findUsername').value = '';
  searchResult.innerHTML = '';
  setTimeout(() => $('#findUsername').focus(), 100);
});
$('#closeModal').addEventListener('click', () => newChatModal.classList.add('hidden'));
newChatModal.addEventListener('click', e => { if (e.target === newChatModal) newChatModal.classList.add('hidden'); });

$('#findUsername').addEventListener('input', debounce(async e => {
  const query = e.target.value.trim().toLowerCase();
  searchResult.innerHTML = '';
  if (query.length < 2) return;

  const snap = await db.collection('users')
    .where('username', '>=', query)
    .where('username', '<=', query + '\uf8ff')
    .limit(5).get();

  if (snap.empty) {
    searchResult.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center">No agents found</p>';
    return;
  }
  snap.forEach(doc => {
    const u = doc.data();
    if (u.uid === currentUser.uid) return;
    const div = document.createElement('div');
    div.className = 'search-result-item';
    div.innerHTML = `
      <div class="user-found">
        <div class="avatar">${getInitials(u.displayName)}</div>
        <div>
          <div style="font-weight:600;font-size:14px">${u.displayName}</div>
          <div style="font-size:12px;color:var(--text-muted)">@${u.username}</div>
        </div>
      </div>
      <button class="btn-sm">Connect</button>
    `;
    div.querySelector('.btn-sm').addEventListener('click', () => startChat(u));
    searchResult.appendChild(div);
  });
}, 300));

function debounce(fn, ms) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

// ──────────────────────────────────────────────
//  NEW PERSONAL GROUP MODAL
// ──────────────────────────────────────────────
const newGroupModal = $('#newGroupModal');
const groupSearchResult = $('#groupSearchResult');
const selectedGroupMembersEl = $('#selectedGroupMembers');

function renderGroupMemberChips() {
  selectedGroupMembersEl.innerHTML = '';
  groupDraftMembers.forEach(u => {
    const chip = document.createElement('span');
    chip.className = 'member-chip';
    chip.innerHTML = `${escapeHtml(u.displayName)} <button type="button">&times;</button>`;
    chip.querySelector('button').addEventListener('click', () => {
      groupDraftMembers = groupDraftMembers.filter(m => m.uid !== u.uid);
      renderGroupMemberChips();
    });
    selectedGroupMembersEl.appendChild(chip);
  });
}

$('#newGroupBtn').addEventListener('click', () => {
  groupDraftMembers = [];
  $('#groupNameInput').value = '';
  $('#groupFindUsername').value = '';
  groupSearchResult.innerHTML = '';
  renderGroupMemberChips();
  newGroupModal.classList.remove('hidden');
  setTimeout(() => $('#groupNameInput').focus(), 100);
});

$('#closeGroupModal').addEventListener('click', () => newGroupModal.classList.add('hidden'));
newGroupModal.addEventListener('click', e => { if (e.target === newGroupModal) newGroupModal.classList.add('hidden'); });

$('#groupFindUsername').addEventListener('input', debounce(async e => {
  const query = e.target.value.trim().toLowerCase();
  groupSearchResult.innerHTML = '';
  if (query.length < 2) return;

  const snap = await db.collection('users')
    .where('username', '>=', query)
    .where('username', '<=', query + '\uf8ff')
    .limit(5).get();

  if (snap.empty) {
    groupSearchResult.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center">No agents found</p>';
    return;
  }
  snap.forEach(doc => {
    const u = doc.data();
    if (u.uid === currentUser.uid || groupDraftMembers.some(m => m.uid === u.uid)) return;
    const div = document.createElement('div');
    div.className = 'search-result-item';
    div.innerHTML = `
      <div class="user-found">
        <div class="avatar">${getInitials(u.displayName)}</div>
        <div>
          <div style="font-weight:600;font-size:14px">${escapeHtml(u.displayName)}</div>
          <div style="font-size:12px;color:var(--text-muted)">@${escapeHtml(u.username)}</div>
        </div>
      </div>
      <button class="btn-sm" type="button">Add</button>
    `;
    div.querySelector('.btn-sm').addEventListener('click', () => {
      if (!groupDraftMembers.some(m => m.uid === u.uid)) {
        groupDraftMembers.push(u);
        renderGroupMemberChips();
        div.remove();
      }
    });
    groupSearchResult.appendChild(div);
  });
}, 300));

$('#createGroupBtn').addEventListener('click', async () => {
  const groupName = $('#groupNameInput').value.trim();
  if (!groupName) { showToast('Enter a group name', 'error'); return; }
  if (groupDraftMembers.length < 1) { showToast('Add at least 1 member', 'error'); return; }

  const members = [currentUser.uid, ...groupDraftMembers.map(m => m.uid)];
  const memberInfo = {
    [currentUser.uid]: { displayName: currentUser.displayName, username: currentUser.username }
  };
  const unread = { [currentUser.uid]: 0 };
  groupDraftMembers.forEach(m => {
    memberInfo[m.uid] = { displayName: m.displayName, username: m.username };
    unread[m.uid] = 0;
  });

  try {
    const groupData = {
      isGroup: true,
      groupName,
      createdBy: currentUser.uid,
      members,
      memberInfo,
      lastMessage: 'Group created',
      lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
      unread,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    const ref = await db.collection('chats').add(groupData);
    newGroupModal.classList.add('hidden');
    showToast(`Group "${groupName}" created`, 'success');
    openChat(ref.id, { id: ref.id, ...groupData });
  } catch (err) {
    showToast('Failed to create group', 'error');
  }
});

$('#searchUsers').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  $$('.chat-item').forEach(el => {
    const name = el.querySelector('.name')?.textContent.toLowerCase() || '';
    el.style.display = name.includes(q) ? '' : 'none';
  });
});

$('#clearChatBtn').addEventListener('click', async () => {
  if (!currentChatId) return;
  if (!confirm('Delete all messages in this channel? This cannot be undone.')) return;
  try {
    const batch = db.batch();
    const snap = await db.collection('chats').doc(currentChatId).collection('messages').get();
    snap.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    await db.collection('chats').doc(currentChatId).update({
      lastMessage: '',
      lastMessageTime: firebase.firestore.FieldValue.serverTimestamp()
    });
    messagesDiv.innerHTML = '';
    showToast('Channel cleared', 'success');
  } catch (err) {
    showToast('Failed to clear channel', 'error');
  }
});

$('#backBtn').addEventListener('click', () => {
  chatScreen.classList.remove('chat-open');
  activeChat.classList.add('hidden');
  emptyState.style.display = '';
  if (chatUnsubscribe) chatUnsubscribe();
  if (partnerUnsub) partnerUnsub();
  if (chatMetaUnsub) chatMetaUnsub();
  currentChatId = null;
  currentPartner = null;
  currentChatData = null;
});

// ──────────────────────────────────────────────
//  PWA INSTALL PROMPT (ANDROID / DESKTOP / iOS)
// ──────────────────────────────────────────────
let deferredInstallPrompt = null;
const installPwaBtn = $('#installPwaBtn');
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

if (isIos && !isStandalone && installPwaBtn) {
  installPwaBtn.classList.remove('hidden');
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!isStandalone && installPwaBtn) {
    installPwaBtn.classList.remove('hidden');
  }
});

if (installPwaBtn) {
  installPwaBtn.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        installPwaBtn.classList.add('hidden');
        showToast('Calendar app installed!', 'success');
      }
      deferredInstallPrompt = null;
    } else if (isIos) {
      showToast('Tap Share button, then "Add to Home Screen"', 'info');
    }
  });
}

window.addEventListener('appinstalled', () => {
  if (installPwaBtn) installPwaBtn.classList.add('hidden');
  deferredInstallPrompt = null;
});

// ──────────────────────────────────────────────
//  CUSTOMIZABLE PWA ICON & NAME PER USER
// ──────────────────────────────────────────────
const PWA_STORAGE_KEY = 'vile_pwa_branding';
const PWA_PRESETS = [
  { id: 'cal-blue',  name: 'My Calendar', bg: '#1a73e8', fg: '#ffffff', text: '18', sub: 'NOV' },
  { id: 'cal-dark',  name: 'Calendar',    bg: '#1f2937', fg: '#ffffff', text: '18', sub: 'NOV' },
  { id: 'notes',     name: 'Quick Notes', bg: '#f59e0b', fg: '#ffffff', text: '📝', sub: '' },
  { id: 'calc',      name: 'Calculator',  bg: '#10b981', fg: '#ffffff', text: '±×', sub: '' },
  { id: 'weather',   name: 'Weather',     bg: '#0ea5e9', fg: '#ffffff', text: '☀',  sub: '24°' },
  { id: 'clock',     name: 'Clock',       bg: '#6366f1', fg: '#ffffff', text: '🕒', sub: '' }
];

let draftPwaIcon192 = null;
let draftPwaIcon512 = null;
let dynamicManifestUrl = null;

function renderPresetIconDataUrl(preset, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Rounded background
  const r = size * 0.2;
  ctx.fillStyle = preset.bg;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(size - r, 0);
  ctx.quadraticCurveTo(size, 0, size, r);
  ctx.lineTo(size, size - r);
  ctx.quadraticCurveTo(size, size, size - r, size);
  ctx.lineTo(r, size);
  ctx.quadraticCurveTo(0, size, 0, size - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = preset.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (preset.sub) {
    ctx.font = `700 ${Math.round(size * 0.14)}px Inter, Arial, sans-serif`;
    ctx.fillText(preset.sub, size / 2, size * 0.26);
    ctx.font = `800 ${Math.round(size * 0.42)}px Inter, Arial, sans-serif`;
    ctx.fillText(preset.text, size / 2, size * 0.62);
  } else {
    ctx.font = `700 ${Math.round(size * 0.48)}px Inter, Arial, sans-serif`;
    ctx.fillText(preset.text, size / 2, size * 0.53);
  }
  return canvas.toDataURL('image/png');
}

function resizeImageToSquarePng(file, size) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function applyPwaBranding(branding) {
  const appName = branding?.name || 'My Calendar';
  const icon192 = branding?.icon192 || 'icons/icon-192.png';
  const icon512 = branding?.icon512 || 'icons/icon-512.png';

  document.title = appName;
  const calTitleEl = $('.cal-title');
  if (calTitleEl) calTitleEl.textContent = appName;
  const appleTitleMeta = $('meta[name="apple-mobile-web-app-title"]');
  if (appleTitleMeta) appleTitleMeta.setAttribute('content', appName);

  // Update favicon & Apple touch icons
  const fav = $('link[rel="icon"]');
  if (fav) fav.href = icon192;
  $$('link[rel="apple-touch-icon"]').forEach(link => {
    link.href = link.getAttribute('sizes') === '512x512' ? icon512 : icon192;
  });

  // Update dynamic manifest for PWA install
  const manifestObj = {
    name: appName,
    short_name: appName.slice(0, 12),
    description: 'Stay organized and never miss an event.',
    start_url: new URL('./index.html', window.location.href).href,
    scope: new URL('./', window.location.href).href,
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    orientation: 'portrait-primary',
    icons: [
      { src: new URL(icon192, window.location.href).href, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: new URL(icon512, window.location.href).href, sizes: '512x512', type: 'image/png', purpose: 'any' }
    ]
  };
  if (dynamicManifestUrl) URL.revokeObjectURL(dynamicManifestUrl);
  dynamicManifestUrl = URL.createObjectURL(
    new Blob([JSON.stringify(manifestObj)], { type: 'application/manifest+json' })
  );
  const manifestLink = $('link[rel="manifest"]');
  if (manifestLink) manifestLink.href = dynamicManifestUrl;
}

function loadSavedPwaBranding() {
  try {
    const raw = localStorage.getItem(PWA_STORAGE_KEY);
    if (raw) applyPwaBranding(JSON.parse(raw));
  } catch (_) {}
}
loadSavedPwaBranding();

// Modal UI
const pwaIconModal = $('#pwaIconModal');
const pwaPresetGrid = $('#pwaPresetGrid');
const pwaIconPreview = $('#pwaIconPreview');
const pwaNameInput = $('#pwaNameInput');

function initPwaPresetGrid() {
  if (!pwaPresetGrid) return;
  pwaPresetGrid.innerHTML = '';
  PWA_PRESETS.forEach(preset => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pwa-preset-btn';
    btn.title = preset.name;
    const thumb = renderPresetIconDataUrl(preset, 192);
    btn.innerHTML = `<img src="${thumb}" alt="${preset.name}" />`;
    btn.addEventListener('click', () => {
      $$('.pwa-preset-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      draftPwaIcon192 = thumb;
      draftPwaIcon512 = renderPresetIconDataUrl(preset, 512);
      pwaIconPreview.src = thumb;
      if (!pwaNameInput.value.trim() || PWA_PRESETS.some(p => p.name === pwaNameInput.value.trim())) {
        pwaNameInput.value = preset.name;
      }
    });
    pwaPresetGrid.appendChild(btn);
  });
}
initPwaPresetGrid();

$('#calSettingsBtn')?.addEventListener('click', () => {
  const saved = JSON.parse(localStorage.getItem(PWA_STORAGE_KEY) || '{}');
  draftPwaIcon192 = saved.icon192 || null;
  draftPwaIcon512 = saved.icon512 || null;
  pwaIconPreview.src = draftPwaIcon192 || 'icons/icon-192.png';
  pwaNameInput.value = saved.name || 'My Calendar';
  $$('.pwa-preset-btn').forEach(b => b.classList.remove('selected'));
  pwaIconModal.classList.remove('hidden');
});

$('#closePwaIconModal')?.addEventListener('click', () => pwaIconModal.classList.add('hidden'));
pwaIconModal?.addEventListener('click', e => {
  if (e.target === pwaIconModal) pwaIconModal.classList.add('hidden');
});

$('#customPwaIconInput')?.addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file || !file.type.startsWith('image/')) return;
  try {
    draftPwaIcon192 = await resizeImageToSquarePng(file, 192);
    draftPwaIcon512 = await resizeImageToSquarePng(file, 512);
    pwaIconPreview.src = draftPwaIcon192;
    $$('.pwa-preset-btn').forEach(b => b.classList.remove('selected'));
    showToast('Custom icon ready — click Apply Icon', 'info');
  } catch (_) {
    showToast('Could not load image', 'error');
  }
  e.target.value = '';
});

$('#resetPwaIconBtn')?.addEventListener('click', () => {
  localStorage.removeItem(PWA_STORAGE_KEY);
  draftPwaIcon192 = null;
  draftPwaIcon512 = null;
  pwaIconPreview.src = 'icons/icon-192.png';
  pwaNameInput.value = 'My Calendar';
  applyPwaBranding(null);
  pwaIconModal.classList.add('hidden');
  showToast('Reset to default Calendar icon', 'success');
});

$('#savePwaIconBtn')?.addEventListener('click', () => {
  const name = pwaNameInput.value.trim() || 'My Calendar';
  const branding = {
    name,
    icon192: draftPwaIcon192 || 'icons/icon-192.png',
    icon512: draftPwaIcon512 || 'icons/icon-512.png'
  };
  localStorage.setItem(PWA_STORAGE_KEY, JSON.stringify(branding));
  applyPwaBranding(branding);
  pwaIconModal.classList.add('hidden');
  showToast('App icon & name updated!', 'success');
});

// ──────────────────────────────────────────────
//  DISGUISED CALENDAR NOTIFICATIONS
// ──────────────────────────────────────────────
const NOTIF_STORAGE_KEY = 'vile_disguised_notifs';
const CALENDAR_ALERT_MESSAGES = [
  'Reminder: You have a scheduled event today.',
  'Calendar Alert: New date added to your schedule.',
  'Upcoming: Appointment starts in 15 minutes.',
  'Schedule Update: You have a new calendar reminder.',
  'Reminder: Check your upcoming date on My Calendar.'
];

const notifToggleBtn = $('#notifToggleBtn');

function updateNotifBtnUI() {
  if (!notifToggleBtn) return;
  if (('Notification' in window) && Notification.permission === 'granted' && localStorage.getItem(NOTIF_STORAGE_KEY) === null) {
    localStorage.setItem(NOTIF_STORAGE_KEY, 'on');
  }
  const enabled = localStorage.getItem(NOTIF_STORAGE_KEY) === 'on' && ('Notification' in window) && Notification.permission === 'granted';
  notifToggleBtn.style.color = enabled ? 'var(--success)' : '';
  notifToggleBtn.title = enabled ? 'Disguised Calendar Alerts: ON' : 'Enable Disguised Calendar Alerts';
}
updateNotifBtnUI();

async function sendDisguisedCalendarNotification(isTest = false, isWalkie = false) {
  const saved = JSON.parse(localStorage.getItem(PWA_STORAGE_KEY) || '{}');
  const title = saved.name || 'My Calendar';
  const icon = saved.icon192 || 'icons/icon-192.png';
  const body = isWalkie
    ? 'Reminder: Urgent calendar event starting now.'
    : CALENDAR_ALERT_MESSAGES[Math.floor(Math.random() * CALENDAR_ALERT_MESSAGES.length)];
  const tag = 'cal-reminder-' + Date.now();

  // Show subtle in-app disguised toast when not viewing that chat
  if (!isTest) showToast(`${title}: ${body}`, 'info');

  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (!isTest && localStorage.getItem(NOTIF_STORAGE_KEY) === 'off') return;

  // Try direct Notification first (most reliable on Desktop), then SW showNotification (required on Android)
  try {
    const n = new Notification(title, { body, icon, tag });
    n.onclick = () => { window.focus(); n.close(); };
    return;
  } catch (_) {}

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        const opts = { body, icon, tag, renotify: true };
        if (!icon.startsWith('data:')) opts.badge = icon;
        await reg.showNotification(title, opts);
      }
    }
  } catch (_) {}
}

notifToggleBtn?.addEventListener('click', async () => {
  if (!('Notification' in window)) {
    showToast('Notifications not supported on this browser', 'error');
    return;
  }

  if (Notification.permission === 'denied') {
    showToast('Notifications blocked in browser settings', 'error');
    return;
  }

  if (Notification.permission !== 'granted') {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      showToast('Notification permission denied', 'error');
      updateNotifBtnUI();
      return;
    }
  }

  const currentlyOn = localStorage.getItem(NOTIF_STORAGE_KEY) === 'on';
  if (currentlyOn) {
    localStorage.setItem(NOTIF_STORAGE_KEY, 'off');
    showToast('Disguised alerts turned off', 'info');
  } else {
    localStorage.setItem(NOTIF_STORAGE_KEY, 'on');
    showToast('Disguised calendar alerts enabled!', 'success');
    sendDisguisedCalendarNotification(true);
  }
  updateNotifBtnUI();
});

// ──────────────────────────────────────────────
//  PANIC LOCK (BUTTON + ESC x2 + PHONE SHAKE)
// ──────────────────────────────────────────────
$('#panicLockBtn')?.addEventListener('click', panicLock);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && messengerApp.classList.contains('active')) {
    const now = Date.now();
    if (now - lastEscTime < 500) {
      panicLock();
    }
    lastEscTime = now;
  }
});

let lastShake = 0;
window.addEventListener('devicemotion', e => {
  if (!messengerApp.classList.contains('active')) return;
  const acc = e.accelerationIncludingGravity;
  if (!acc) return;
  const total = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
  if (total > 42 && Date.now() - lastShake > 1500) {
    lastShake = Date.now();
    panicLock();
  }
});

// ──────────────────────────────────────────────
//  REPLY, DISAPPEARING TIMER & VOICE NOTES
// ──────────────────────────────────────────────
$('#cancelReply')?.addEventListener('click', clearReplyTarget);

const TTL_OPTIONS = [
  { sec: 0,    label: '',   title: 'Disappearing Timer: Off' },
  { sec: 10,   label: '10s', title: 'Disappearing Timer: 10 seconds' },
  { sec: 60,   label: '1m',  title: 'Disappearing Timer: 1 minute' },
  { sec: 3600, label: '1h',  title: 'Disappearing Timer: 1 hour' }
];
let ttlIdx = 0;
const ttlBtn = $('#ttlBtn');
const ttlLabel = $('#ttlLabel');

ttlBtn?.addEventListener('click', () => {
  ttlIdx = (ttlIdx + 1) % TTL_OPTIONS.length;
  const opt = TTL_OPTIONS[ttlIdx];
  selectedTtlSec = opt.sec;
  ttlLabel.textContent = opt.label;
  ttlBtn.title = opt.title;
  ttlBtn.classList.toggle('active', opt.sec > 0);
  showToast(opt.title, 'info');
});

const micBtn = $('#micBtn');
micBtn?.addEventListener('click', async () => {
  if (!currentChatId) return;
  if (isRecording && mediaRecorder) {
    mediaRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('Voice recording not supported here', 'error');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      isRecording = false;
      micBtn.classList.remove('recording');
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      if (blob.size > 900_000) {
        showToast('Voice note too long (keep under ~30s)', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => sendMessage(reader.result);
      reader.readAsDataURL(blob);
    };
    mediaRecorder.start();
    isRecording = true;
    micBtn.classList.add('recording');
    showToast('Recording… tap mic again to send', 'info');
    setTimeout(() => { if (isRecording && mediaRecorder?.state === 'recording') mediaRecorder.stop(); }, 30000);
  } catch (_) {
    showToast('Microphone permission denied', 'error');
  }
});

// ──────────────────────────────────────────────
//  STEALTH & SECURITY SETTINGS MODAL
// ──────────────────────────────────────────────
const vileSettingsModal = $('#vileSettingsModal');

$('#vileSettingsBtn')?.addEventListener('click', () => {
  const s = getSecuritySettings();
  $('#settingSecretDate').value = s.secretDate;
  $('#settingAccessPin').value  = s.accessPin;
  $('#settingDecoyPin').value   = s.decoyPin;
  $('#settingE2eeKey').value    = s.e2eeKey;
  $('#settingTheme').value      = s.theme;
  $('#settingAutoLock').value   = String(s.autoLock || 0);
  $('#settingSoundEnabled').checked = s.soundOn;
  $('#settingBlurOnBlur').checked   = s.blurOnBlur;
  $('#settingLockOnHide').checked   = s.lockOnHide;
  $('#settingWipeOnFail').checked   = s.wipeOnFail;
  $('#settingBlockCopy').checked    = s.blockCopy;
  vileSettingsModal.classList.remove('hidden');
});

$('#closeVileSettings')?.addEventListener('click', () => vileSettingsModal.classList.add('hidden'));
vileSettingsModal?.addEventListener('click', e => {
  if (e.target === vileSettingsModal) vileSettingsModal.classList.add('hidden');
});

$('#saveVileSettingsBtn')?.addEventListener('click', () => {
  const secretDate = $('#settingSecretDate').value || '2026-11-18';
  const accessPin  = $('#settingAccessPin').value.trim();
  const decoyPin   = $('#settingDecoyPin').value.trim();
  const e2eeKey    = $('#settingE2eeKey').value;
  const theme      = $('#settingTheme').value || 'purple';
  const autoLock   = Number($('#settingAutoLock').value || 0);
  const soundOn    = $('#settingSoundEnabled').checked;
  const blurOnBlur = $('#settingBlurOnBlur').checked;
  const lockOnHide = $('#settingLockOnHide').checked;
  const wipeOnFail = $('#settingWipeOnFail').checked;
  const blockCopy  = $('#settingBlockCopy').checked;

  if (!/^\d{6}$/.test(accessPin)) {
    showToast('Access PIN must be 6 digits', 'error');
    return;
  }
  if (decoyPin && !/^\d{6}$/.test(decoyPin)) {
    showToast('Decoy PIN must be 6 digits (or empty)', 'error');
    return;
  }
  if (decoyPin && decoyPin === accessPin) {
    showToast('Decoy PIN must differ from Access PIN', 'error');
    return;
  }

  localStorage.setItem(SECURITY_STORAGE_KEY, JSON.stringify({
    secretDate, accessPin, decoyPin, e2eeKey, soundOn, theme, autoLock,
    blurOnBlur, lockOnHide, wipeOnFail, blockCopy
  }));
  reloadSecuritySettings();
  resetAutoLockTimer();
  vileSettingsModal.classList.add('hidden');
  showToast('Security settings saved!', 'success');
  if (currentChatId && currentPartner) openChat(currentChatId, currentPartner);
  else if (currentChatId && currentChatData) openChat(currentChatId, { id: currentChatId, ...currentChatData });
});

// ──────────────────────────────────────────────
//  JUMP, PINNED BANNER, IN-CHAT SEARCH, FORWARD, STAR, AUTO-LOCK
// ──────────────────────────────────────────────
function jumpToMessage(msgId) {
  const el = messagesDiv.querySelector(`[data-msg-id="${msgId}"]`);
  if (!el) { showToast('Original message not in view', 'info'); return; }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('msg-highlight');
  setTimeout(() => el.classList.remove('msg-highlight'), 1800);
}

function renderPinnedBanner(pinned) {
  const banner = $('#pinnedBanner');
  if (!banner) return;
  if (!pinned || !pinned.snippet) {
    banner.classList.add('hidden');
    return;
  }
  $('#pinnedBannerText').textContent = `${pinned.senderName || 'Agent'}: ${pinned.snippet}`;
  banner.classList.remove('hidden');
  banner.onclick = e => {
    if (e.target.closest('#unpinBtn')) return;
    jumpToMessage(pinned.id);
  };
}

$('#unpinBtn')?.addEventListener('click', async e => {
  e.stopPropagation();
  if (!currentChatId) return;
  await db.collection('chats').doc(currentChatId).update({ pinnedMessage: null });
  showToast('Unpinned', 'info');
});

// In-chat search
$('#chatSearchBtn')?.addEventListener('click', () => {
  const bar = $('#chatSearchBar');
  bar.classList.toggle('hidden');
  if (!bar.classList.contains('hidden')) $('#chatSearchInput').focus();
  else {
    $('#chatSearchInput').value = '';
    $('#chatSearchCount').textContent = '';
    messagesDiv.querySelectorAll('.message').forEach(m => m.style.display = '');
  }
});

$('#closeChatSearch')?.addEventListener('click', () => {
  $('#chatSearchBar').classList.add('hidden');
  $('#chatSearchInput').value = '';
  $('#chatSearchCount').textContent = '';
  messagesDiv.querySelectorAll('.message').forEach(m => m.style.display = '');
});

$('#chatSearchInput')?.addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  let matches = 0;
  messagesDiv.querySelectorAll('.message').forEach(m => {
    const txt = m.querySelector('.message-bubble')?.textContent.toLowerCase() || '';
    const hit = !q || txt.includes(q);
    m.style.display = hit ? '' : 'none';
    if (q && hit) matches++;
  });
  $('#chatSearchCount').textContent = q ? `${matches} found` : '';
});

// Starred messages
function getStarredMessages() {
  try { return JSON.parse(localStorage.getItem(STARRED_STORAGE_KEY) || '[]'); }
  catch (_) { return []; }
}

function starMessage(id, senderName, snippet) {
  const list = getStarredMessages();
  if (list.some(item => item.id === id)) {
    showToast('Already starred', 'info');
    return;
  }
  list.unshift({ id, senderName, snippet, savedAt: Date.now() });
  localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
  showToast('Message starred ⭐', 'success');
}

$('#starredBtn')?.addEventListener('click', () => {
  const list = getStarredMessages();
  const ul = $('#starredList');
  ul.innerHTML = '';
  if (!list.length) {
    ul.innerHTML = '<li style="color:var(--text-muted);font-size:13px;text-align:center;padding:16px">No starred messages yet</li>';
  } else {
    list.forEach(item => {
      const li = document.createElement('li');
      li.className = 'starred-item';
      li.innerHTML = `
        <div class="starred-item-head">
          <strong>${escapeHtml(item.senderName)}</strong>
          <button class="msg-act-btn danger" title="Remove"><i class="fas fa-trash"></i></button>
        </div>
        <div class="starred-item-body">${escapeHtml(item.snippet)}</div>
      `;
      li.querySelector('button').addEventListener('click', () => {
        const next = getStarredMessages().filter(x => x.id !== item.id);
        localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(next));
        li.remove();
      });
      ul.appendChild(li);
    });
  }
  $('#starredModal').classList.remove('hidden');
});

$('#closeStarredModal')?.addEventListener('click', () => $('#starredModal').classList.add('hidden'));
$('#starredModal')?.addEventListener('click', e => { if (e.target === $('#starredModal')) $('#starredModal').classList.add('hidden'); });

// Forward message
let forwardPayload = null;
async function openForwardModal(msg, plainText) {
  if (!currentUser) return;
  forwardPayload = { msg, plainText };
  const ul = $('#forwardChatList');
  ul.innerHTML = '<li style="color:var(--text-muted);font-size:13px;text-align:center">Loading chats…</li>';
  $('#forwardModal').classList.remove('hidden');

  const snap = await db.collection('chats').where('members', 'array-contains', currentUser.uid).get();
  ul.innerHTML = '';
  snap.forEach(doc => {
    const c = doc.data();
    const isGroup = !!c.isGroup;
    const pid = isGroup ? null : c.members.find(m => m !== currentUser.uid);
    const title = isGroup ? (c.groupName || 'Personal Group') : (c.memberInfo?.[pid]?.displayName || 'Agent');
    const li = document.createElement('li');
    li.className = 'forward-item';
    li.innerHTML = `<span>${escapeHtml(title)}</span><button class="btn-sm">Send</button>`;
    li.querySelector('button').addEventListener('click', async () => {
      const fwdData = {
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        type: msg.type || 'text'
      };
      if (msg.type === 'image') {
        fwdData.imageData = msg.imageData;
        fwdData.text = plainText ? await encryptText(plainText, E2EE_KEY) : '';
      } else if (msg.type === 'audio') {
        fwdData.audioData = msg.audioData;
      } else {
        fwdData.text = await encryptText(plainText, E2EE_KEY);
      }
      await db.collection('chats').doc(doc.id).collection('messages').add(fwdData);
      const preview = msg.type === 'image' ? '📷 Image' : msg.type === 'audio' ? '🎤 Voice note' : (E2EE_KEY ? '🔒 Encrypted message' : plainText);
      const upd = {
        lastMessage: isGroup ? `${currentUser.displayName}: ${preview}` : preview,
        lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
        lastMessageSender: currentUser.uid
      };
      (c.members || []).forEach(uid => {
        if (uid !== currentUser.uid) upd[`unread.${uid}`] = firebase.firestore.FieldValue.increment(1);
      });
      await db.collection('chats').doc(doc.id).update(upd);
      $('#forwardModal').classList.add('hidden');
      showToast(`Forwarded to ${title}`, 'success');
    });
    ul.appendChild(li);
  });
}

$('#closeForwardModal')?.addEventListener('click', () => $('#forwardModal').classList.add('hidden'));
$('#forwardModal')?.addEventListener('click', e => { if (e.target === $('#forwardModal')) $('#forwardModal').classList.add('hidden'); });

// Auto-lock on idle
let idleTimer = null;
function resetAutoLockTimer() {
  clearTimeout(idleTimer);
  if (!AUTO_LOCK_SEC || !messengerApp.classList.contains('active')) return;
  idleTimer = setTimeout(() => {
    if (messengerApp.classList.contains('active')) panicLock();
  }, AUTO_LOCK_SEC * 1000);
}
['mousemove', 'keydown', 'touchstart', 'click'].forEach(evt => {
  document.addEventListener(evt, resetAutoLockTimer, { passive: true });
});

// ──────────────────────────────────────────────
//  PRIVACY SHIELD, LOCK ON HIDE & ANTI-COPY
// ──────────────────────────────────────────────
const privacyShield = $('#privacyShield');
function showPrivacyBlur(show) {
  if (!BLUR_ON_BLUR || !messengerApp.classList.contains('active')) {
    messengerApp.classList.remove('blurred');
    privacyShield?.classList.add('hidden');
    return;
  }
  messengerApp.classList.toggle('blurred', show);
  privacyShield?.classList.toggle('hidden', !show);
}

window.addEventListener('blur', () => showPrivacyBlur(true));
window.addEventListener('focus', () => showPrivacyBlur(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (LOCK_ON_HIDE && messengerApp.classList.contains('active')) panicLock();
    else showPrivacyBlur(true);
  } else {
    showPrivacyBlur(false);
  }
});

messengerApp.addEventListener('contextmenu', e => {
  if (BLOCK_COPY) e.preventDefault();
});
document.addEventListener('keyup', e => {
  if (e.key === 'PrintScreen' && messengerApp.classList.contains('active')) {
    showToast('Screenshot detected — stay discreet', 'error');
  }
});

// ──────────────────────────────────────────────
//  WALKIE-TALKIE (PUSH-TO-TALK)
// ──────────────────────────────────────────────
const walkieToggleBtn = $('#walkieToggleBtn');
const walkieBar       = $('#walkieBar');
const walkieLed       = $('#walkieLed');
const walkieStatus    = $('#walkieStatus');
const pttBtn          = $('#pttBtn');
let pttRecorder       = null;
let pttChunks         = [];
let pttStream         = null;
let pttActive         = false;

function playRadioBeep(type = 'start') {
  try {
    const ctx = getUnlockedAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(type === 'start' ? 1200 : 880, ctx.currentTime);
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch (_) {}
}

walkieToggleBtn?.addEventListener('click', () => {
  walkieMode = !walkieMode;
  walkieBar?.classList.toggle('hidden', !walkieMode);
  walkieToggleBtn.style.color = walkieMode ? 'var(--neon-green)' : '';
  showToast(walkieMode ? 'Walkie-Talkie ON (auto-plays incoming audio)' : 'Walkie-Talkie OFF', 'info');
});

async function startPtt() {
  if (pttActive || !currentChatId || !walkieMode) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('Microphone not supported', 'error');
    return;
  }
  try {
    pttStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    pttChunks = [];
    pttRecorder = new MediaRecorder(pttStream);
    pttRecorder.ondataavailable = e => { if (e.data.size > 0) pttChunks.push(e.data); };
    pttRecorder.onstop = () => {
      pttStream?.getTracks().forEach(t => t.stop());
      pttStream = null;
      const blob = new Blob(pttChunks, { type: pttRecorder.mimeType || 'audio/webm' });
      if (blob.size < 800 || blob.size > 900_000) return;
      const reader = new FileReader();
      reader.onload = async () => {
        if (!currentChatId || !currentUser) return;
        const msgData = {
          senderId: currentUser.uid,
          senderName: currentUser.displayName,
          timestamp: firebase.firestore.FieldValue.serverTimestamp(),
          type: 'audio',
          audioData: reader.result,
          isWalkie: true
        };
        if (selectedTtlSec > 0) msgData.expiresAt = Date.now() + selectedTtlSec * 1000;
        await db.collection('chats').doc(currentChatId).collection('messages').add(msgData);
        const upd = {
          lastMessage: currentChatData?.isGroup ? `${currentUser.displayName}: 📻 Walkie-Talkie` : '📻 Walkie-Talkie',
          lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
          lastMessageSender: currentUser.uid
        };
        (currentChatData?.members || (currentPartner ? [currentUser.uid, currentPartner.uid] : [])).forEach(uid => {
          if (uid !== currentUser.uid) upd[`unread.${uid}`] = firebase.firestore.FieldValue.increment(1);
        });
        await db.collection('chats').doc(currentChatId).update(upd);
      };
      reader.readAsDataURL(blob);
    };
    pttActive = true;
    pttBtn?.classList.add('transmitting');
    walkieLed?.classList.add('tx');
    if (walkieStatus) walkieStatus.textContent = 'Transmitting live…';
    playRadioBeep('start');
    pttRecorder.start();
  } catch (_) {
    showToast('Microphone permission denied', 'error');
  }
}

function stopPtt() {
  if (!pttActive) return;
  pttActive = false;
  pttBtn?.classList.remove('transmitting');
  walkieLed?.classList.remove('tx');
  if (walkieStatus) walkieStatus.textContent = 'Hold button or Space to talk';
  playRadioBeep('end');
  if (pttRecorder && pttRecorder.state === 'recording') {
    pttRecorder.stop();
  }
}

pttBtn?.addEventListener('mousedown', startPtt);
pttBtn?.addEventListener('touchstart', e => { e.preventDefault(); startPtt(); }, { passive: false });
window.addEventListener('mouseup', stopPtt);
window.addEventListener('touchend', stopPtt);
window.addEventListener('touchcancel', stopPtt);

document.addEventListener('keydown', e => {
  if (e.code === 'Space' && walkieMode && currentChatId && !e.repeat) {
    const tag = document.activeElement?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
      e.preventDefault();
      startPtt();
    }
  }
});
document.addEventListener('keyup', e => {
  if (e.code === 'Space' && pttActive) {
    e.preventDefault();
    stopPtt();
  }
});
