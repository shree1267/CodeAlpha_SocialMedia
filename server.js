const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'data', 'db.json');

// ---------- Simple JSON database ----------
function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    const empty = { users: [], posts: [], comments: [], likes: [], follows: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2));
    return empty;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}
let db = loadDB();

// ---------- Middleware ----------
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'codealpha-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 24 * 7 }
}));
app.use(express.static(path.join(__dirname, 'public')));

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Please log in first' });
  next();
}

function publicUser(u) {
  return { id: u.id, username: u.username, displayName: u.displayName, bio: u.bio, avatarColor: u.avatarColor, createdAt: u.createdAt };
}

function enrichPost(post, viewerId) {
  const author = db.users.find(u => u.id === post.userId);
  const postComments = db.comments
    .filter(c => c.postId === post.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(c => {
      const cu = db.users.find(u => u.id === c.userId);
      return { id: c.id, text: c.text, createdAt: c.createdAt, author: cu ? publicUser(cu) : null };
    });
  const likeCount = db.likes.filter(l => l.postId === post.id).length;
  const likedByMe = viewerId ? db.likes.some(l => l.postId === post.id && l.userId === viewerId) : false;
  return {
    id: post.id,
    text: post.text,
    createdAt: post.createdAt,
    author: author ? publicUser(author) : null,
    likeCount,
    likedByMe,
    comments: postComments
  };
}

// ---------- Auth routes ----------
app.post('/api/signup', async (req, res) => {
  const { username, password, displayName } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: 'Username must be 3-20 letters, numbers or underscores' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (db.users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ error: 'Username already taken' });
  }
  const colors = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#0ea5e9'];
  const user = {
    id: uuid(),
    username,
    displayName: displayName || username,
    bio: 'Hey there! I am new here.',
    avatarColor: colors[Math.floor(Math.random() * colors.length)],
    passwordHash: await bcrypt.hash(password, 10),
    createdAt: new Date().toISOString()
  };
  db.users.push(user);
  saveDB();
  req.session.userId = user.id;
  res.status(201).json({ user: publicUser(user) });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = db.users.find(u => u.username.toLowerCase() === (username || '').toLowerCase());
  if (!user || !(await bcrypt.compare(password || '', user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  req.session.userId = user.id;
  res.json({ user: publicUser(user) });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = db.users.find(u => u.id === req.session.userId);
  res.json({ user: user ? publicUser(user) : null });
});

// ---------- Profile routes ----------
app.get('/api/users/:username', (req, res) => {
  const user = db.users.find(u => u.username.toLowerCase() === req.params.username.toLowerCase());
  if (!user) return res.status(404).json({ error: 'User not found' });
  const viewerId = req.session.userId;
  const posts = db.posts
    .filter(p => p.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(p => enrichPost(p, viewerId));
  const followers = db.follows.filter(f => f.followingId === user.id).length;
  const following = db.follows.filter(f => f.followerId === user.id).length;
  const isFollowing = viewerId ? db.follows.some(f => f.followerId === viewerId && f.followingId === user.id) : false;
  res.json({
    user: publicUser(user),
    posts,
    stats: { posts: posts.length, followers, following },
    isFollowing,
    isOwnProfile: viewerId === user.id
  });
});

app.put('/api/profile', requireAuth, (req, res) => {
  const user = db.users.find(u => u.id === req.session.userId);
  const { displayName, bio } = req.body;
  if (typeof displayName === 'string' && displayName.trim()) user.displayName = displayName.trim().slice(0, 40);
  if (typeof bio === 'string') user.bio = bio.trim().slice(0, 160);
  saveDB();
  res.json({ user: publicUser(user) });
});

// ---------- Post routes ----------
app.get('/api/feed', (req, res) => {
  const viewerId = req.session.userId;
  let visibleIds = null;
  if (viewerId) {
    const followingIds = db.follows.filter(f => f.followerId === viewerId).map(f => f.followingId);
    visibleIds = new Set([viewerId, ...followingIds]);
  }
  const posts = db.posts
    .filter(p => !visibleIds || visibleIds.has(p.userId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100)
    .map(p => enrichPost(p, viewerId));
  res.json({ posts, scope: visibleIds ? 'following' : 'explore' });
});

app.post('/api/posts', requireAuth, (req, res) => {
  const text = (req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Post cannot be empty' });
  if (text.length > 280) return res.status(400).json({ error: 'Post must be 280 characters or fewer' });
  const post = { id: uuid(), userId: req.session.userId, text, createdAt: new Date().toISOString() };
  db.posts.push(post);
  saveDB();
  res.status(201).json({ post: enrichPost(post, req.session.userId) });
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const post = db.posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  if (post.userId !== req.session.userId) return res.status(403).json({ error: 'You can only delete your own posts' });
  db.posts = db.posts.filter(p => p.id !== post.id);
  db.comments = db.comments.filter(c => c.postId !== post.id);
  db.likes = db.likes.filter(l => l.postId !== post.id);
  saveDB();
  res.json({ ok: true });
});

// ---------- Like / comment routes ----------
app.post('/api/posts/:id/like', requireAuth, (req, res) => {
  const postId = req.params.id;
  if (!db.posts.some(p => p.id === postId)) return res.status(404).json({ error: 'Post not found' });
  const idx = db.likes.findIndex(l => l.postId === postId && l.userId === req.session.userId);
  if (idx >= 0) db.likes.splice(idx, 1);
  else db.likes.push({ postId, userId: req.session.userId });
  saveDB();
  const post = db.posts.find(p => p.id === postId);
  res.json({ post: enrichPost(post, req.session.userId) });
});

app.post('/api/posts/:id/comments', requireAuth, (req, res) => {
  const postId = req.params.id;
  const text = (req.body.text || '').trim();
  if (!db.posts.some(p => p.id === postId)) return res.status(404).json({ error: 'Post not found' });
  if (!text) return res.status(400).json({ error: 'Comment cannot be empty' });
  if (text.length > 200) return res.status(400).json({ error: 'Comment must be 200 characters or fewer' });
  db.comments.push({ id: uuid(), postId, userId: req.session.userId, text, createdAt: new Date().toISOString() });
  saveDB();
  const post = db.posts.find(p => p.id === postId);
  res.status(201).json({ post: enrichPost(post, req.session.userId) });
});

app.delete('/api/comments/:id', requireAuth, (req, res) => {
  const comment = db.comments.find(c => c.id === req.params.id);
  if (!comment) return res.status(404).json({ error: 'Comment not found' });
  if (comment.userId !== req.session.userId) return res.status(403).json({ error: 'You can only delete your own comments' });
  const postId = comment.postId;
  db.comments = db.comments.filter(c => c.id !== comment.id);
  saveDB();
  const post = db.posts.find(p => p.id === postId);
  res.json({ post: enrichPost(post, req.session.userId) });
});

// ---------- Follow routes ----------
app.post('/api/users/:username/follow', requireAuth, (req, res) => {
  const target = db.users.find(u => u.username.toLowerCase() === req.params.username.toLowerCase());
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.session.userId) return res.status(400).json({ error: "You can't follow yourself" });
  const idx = db.follows.findIndex(f => f.followerId === req.session.userId && f.followingId === target.id);
  if (idx >= 0) db.follows.splice(idx, 1);
  else db.follows.push({ followerId: req.session.userId, followingId: target.id });
  saveDB();
  const followers = db.follows.filter(f => f.followingId === target.id).length;
  res.json({ following: idx < 0, followers });
});

// ---------- Fallback to SPA ----------
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`CodeAlpha Social running at http://localhost:${PORT}`);
});
