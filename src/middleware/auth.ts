import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export function protect(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Please log in first' });
    return;
  }
  const token = header.split(' ')[1] as string;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; role: string };
    res.locals.user = payload;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

export function onlyRole(role: 'creator' | 'eventee') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (res.locals.user?.role !== role) {
      res.status(403).json({ message: `Only ${role}s can do this` });
      return;
    }
    next();
  };
}