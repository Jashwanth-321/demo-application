const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const TOKEN_TTL = '7d';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createAuth(db, jwtSecret) {
  const findUserByEmail = (email) =>
    db.get('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  const findUserById = (id) =>
    db.get('SELECT id, name, email FROM users WHERE id = $1', [id]);

  function signToken(user) {
    return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: TOKEN_TTL });
  }

  function publicUser(user) {
    return { id: user.id, name: user.name, email: user.email };
  }

  async function requireAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Please log in to continue.' });
    }
    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    const user = await findUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'Session is no longer valid. Please log in again.' });
    }
    req.user = user;
    next();
  }

  const router = express.Router();

  router.post('/register', async (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!name) return res.status(400).json({ error: 'Name is required.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (await findUserByEmail(email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    let user;
    try {
      ({ rows: [user] } = await db.run(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name, email, hash]
      ));
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      throw err;
    }
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  });

  router.post('/login', async (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');
    const user = await findUserByEmail(email);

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
