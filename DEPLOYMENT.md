# Deployment Guide — NEXUS ARENA

## Production Environment Variables

Configure these variables on your hosting environment (do not commit `.env`):

```env
NODE_ENV=production
PORT=4000
CLIENT_URL=https://your-domain.in

# Production PostgreSQL (required for multi-instance or managed DB deployments)
DATABASE_URL=postgres://user:password@host:5432/nexus_arena
USE_PGLITE=false

# Strong cryptographic secret (minimum 32 random bytes)
JWT_SECRET=<generate-via-openssl-rand-hex-32>
SESSION_EXPIRY_HOURS=168

# Persistent volume path for private verification & match evidence
EVIDENCE_STORAGE_DIR=/var/data/nexus-arena/private-evidence
MAX_EVIDENCE_SIZE_MB=5

# SMTP provider for email verification & password reset
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=<secret>
SMTP_FROM=noreply@nexusarena.in
```

## Build & Start Sequence

1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Build the React frontend (`client/dist`):
   ```bash
   npm run build
   ```
3. Run PostgreSQL migrations against `DATABASE_URL`:
   ```bash
   npm run migrate
   ```
4. (Optional initial setup) Seed initial games & admin account:
   ```bash
   npm run seed
   ```
5. Start the Express + Socket.IO server (serves both `/api/*` and `client/dist` when `NODE_ENV=production`):
   ```bash
   npm start
   ```

## Security Checklist
- Ensure `EVIDENCE_STORAGE_DIR` is backed by persistent disk storage outside the public web root.
- Terminate TLS (HTTPS) via a reverse proxy (Nginx / Cloudflare / Caddy) so `nexus_session` cookies operate over HTTPS (`secure: true`).
- Rotate `JWT_SECRET` only during planned maintenance (invalidates active tokens).
