const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema({
  action: { type: String, required: true }, // 'Submit', 'Approve', 'Reject', 'Update'
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  timestamp: { type: Date, default: Date.now },
  comment: { type: String, trim: true },
  previousState: mongoose.Schema.Types.Mixed,
  newState: mongoose.Schema.Types.Mixed,
  idempotencyKey: { type: String, index: true }
});

const RecordSchema = new mongoose.Schema({
  entityType: { 
    type: String, 
    required: true, 
    trim: true,
    index: true 
  }, // e.g., 'Request', 'Asset', 'Task'
  data: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  status: {
    type: String,
    enum: ['Draft', 'Submitted', 'Approved', 'Rejected', 'Issued', 'Cancelled', 'Closed', 'Revision Pending', 'Pending Approval', 'Re-Opened'],
    default: 'Draft',
    index: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  departmentId: {
    type: String,
    index: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }, // Could be assigned to a specific Director/CEO
  auditLog: [AuditLogSchema],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  minimize: false, // Ensure empty objects are stored
  timestamps: true
});

// Middleware to log updates
RecordSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Record', RecordSchema);
