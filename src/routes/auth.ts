
/**
 * Auth routes: sign up, log in and "who am I".
 *
 *  POST /auth/register  create an account (creator or eventee)
 *  POST /auth/login     check email and password, return a JWT token
 *  GET  /auth/me        show the details stored in the caller's token
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { protect } from '../middleware/auth.js';

export const authRouter = Router();

/**
 * Register a new user.
 * Body: { name, email, password, role? }  (role is "creator" or "eventee")
 */
authRouter.post('/register', async (req, res) => {
  // Pull the four values out of the JSON body.
  const { name, email, password, role } = req.body;

  // The first three are compulsory.
  if (!name || !email || !password) {
    res.status(400).json({ message: 'name, email and password are required' });
    return;
  }

  // Refuse a second account with the same email (409 means "conflict").
  const exists = await User.findOne({ email });
  if (exists) {
    res.status(409).json({ message: 'Email already registered' });
    return;
  }

  // Never store a plain password. bcrypt scrambles it; the 10 is how much work it does.
  const hashed = await bcrypt.hash(password, 10);

  const user = await User.create({
    name,
    email,
    password: hashed,
    // Only "creator" is accepted as a special role. Anything else becomes "eventee",
    // so nobody can make themselves some other role.
    role: role === 'creator' ? 'creator' : 'eventee',
  });

  // Send back the user's details, but NEVER the password.
  res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
});

/**
 * Log in.
 * Body: { email, password }
 * Returns a token that is valid for one day.
 */
authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body;

  // Find the user by email.
  const user = await User.findOne({ email });

  // Compare the typed password with the scrambled one. If there is no user, the answer is false.
  // The "?? ''" gives an empty text if the password is missing, so bcrypt never crashes.
  const match = user ? await bcrypt.compare(password ?? '', user.password) : false;

  // One message for both "no such email" and "wrong password", so attackers learn nothing.
  if (!user || !match) {
    res.status(401).json({ message: 'Wrong email or password' });
    return;
  }

  // Build the token. It carries the user's id and role and expires after one day.
  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET as string, {
    expiresIn: '1d',
  });
  res.json({ token });
});

/**
 * Show who the caller is (the id and role stored in their token).
 * protect runs first, so only logged-in users get here.
 */
authRouter.get('/me', protect, (req, res) => {
  res.json(res.locals.user);
});