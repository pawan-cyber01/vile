/* ═══════════════════════════════════════════════════════
   VILE · SECRET MESSENGER — APPLICATION
   ═══════════════════════════════════════════════════════ */

// ──────────────────────────────────────────────
//  🔥 FIREBASE CONFIG — Replace with YOUR keys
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
let currentUser     = null;   // { uid, username, displayName }
let currentChatId   = null;
let currentPartner  = null;   // { uid, username, displayName }
let chatUnsubscribe = null;
let typingTimeout   = null;
let pendingImage    = null;   // { dataUrl, blob }

// ──────────────────────────────────────────────
//  DOM REFS
// ──────────────────────────────────────────────
const $  = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const authScreen      = $('#authScreen');
const chatScreen      = $('#chatScreen');
const loginForm       = $('#loginForm');
const signupForm      = $('#signupForm');
const authError       = $('#authError');
const chatList        = $('#chatList');
const onlineUsers     = $('#onlineUsers');
const messagesDiv     = $('#messages');
const messagesCont    = $('#messagesContainer');
const messageInput    = $('#messageInput');
const sendBtn         = $('#sendBtn');
const emptyState      = $('#emptyState');
const activeChat      = $('#activeChat');
const chatPartnerName = $('#chatPartnerName');
const chatPartnerStatus = $('#chatPartnerStatus');
const chatAvatar      = $('#chatAvatar');
const imageInput      = $('#imageInput');
const imagePreview    = $('#imagePreview');
const previewImg      = $('#previewImg');
const lightbox        = $('#lightbox');
const lightboxImg     = $('#lightboxImg');
const newChatModal    = $('#newChatModal');
const searchResult    = $('#searchResult');
const myAvatar        = $('#myAvatar');
const myDisplayName   = $('#myDisplayName');

// ──────────────────────────────────────────────
//  PARTICLES BACKGROUND
// ──────────────────────────────────────────────
(function initParticles() {
  const canvas = $('#particles');
  const ctx = canvas.getContext('2d');
  let particles = [];
  const COUNT = 60;

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  for (let i = 0; i < COUNT; i++) {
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
      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(124, 58, 237, ${p.a})`;
      ctx.fill();
    });

    // Lines between close particles
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(124, 58, 237, ${0.08 * (1 - dist/120)})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(draw);
  }
  draw();
})();

// ──────────────────────────────────────────────
//  UTILITY HELPERS
// ──────────────────────────────────────────────
function showToast(msg, type='info') {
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

function switchScreen(show) {
  authScreen.classList.remove('active');
  chatScreen.classList.remove('active');
  show.classList.add('active');
}

// ──────────────────────────────────────────────
//  AUTH: SIGNUP & LOGIN
// ──────────────────────────────────────────────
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

// Toggle password visibility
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

  if (password !== confirm) {
    authError.textContent = 'Passwords do not match';
    return;
  }
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    authError.textContent = 'Username: 3-20 chars, letters/numbers/underscore only';
    return;
  }

  const btn = signupForm.querySelector('.btn-primary');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';

  try {
    // Check if username is taken
    const snap = await db.collection('usernames').doc(username).get();
    if (snap.exists) {
      authError.textContent = 'Username already taken';
      btn.disabled = false;
      btn.innerHTML = '<span>Initialize Identity</span><i class="fas fa-fingerprint"></i>';
      return;
    }

    // Create Firebase Auth user (email = username@vile.secret)
    const fakeEmail = `${username}@vile.secret`;
    const cred = await auth.createUserWithEmailAndPassword(fakeEmail, password);

    // Save user profile
    const batch = db.batch();
    batch.set(db.collection('users').doc(cred.user.uid), {
      uid: cred.user.uid,
      username,
      displayName,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      online: true
    });
    batch.set(db.collection('usernames').doc(username), {
      uid: cred.user.uid
    });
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
    const fakeEmail = `${username}@vile.secret`;
    await auth.signInWithEmailAndPassword(fakeEmail, password);
    showToast('Access granted. Welcome back.', 'success');
  } catch (err) {
    authError.textContent = 'Invalid credentials. Access denied.';
    btn.disabled = false;
    btn.innerHTML = '<span>Access Terminal</span><i class="fas fa-arrow-right"></i>';
  }
});

// Logout
$('#logoutBtn').addEventListener('click', async () => {
  if (currentUser) {
    await db.collection('users').doc(currentUser.uid).update({ online: false });
  }
  await auth.signOut();
});

// Auth state listener
auth.onAuthStateChanged(async user => {
  if (user) {
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists) {
      currentUser = { uid: user.uid, ...doc.data() };
      await db.collection('users').doc(user.uid).update({ online: true });
      myAvatar.textContent = getInitials(currentUser.displayName);
      myDisplayName.textContent = currentUser.displayName;
      switchScreen(chatScreen);
      loadConversations();
      listenOnlineUsers();
      listenForPresence();
    }
  } else {
    currentUser = null;
    currentChatId = null;
    currentPartner = null;
    switchScreen(authScreen);
    loginForm.classList.add('active');
    signupForm.classList.remove('active');
    authError.textContent = '';
    // Reset form buttons
    loginForm.querySelector('.btn-primary').disabled = false;
    loginForm.querySelector('.btn-primary').innerHTML = '<span>Access Terminal</span><i class="fas fa-arrow-right"></i>';
    signupForm.querySelector('.btn-primary').disabled = false;
    signupForm.querySelector('.btn-primary').innerHTML = '<span>Initialize Identity</span><i class="fas fa-fingerprint"></i>';
  }
});

// Online presence on close
window.addEventListener('beforeunload', () => {
  if (currentUser) {
    navigator.sendBeacon && db.collection('users').doc(currentUser.uid).update({ online: false });
  }
});

// ──────────────────────────────────────────────
//  PRESENCE
// ──────────────────────────────────────────────
function listenForPresence() {
  // Heartbeat every 60s
  setInterval(() => {
    if (currentUser) {
      db.collection('users').doc(currentUser.uid).update({
        online: true,
        lastSeen: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  }, 60000);
}

// ──────────────────────────────────────────────
//  ONLINE USERS
// ──────────────────────────────────────────────
function listenOnlineUsers() {
  db.collection('users').where('online', '==', true)
    .onSnapshot(snap => {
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

// ──────────────────────────────────────────────
//  CONVERSATIONS
// ──────────────────────────────────────────────
function loadConversations() {
  db.collection('chats')
    .where('members', 'array-contains', currentUser.uid)
    .orderBy('lastMessageTime', 'desc')
    .onSnapshot(snap => {
      chatList.innerHTML = '';
      snap.forEach(doc => {
        const chat = doc.data();
        const partnerId = chat.members.find(m => m !== currentUser.uid);
        const partnerInfo = chat.memberInfo?.[partnerId];

        const li = document.createElement('li');
        li.className = 'chat-item' + (currentChatId === doc.id ? ' active' : '');
        li.dataset.chatId = doc.id;
        li.dataset.partnerId = partnerId;

        const name = partnerInfo?.displayName || 'Unknown';
        const lastMsg = chat.lastMessage || 'No messages yet';
        const time = chat.lastMessageTime ? formatTime(chat.lastMessageTime) : '';
        const unread = chat.unread?.[currentUser.uid] || 0;

        li.innerHTML = `
          <div class="avatar">
            ${getInitials(name)}
          </div>
          <div class="chat-item-info">
            <div class="name">${name}</div>
            <div class="last-msg">${lastMsg.length > 40 ? lastMsg.slice(0, 40) + '…' : lastMsg}</div>
          </div>
          <div class="chat-item-meta">
            <span class="time">${time}</span>
            ${unread > 0 ? `<span class="unread-badge">${unread}</span>` : ''}
          </div>
        `;

        li.addEventListener('click', async () => {
          const pDoc = await db.collection('users').doc(partnerId).get();
          if (pDoc.exists) openChat(doc.id, pDoc.data());
        });
        chatList.appendChild(li);
      });
    });
}

// ──────────────────────────────────────────────
//  START / OPEN CHAT
// ──────────────────────────────────────────────
async function startChat(partner) {
  const chatId = getChatId(currentUser.uid, partner.uid);
  const chatRef = db.collection('chats').doc(chatId);
  const doc = await chatRef.get();

  if (!doc.exists) {
    await chatRef.set({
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

function openChat(chatId, partner) {
  if (chatUnsubscribe) chatUnsubscribe();

  currentChatId  = chatId;
  currentPartner = partner;

  chatPartnerName.textContent = partner.displayName;
  chatAvatar.textContent = getInitials(partner.displayName);

  emptyState.style.display = 'none';
  activeChat.classList.remove('hidden');
  chatScreen.classList.add('chat-open');

  // Mark as read
  db.collection('chats').doc(chatId).update({
    [`unread.${currentUser.uid}`]: 0
  });

  // Update active state
  $$('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.chatId === chatId));

  // Listen partner online status
  db.collection('users').doc(partner.uid).onSnapshot(doc => {
    if (doc.exists) {
      const isOnline = doc.data().online;
      chatPartnerStatus.textContent = isOnline ? 'online' : 'offline';
      chatPartnerStatus.className = 'status-text ' + (isOnline ? 'online' : 'offline');
    }
  });

  // Listen for typing
  db.collection('chats').doc(chatId).onSnapshot(doc => {
    if (doc.exists) {
      const data = doc.data();
      const partnerTyping = data.typing?.[partner.uid];
      if (partnerTyping) {
        chatPartnerStatus.textContent = 'typing…';
        chatPartnerStatus.className = 'status-text typing';
      }
    }
  });

  // Load messages
  messagesDiv.innerHTML = '';
  let lastDate = '';
  chatUnsubscribe = db.collection('chats').doc(chatId)
    .collection('messages')
    .orderBy('timestamp', 'asc')
    .onSnapshot(snap => {
      snap.docChanges().forEach(change => {
        if (change.type === 'added') {
          const msg = change.doc.data();
          const msgDate = msg.timestamp ? formatDate(msg.timestamp) : '';

          if (msgDate && msgDate !== lastDate) {
            lastDate = msgDate;
            const sep = document.createElement('div');
            sep.className = 'date-separator';
            sep.innerHTML = `<span>${msgDate}</span>`;
            messagesDiv.appendChild(sep);
          }

          const isSent = msg.senderId === currentUser.uid;
          const div = document.createElement('div');
          div.className = `message ${isSent ? 'sent' : 'received'}`;

          let content = '';
          if (msg.type === 'image') {
            content = `<img class="msg-image" src="${msg.imageData}" alt="shared image" onclick="openLightbox(this.src)" />`;
            if (msg.text) content += `<p style="margin-top:8px">${escapeHtml(msg.text)}</p>`;
          } else {
            content = `<p>${escapeHtml(msg.text)}</p>`;
          }

          div.innerHTML = `
            <div class="message-bubble">${content}</div>
            <span class="message-time">${formatTime(msg.timestamp)}</span>
          `;
          messagesDiv.appendChild(div);
        }
      });
      scrollToBottom();

      // Mark read if viewing
      if (snap.docChanges().length > 0) {
        db.collection('chats').doc(chatId).update({
          [`unread.${currentUser.uid}`]: 0
        });
      }
    });
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    messagesCont.scrollTop = messagesCont.scrollHeight;
  });
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

function openLightbox(src) {
  lightboxImg.src = src;
  lightbox.classList.remove('hidden');
}

$('#closeLightbox').addEventListener('click', () => lightbox.classList.add('hidden'));
lightbox.addEventListener('click', e => {
  if (e.target === lightbox) lightbox.classList.add('hidden');
});

// ──────────────────────────────────────────────
//  SEND MESSAGE
// ──────────────────────────────────────────────
async function sendMessage() {
  const text = messageInput.value.trim();
  if (!text && !pendingImage) return;
  if (!currentChatId) return;

  messageInput.value = '';
  messageInput.style.height = 'auto';

  const msgData = {
    senderId:  currentUser.uid,
    timestamp: firebase.firestore.FieldValue.serverTimestamp()
  };

  if (pendingImage) {
    msgData.type = 'image';
    msgData.imageData = pendingImage.dataUrl;
    msgData.text = text;
    clearImagePreview();
  } else {
    msgData.type = 'text';
    msgData.text = text;
  }

  try {
    await db.collection('chats').doc(currentChatId)
      .collection('messages').add(msgData);

    // Update chat metadata
    const lastMsg = msgData.type === 'image'
      ? (text ? `📷 ${text}` : '📷 Image')
      : text;

    await db.collection('chats').doc(currentChatId).update({
      lastMessage: lastMsg,
      lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
      [`unread.${currentPartner.uid}`]: firebase.firestore.FieldValue.increment(1),
      [`typing.${currentUser.uid}`]: false
    });
  } catch (err) {
    showToast('Failed to send message', 'error');
    console.error(err);
  }
}

sendBtn.addEventListener('click', sendMessage);

messageInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Auto-resize textarea
messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';

  // Typing indicator
  if (currentChatId) {
    db.collection('chats').doc(currentChatId).update({
      [`typing.${currentUser.uid}`]: true
    });
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      db.collection('chats').doc(currentChatId).update({
        [`typing.${currentUser.uid}`]: false
      });
    }, 2000);
  }
});

// ──────────────────────────────────────────────
//  IMAGE HANDLING — COMPRESS & SEND VIA FIRESTORE
// ──────────────────────────────────────────────
imageInput.addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Only image files allowed', 'error');
    return;
  }

  showToast('Compressing image…', 'info');
  try {
    const compressed = await compressImage(file, 800, 0.6); // Max 800px, quality 0.6
    pendingImage = compressed;
    previewImg.src = compressed.dataUrl;
    imagePreview.classList.remove('hidden');
    showToast('Image ready to send', 'success');
  } catch (err) {
    showToast('Failed to process image', 'error');
    console.error(err);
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

        // Scale down
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width  = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Try progressively lower quality to stay under 1MB
        let dataUrl;
        let q = quality;
        do {
          dataUrl = canvas.toDataURL('image/jpeg', q);
          q -= 0.1;
        } while (dataUrl.length > 1_000_000 && q > 0.1);

        if (dataUrl.length > 1_048_576) {
          // Last resort: scale down further
          const scale = 0.5;
          canvas.width  = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.5);
        }

        resolve({ dataUrl, blob: dataURLtoBlob(dataUrl) });
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function dataURLtoBlob(dataUrl) {
  const [header, data] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)[1];
  const bin = atob(data);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

$('#cancelImage').addEventListener('click', clearImagePreview);
function clearImagePreview() {
  pendingImage = null;
  previewImg.src = '';
  imagePreview.classList.add('hidden');
}

// ──────────────────────────────────────────────
//  NEW CHAT MODAL
// ──────────────────────────────────────────────
$('#newChatBtn').addEventListener('click', () => {
  newChatModal.classList.remove('hidden');
  $('#findUsername').value = '';
  searchResult.innerHTML = '';
  setTimeout(() => $('#findUsername').focus(), 100);
});

$('#closeModal').addEventListener('click', () => newChatModal.classList.add('hidden'));
newChatModal.addEventListener('click', e => {
  if (e.target === newChatModal) newChatModal.classList.add('hidden');
});

$('#findUsername').addEventListener('input', debounce(async e => {
  const query = e.target.value.trim().toLowerCase();
  searchResult.innerHTML = '';
  if (query.length < 2) return;

  const snap = await db.collection('users')
    .where('username', '>=', query)
    .where('username', '<=', query + '\uf8ff')
    .limit(5)
    .get();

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
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// ──────────────────────────────────────────────
//  SEARCH CONVERSATIONS
// ──────────────────────────────────────────────
$('#searchUsers').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  $$('.chat-item').forEach(el => {
    const name = el.querySelector('.name')?.textContent.toLowerCase() || '';
    el.style.display = name.includes(q) ? '' : 'none';
  });
});

// ──────────────────────────────────────────────
//  CLEAR CHAT
// ──────────────────────────────────────────────
$('#clearChatBtn').addEventListener('click', async () => {
  if (!currentChatId) return;
  if (!confirm('Delete all messages in this channel? This cannot be undone.')) return;

  try {
    const batch = db.batch();
    const snap = await db.collection('chats').doc(currentChatId)
      .collection('messages').get();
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

// ──────────────────────────────────────────────
//  BACK BUTTON (MOBILE)
// ──────────────────────────────────────────────
$('#backBtn').addEventListener('click', () => {
  chatScreen.classList.remove('chat-open');
  activeChat.classList.add('hidden');
  emptyState.style.display = '';
  if (chatUnsubscribe) chatUnsubscribe();
  currentChatId = null;
  currentPartner = null;
});
