import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { protect } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) {
    res.status(400).json({ message: 'name, email and password are required' });
    return;
  }
  const exists = await User.findOne({ email });
  if (exists) {
    res.status(409).json({ message: 'Email already registered' });
    return;
  }
  const hashed = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email,
    password: hashed,
    role: role === 'creator' ? 'creator' : 'eventee',
  });
  res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  const match = user ? await bcrypt.compare(password ?? '', user.password) : false;
  if (!user || !match) {
    res.status(401).json({ message: 'Wrong email or password' });
    return;
  }
  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET as string, {
    expiresIn: '1d',
  });
  res.json({ token });
});

authRouter.get('/me', protect, (req, res) => {
  res.json(res.locals.user);
});