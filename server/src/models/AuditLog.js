import mongoose from 'mongoose';

export const AUDIT_TYPES = [
  'register', 'login_success', 'login_failed', 'login_rate_limited', 'login_disabled',
  'logout_all', 'password_changed', 'account_deleted', 'support_access_changed',
  'forbidden', 'admin_user_updated', 'admin_user_deleted', 'admin_support_view',
  'admin_substitution_added', 'admin_substitution_deleted', 'server_error'
];

// Security events and server errors for the admin log (UC11). Never holds passwords, tokens or request bodies.
const auditLogSchema = new mongoose.Schema({
  type: {type: String, enum: AUDIT_TYPES, required: true},
  userId: {type: mongoose.Schema.Types.ObjectId, default: null},
  email: {type: String, default: null},
  ip: {type: String, default: null},
  message: {type: String, default: '', maxlength: 500},
  // Entries remove themselves after 90 days, so the log does not keep personal data for ever.
  createdAt: {type: Date, default: Date.now, expires: 60 * 60 * 24 * 90}
}, {strict: 'throw', versionKey: false});

auditLogSchema.index({type: 1, createdAt: -1});

export const AuditLog = mongoose.model('AuditLog', auditLogSchema, 'cooked_audit_log');
