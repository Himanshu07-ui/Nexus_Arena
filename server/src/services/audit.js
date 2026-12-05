import { query } from '../db/index.js';

export async function recordAudit({
  actorId = null,
  action,
  entityType,
  entityId = '',
  metadata = {},
  ipAddress = '',
  tx = null,
}) {
  const runner = tx || { query };
  await runner.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [actorId, action, entityType, String(entityId || ''), JSON.stringify(metadata), ipAddress]
  );
}
