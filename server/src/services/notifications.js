import { query } from '../db/index.js';

let ioInstance = null;

export function setSocketServer(io) {
  ioInstance = io;
}

export function getSocketServer() {
  return ioInstance;
}

export async function notifyUser({ userId, type, title, body, link = '', tx = null }) {
  if (!userId) return null;
  const runner = tx || { query };
  const res = await runner.query(
    `INSERT INTO notifications (user_id, type, title, body, link)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [userId, type, title, body, link]
  );
  const notification = res.rows[0];
  if (ioInstance) {
    ioInstance.to(`user:${userId}`).emit('notification:new', notification);
  }
  return notification;
}
