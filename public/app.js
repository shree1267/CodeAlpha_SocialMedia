const state = { me: null, view: 'feed' };
const $ = (sel) => document.querySelector(sel);

// ---------- Helpers ----------
async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function esc(str = '') {
  return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function initials(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2);
}

function avatarHTML(user, large = false) {
  if (!user) return '<div class="avatar">?</div>';
  return `<div class="avatar ${large ? 'lg' : ''}" style="background:${user.avatarColor}">${esc(initials(user.displayName))}</div>`;
}

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function toast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  Object.assign(t.style, {
    position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
    background: '#1f1f36', color: '#fff', padding: '10px 18px', borderRadius: '999px',
    border: '1px solid #2a2a45', boxShadow: '0 10px 30px rgba(0,0,0,.4)', zIndex: 99, transition: 'opacity .3s'
  });
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 2000);
}

// ---------- Auth ----------
let authMode = 'login';
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    authMode = btn.dataset.mode;
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.signup-only').forEach(el => el.classList.toggle('hidden', authMode !== 'signup'));
    $('#auth-submit').textContent = authMode === 'login' ? 'Log in' : 'Create account';
    $('#auth-password').autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
    $('#auth-error').textContent = '';
  });
});

$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    username: $('#auth-username').value.trim(),
    password: $('#auth-password').value,
    displayName: $('#auth-display').value.trim()
  };
  try {
    const { user } = await api(authMode === 'login' ? '/api/login' : '/api/signup', { method: 'POST', body });
    state.me = user;
    enterApp();
  } catch (err) {
    $('#auth-error').textContent = err.message;
  }
});

$('#logout-btn').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' });
  state.me = null;
  $('#app-view').classList.add('hidden');
  $('#auth-view').classList.remove('hidden');
});

// ---------- App shell ----------
function enterApp() {
  $('#auth-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  $('#composer-avatar').outerHTML = avatarHTML(state.me).replace('<div', '<div id="composer-avatar"');
  showView('feed');
}

document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});
$('#nav-profile').addEventListener('click', () => showProfile(state.me.username));
$('#brand-home').addEventListener('click', () => showView('feed'));

function setActiveNav(view) {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
}

function showView(view) {
  state.view = view;
  setActiveNav(view);
  $('#profile-view').classList.add('hidden');
  $('#feed').classList.remove('hidden');
  document.querySelector('.composer').classList.toggle('hidden', view === 'explore');
  loadFeed(view);
}

// ---------- Feed ----------
async function loadFeed(view = 'feed') {
  const feed = $('#feed');
  feed.innerHTML = '<div class="empty">Loading...</div>';
  const { posts, scope } = await api('/api/feed');
  let list = posts;
  if (view === 'feed' && scope === 'explore') {
    feed.innerHTML = '<div class="empty">Follow people to see their posts here. Showing everyone for now.</div>';
  } else {
    feed.innerHTML = '';
  }
  if (!list.length) {
    feed.insertAdjacentHTML('beforeend', '<div class="empty">No posts yet. Be the first to share something!</div>');
    return;
  }
  list.forEach(p => feed.insertAdjacentHTML('beforeend', postHTML(p)));
}

function postHTML(p) {
  const isMine = state.me && p.author && p.author.id === state.me.id;
  return `
  <article class="card post" data-id="${p.id}">
    <div class="post-header">
      ${avatarHTML(p.author)}
      <div class="post-meta">
        <div class="name" data-user="${esc(p.author?.username)}">${esc(p.author?.displayName)}</div>
        <div class="handle">@${esc(p.author?.username)} · <span class="time">${timeAgo(p.createdAt)}</span></div>
      </div>
    </div>
    <div class="post-text">${esc(p.text)}</div>
    <div class="post-actions">
      <button class="action like-btn ${p.likedByMe ? 'liked' : ''}">${p.likedByMe ? '♥' : '♡'} ${p.likeCount}</button>
      <button class="action comment-toggle">💬 ${p.comments.length}</button>
      ${isMine ? '<button class="action delete delete-post">🗑 Delete</button>' : ''}
    </div>
    <div class="comments hidden">
      ${p.comments.map(commentHTML).join('')}
      ${state.me ? `
      <div class="comment-add">
        <input type="text" placeholder="Write a comment..." maxlength="200" class="comment-input" />
        <button class="btn primary small comment-submit">Reply</button>
      </div>` : ''}
    </div>
  </article>`;
}

function commentHTML(c) {
  const mine = state.me && c.author && c.author.id === state.me.id;
  return `
  <div class="comment" data-cid="${c.id}">
    ${avatarHTML(c.author)}
    <div class="comment-body">
      <span class="who">${esc(c.author?.displayName)}</span>${esc(c.text)}
      <div class="time">${timeAgo(c.createdAt)}${mine ? ' · <a href="#" class="delete-comment" style="color:var(--danger)">delete</a>' : ''}</div>
    </div>
  </div>`;
}

// Event delegation for post actions
document.addEventListener('click', async (e) => {
  const postEl = e.target.closest('.post');
  const postId = postEl?.dataset.id;

  if (e.target.closest('.name')) {
    showProfile(e.target.closest('.name').dataset.user);
    return;
  }
  if (e.target.classList.contains('like-btn') || e.target.closest('.like-btn')) {
    const { post } = await api(`/api/posts/${postId}/like`, { method: 'POST' });
    postEl.outerHTML = postHTML(post);
    reopenComments(postId);
    return;
  }
  if (e.target.closest('.comment-toggle')) {
    postEl.querySelector('.comments').classList.toggle('hidden');
    return;
  }
  if (e.target.closest('.comment-submit')) {
    const input = postEl.querySelector('.comment-input');
    if (!input.value.trim()) return;
    try {
      const { post } = await api(`/api/posts/${postId}/comments`, { method: 'POST', body: { text: input.value } });
      postEl.outerHTML = postHTML(post);
      reopenComments(postId);
    } catch (err) { toast(err.message); }
    return;
  }
  if (e.target.closest('.delete-post')) {
    if (!confirm('Delete this post?')) return;
    await api(`/api/posts/${postId}`, { method: 'DELETE' });
    postEl.remove();
    toast('Post deleted');
    return;
  }
  if (e.target.closest('.delete-comment')) {
    e.preventDefault();
    const cid = e.target.closest('.comment').dataset.cid;
    const { post } = await api(`/api/comments/${cid}`, { method: 'DELETE' });
    postEl.outerHTML = postHTML(post);
    reopenComments(postId);
  }
});

function reopenComments(postId) {
  const el = document.querySelector(`.post[data-id="${postId}"] .comments`);
  if (el) el.classList.remove('hidden');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList.contains('comment-input')) {
    e.target.closest('.comment-add').querySelector('.comment-submit').click();
  }
});

// ---------- Composer ----------
$('#post-text').addEventListener('input', (e) => {
  $('#char-count').textContent = e.target.value.length;
});
$('#post-btn').addEventListener('click', async () => {
  const text = $('#post-text').value.trim();
  if (!text) return toast('Write something first');
  try {
    const { post } = await api('/api/posts', { method: 'POST', body: { text } });
    $('#post-text').value = '';
    $('#char-count').textContent = '0';
    const feed = $('#feed');
    const empty = feed.querySelector('.empty');
    if (empty) empty.remove();
    feed.insertAdjacentHTML('afterbegin', postHTML(post));
    toast('Posted!');
  } catch (err) { toast(err.message); }
});

// ---------- Profile ----------
async function showProfile(username) {
  $('#feed').classList.add('hidden');
  $('#profile-view').classList.remove('hidden');
  document.querySelector('.composer').classList.add('hidden');
  setActiveNav(username === state.me.username ? 'profile' : '');
  const data = await api(`/api/users/${encodeURIComponent(username)}`);
  renderProfile(data);
}

function renderProfile({ user, posts, stats, isFollowing, isOwnProfile }) {
  const view = $('#profile-view');
  view.innerHTML = `
    <div class="card profile-card">
      <div class="profile-banner"></div>
      <div class="profile-info">
        <div class="profile-top">
          ${avatarHTML(user, true)}
          <div>
            ${isOwnProfile
              ? '<button class="btn ghost small" id="edit-profile-btn">Edit profile</button>'
              : `<button class="btn ${isFollowing ? 'ghost' : 'primary'} small" id="follow-btn">${isFollowing ? 'Following' : 'Follow'}</button>`}
          </div>
        </div>
        <div class="profile-name">${esc(user.displayName)}</div>
        <div class="profile-handle">@${esc(user.username)}</div>
        <p class="bio">${esc(user.bio)}</p>
        <div class="stats">
          <div class="stat"><strong>${stats.posts}</strong><span>Posts</span></div>
          <div class="stat"><strong id="followers-count">${stats.followers}</strong><span>Followers</span></div>
          <div class="stat"><strong>${stats.following}</strong><span>Following</span></div>
        </div>
        <div id="edit-area"></div>
      </div>
    </div>
    <div class="section-title" style="margin-top:20px">Posts</div>
    <div id="profile-posts" style="display:flex;flex-direction:column;gap:16px;margin-top:10px">
      ${posts.length ? posts.map(postHTML).join('') : '<div class="empty">No posts yet.</div>'}
    </div>
  `;

  const followBtn = $('#follow-btn');
  if (followBtn) {
    followBtn.addEventListener('click', async () => {
      const r = await api(`/api/users/${encodeURIComponent(user.username)}/follow`, { method: 'POST' });
      showProfile(user.username);
    });
  }

  const editBtn = $('#edit-profile-btn');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      $('#edit-area').innerHTML = `
        <form class="edit-form" id="edit-form">
          <input type="text" id="edit-name" value="${esc(user.displayName)}" maxlength="40" placeholder="Display name" />
          <textarea id="edit-bio" maxlength="160" placeholder="Bio">${esc(user.bio)}</textarea>
          <div style="display:flex;gap:8px">
            <button class="btn primary small" type="submit">Save</button>
            <button class="btn ghost small" type="button" id="cancel-edit">Cancel</button>
          </div>
        </form>`;
      $('#cancel-edit').addEventListener('click', () => $('#edit-area').innerHTML = '');
      $('#edit-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        await api('/api/profile', { method: 'PUT', body: { displayName: $('#edit-name').value, bio: $('#edit-bio').value } });
        state.me = (await api('/api/me')).user;
        toast('Profile updated');
        showProfile(state.me.username);
      });
    });
  }
}

// ---------- Boot ----------
(async function init() {
  const { user } = await api('/api/me');
  if (user) { state.me = user; enterApp(); }
  else $('#auth-view').classList.remove('hidden');
})();
