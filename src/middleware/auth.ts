/**
 * Authentication and authorization middleware.
 *
 * Middleware is a function that runs BEFORE a route. It can let the request
 * continue (by calling next) or stop it and reply with an error.
 *
 *  - protect:  checks that the caller sent a valid login token (JWT).
 *  - onlyRole: checks that the logged-in user has the right role
 *              (creator or eventee).
 */
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

/**
 * protect: only lets logged-in users through.
 * The client must send the header:  Authorization: Bearer <token>
 */
export function protect(req: Request, res: Response, next: NextFunction): void {
  // Read the Authorization header sent by the client.
  const header = req.headers.authorization;

  // No header, or it does not start with "Bearer ": the user is not logged in.
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Please log in first' });
    return;
  }

  // The header looks like "Bearer abc123". Split on the space and take the token part.
  const token = header.split(' ')[1] as string;

  try {
    // verify() checks the signature and the expiry date. It throws if either is bad.
    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; role: string };

    // Save who the user is for the next steps. Routes read it from res.locals.user.
    res.locals.user = payload;

    // Everything is fine: continue to the next middleware or the route itself.
    next();
  } catch {
    // The token was faked, damaged or has expired.
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

/**
 * onlyRole: only lets users with the given role through.
 * It is a function that RETURNS a middleware, so it is used like onlyRole('creator').
 * Always place it AFTER protect, because protect is what fills in res.locals.user.
 */
export function onlyRole(role: 'creator' | 'eventee') {
  return (req: Request, res: Response, next: NextFunction): void => {
    // The "?." avoids a crash if res.locals.user is missing.
    if (res.locals.user?.role !== role) {
      // 403 means "logged in, but not allowed to do this".
      res.status(403).json({ message: `Only ${role}s can do this` });
      return;
    }
    next();
  };
}