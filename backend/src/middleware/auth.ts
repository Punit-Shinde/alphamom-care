import type { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { hashTokenId, verifyAuthToken } from '../security.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  tokenJti?: string;
}

export function requireAuth(db: DatabaseSync) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyAuthToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
    const tokenHash = hashTokenId(payload.jti);
    const tokenRow = db
      .prepare('SELECT id, revoked_at, expires_at FROM auth_tokens WHERE token_hash = ? AND user_id = ?')
      .get(tokenHash, payload.sub) as { id: string; revoked_at: string | null; expires_at: string } | undefined;

    if (!tokenRow || tokenRow.revoked_at) {
      return res.status(401).json({ error: 'Session has been logged out or revoked.' });
    }
    const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(payload.sub);
    if (!userExists) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    req.userId = payload.sub;
    req.tokenJti = payload.jti;
    return next();
  };
}
