import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';
import { sha256 } from '../utils/security.js';

const JWT_SECRET = process.env.JWT_SECRET || 'nexus_dev_fallback_secret_change_me';

export function signSessionJwt(payload, expiresInSeconds) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: expiresInSeconds });
}

export function verifySessionJwt(token) {
  return jwt.verify(token, JWT_SECRET);
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies.nexus_session) {
    return req.cookies.nexus_session;
  }
  return null;
}

async function resolveUserFromToken(token) {
  if (!token) return null;
  let decoded;
  try {
    decoded = verifySessionJwt(token);
  } catch {
    return null;
  }

  const tokenHash = sha256(token);
  const sessionRes = await query(
    `SELECT s.id AS session_id, u.id, u.email, u.display_name, u.email_verified, u.status
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.status = 'active'`,
    [tokenHash]
  );
  if (sessionRes.rows.length === 0) return null;

  const row = sessionRes.rows[0];
  const rolesRes = await query(
    `SELECT role FROM user_roles WHERE user_id = $1`,
    [row.id]
  );
  const roles = rolesRes.rows.map((r) => r.role);

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified,
    roles,
    sessionId: row.session_id,
    tokenId: decoded.jti || null,
  };
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    req.user = await resolveUserFromToken(token);
  } catch {
    req.user = null;
  }
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}
