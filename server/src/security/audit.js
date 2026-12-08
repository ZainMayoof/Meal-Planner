import {AuditLog} from '../models/AuditLog.js';

// Records an event without ever failing the request that caused it.
export function audit(req, type, message = '', {userId, email} = {}) {
  const entry = {
    type,
    userId: userId ?? req?.userId ?? null,
    email: email ?? req?.user?.email ?? null,
    ip: req?.ip ?? null,
    message
  };
  return AuditLog.create(entry).catch(error => console.error(`Audit log write failed: ${error.message}`));
}
