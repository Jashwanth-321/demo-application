const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const TOKEN_TTL = '7d';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createAuth(db, jwtSecret) {
  const findUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
  );
  const findUserById = db.prepare('SELECT id, name, email FROM users WHERE id = ?');

  function signToken(user) {
    return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: TOKEN_TTL });
  }

  function publicUser(user) {
    return { id: user.id, name: user.name, email: user.email };
  }

  function requireAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Please log in to continue.' });
    }
    try {
      const payload = jwt.verify(token, jwtSecret);
      const user = findUserById.get(payload.sub);
      if (!user) {
        return res.status(401).json({ error: 'Session is no longer valid. Please log in again.' });
      }
      req.user = user;
      next();
    } catch {
      res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
  }

  const router = express.Router();

  router.post('/register', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!name) return res.status(400).json({ error: 'Name is required.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (findUserByEmail.get(email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const info = insertUser.run(name, email, hash);
    const user = findUserById.get(info.lastInsertRowid);
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  });

  router.post('/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');
    const user = findUserByEmail.get(email);

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }
    res.json({ token: signToken(user), user: publicUser(user) });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return { router, requireAuth };
}

module.exports = { createAuth };
