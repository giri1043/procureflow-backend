const express = require('express');
const router = express.Router();
const Record = require('../models/Record');
const User = require('../models/User');
const Notification = require('../models/Notification');
const protect = require('../middleware/auth');

// Helper to create notifications
const createNotification = async (recipient, sender, record, action, message) => {
  try {
    const notification = new Notification({
      recipient,
      sender,
      record,
      action,
      message
    });
    await notification.save();
  } catch (err) {
    console.error('Error creating notification:', err.message);
  }
};

const { body, param, query, validationResult } = require('express-validator');

// Validation middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(err => ({ field: err.param, message: err.msg })) });
  }
  next();
};

// @route   GET /api/records/:entityType
// @desc    Get all records for a specific entityType
// @access  Private
router.get('/:entityType', [
  protect,
  param('entityType').trim().notEmpty().withMessage('Entity type is required'),
  query('status').optional().isIn(['Draft', 'Submitted', 'Approved', 'Rejected', 'Issued', 'Cancelled', 'Closed', 'Revision Pending', 'Pending Approval', 'Re-Opened']),
  validate
], async (req, res) => {
  try {
    const { entityType } = req.params;
    const { status, createdBy, departmentId } = req.query;
    
    let queryObj = { entityType };
    if (status) queryObj.status = status;
    if (createdBy) queryObj.createdBy = createdBy;
    if (departmentId) queryObj.departmentId = departmentId;

    const isAdmin = ['SuperAdmin', 'Admin'].includes(req.user.role);
    const isHighLevel = ['Director', 'CEO'].includes(req.user.role);
    
    if (!isAdmin && !isHighLevel) {
      queryObj.departmentId = req.user.departmentId;
    }

    const records = await Record.find(queryObj)
      .populate('createdBy', 'name email role departmentId')
      .populate('auditLog.performedBy', 'name email role departmentId')
      .sort({ createdAt: -1 });

    res.json(records);
  } catch (err) {
    console.error('Error fetching records:', err.message);
    res.status(500).json({ message: 'Internal Server Error', code: 'SERVER_ERROR' });
  }
});

// @route   POST /api/records/:entityType
// @desc    Create a new record (Draft)
// @access  Private (Employee or higher)
router.post('/:entityType', [
  protect,
  param('entityType').trim().notEmpty().withMessage('Entity type is required'),
  body('data').isObject().withMessage('Data object is required'),
  validate
], async (req, res) => {
  try {
    const { entityType } = req.params;
    const { data } = req.body;

    // Check for idempotency (optional but recommended for production)
    const idempotencyKey = req.header('x-idempotency-key');
    if (idempotencyKey) {
      const existing = await Record.findOne({ 'auditLog.idempotencyKey': idempotencyKey });
      if (existing) return res.json(existing);
    }

    const newRecord = new Record({
      entityType,
      data,
      createdBy: req.user.id,
      departmentId: req.user.departmentId,
      status: 'Draft'
    });

    newRecord.auditLog.push({
      action: 'Create',
      performedBy: req.user.id,
      newState: data,
      idempotencyKey
    });

    await newRecord.save();
    res.status(201).json(newRecord);
  } catch (err) {
    console.error('Error creating record:', err.message);
    res.status(500).json({ message: 'Internal Server Error', code: 'RECORD_CREATE_FAILED' });
  }
});

// @route   PUT /api/records/:id/submit
// @desc    Submit a record for approval
// @access  Private (Owner only)
router.put('/:id/submit', protect, async (req, res) => {
  try {
    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    // Check ownership
    if (record.createdBy.toString() !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Not authorized to submit this record' });
    }

    if (record.status !== 'Draft' && record.status !== 'Rejected') {
      return res.status(400).json({ message: `Cannot submit record in ${record.status} state` });
    }

    record.status = 'Submitted';
    record.auditLog.push({
      action: 'Submit',
      performedBy: req.user.id,
      comment: req.body.comment
    });

    await record.save();

    // Notify Directors and CEOs
    const higherUps = await User.find({ role: { $in: ['Director', 'CEO', 'Admin'] } });
    for (const admin of higherUps) {
      await createNotification(
        admin._id,
        req.user.id,
        record._id,
        'Submit',
        `${req.user.name} submitted a new ${record.entityType} request for approval.`
      );
    }

    res.json(record);
  } catch (err) {
    console.error('Error submitting record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/records/:id/approve
// @desc    Approve a record
// @access  Private (Director/CEO only)
router.put('/:id/approve', protect, async (req, res) => {
  try {
    // Role check: Only Director or CEO can approve
    if (!['Director', 'CEO', 'Admin'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only Directors or CEOs can approve requests' });
    }

    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    if (record.status !== 'Submitted') {
      return res.status(400).json({ message: 'Only submitted records can be approved' });
    }

    record.status = 'Approved';
    record.auditLog.push({
      action: 'Approve',
      performedBy: req.user.id,
      comment: req.body.comment
    });

    await record.save();

    // Notify the owner
    await createNotification(
      record.createdBy,
      req.user.id,
      record._id,
      'Approve',
      `Your ${record.entityType} request has been approved by ${req.user.name}.`
    );

    res.json(record);
  } catch (err) {
    console.error('Error approving record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/records/:id/reject
// @desc    Reject a record
// @access  Private (Director/CEO only)
router.put('/:id/reject', protect, async (req, res) => {
  try {
    // Role check: Only Director or CEO can reject
    if (!['Director', 'CEO', 'Admin'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only Directors or CEOs can reject requests' });
    }

    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    if (record.status !== 'Submitted' && record.status !== 'Pending Approval') {
      return res.status(400).json({ message: 'Only submitted records can be rejected' });
    }

    record.status = 'Rejected';
    record.auditLog.push({
      action: 'Reject',
      performedBy: req.user.id,
      comment: req.body.comment
    });

    await record.save();

    // Notify the owner
    await createNotification(
      record.createdBy,
      req.user.id,
      record._id,
      'Reject',
      `Your ${record.entityType} request has been rejected by ${req.user.name}.`
    );

    res.json(record);
  } catch (err) {
    console.error('Error rejecting record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/records/:id/cancel
// @desc    Cancel a record (e.g. PO)
// @access  Private
router.put('/:id/cancel', protect, async (req, res) => {
  try {
    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    // Authorization: Owner or Admin
    if (record.createdBy.toString() !== req.user.id && !['Admin', 'SuperAdmin'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Not authorized to cancel this record' });
    }

    record.status = 'Cancelled';
    record.auditLog.push({
      action: 'Cancel',
      performedBy: req.user.id,
      comment: req.body.comment
    });

    await record.save();
    res.json(record);
  } catch (err) {
    console.error('Error cancelling record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/records/:id/close
// @desc    Close a record (e.g. PO)
// @access  Private
router.put('/:id/close', protect, async (req, res) => {
  try {
    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    // Authorization: Owner or Admin
    if (record.createdBy.toString() !== req.user.id && !['Admin', 'SuperAdmin', 'Director', 'CEO'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Not authorized to close this record' });
    }

    record.status = 'Closed';
    record.auditLog.push({
      action: 'Close',
      performedBy: req.user.id,
      comment: req.body.comment
    });

    await record.save();
    res.json(record);
  } catch (err) {
    console.error('Error closing record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/records/:id/re-open
// @desc    Re-open a closed/cancelled record
// @access  Private (Admin only)
router.put('/:id/re-open', protect, async (req, res) => {
  try {
    // Only Admin can re-open
    if (!['Admin', 'SuperAdmin'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only Admins can re-open records' });
    }

    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    if (record.status !== 'Closed' && record.status !== 'Cancelled') {
      return res.status(400).json({ message: 'Only closed or cancelled records can be re-opened' });
    }

    record.status = 'Re-Opened';
    record.auditLog.push({
      action: 'Re-Open',
      performedBy: req.user.id,
      comment: req.body.comment
    });

    await record.save();
    res.json(record);
  } catch (err) {
    console.error('Error re-opening record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/records/id/:id
// @desc    Get a single record by ID
// @access  Private
router.get('/id/:id', protect, async (req, res) => {
  try {
    const record = await Record.findById(req.params.id)
      .populate('createdBy', 'name email role')
      .populate('auditLog.performedBy', 'name email role');
      
    if (!record) return res.status(404).json({ message: 'Record not found' });

    // Authorization check: Employee can only see their own records
    if (req.user.role === 'Employee' && record.createdBy._id.toString() !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Not authorized to view this record' });
    }

    res.json(record);
  } catch (err) {
    console.error('Error fetching record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/records/:id
// @desc    Update a record's data
// @access  Private (Owner only)
router.put('/:id', protect, async (req, res) => {
  try {
    const { data } = req.body;
    let record = await Record.findById(req.params.id);
    
    if (!record) return res.status(404).json({ message: 'Record not found' });

    // Only owner or Admin can update Draft/Rejected records
    if (record.createdBy.toString() !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Not authorized to update this record' });
    }

    if (record.status !== 'Draft' && record.status !== 'Rejected') {
      return res.status(400).json({ message: `Cannot update record in ${record.status} state` });
    }

    const previousState = { ...record.data };
    record.data = { ...record.data, ...data };
    
    record.auditLog.push({
      action: 'Update',
      performedBy: req.user.id,
      previousState,
      newState: record.data
    });

    await record.save();

    // Notify higher-ups if it was already submitted before or if they were assigned
    // (In this simple logic, updates in Draft don't trigger notifications, but updates in Rejected might)
    if (record.status === 'Rejected') {
       const higherUps = await User.find({ role: { $in: ['Director', 'CEO', 'Admin'] } });
       for (const admin of higherUps) {
         await createNotification(
           admin._id,
           req.user.id,
           record._id,
           'Update',
           `${req.user.name} updated a rejected ${record.entityType} request.`
         );
       }
    }

    res.json(record);
  } catch (err) {
    console.error('Error updating record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/records/:id
// @desc    Delete a record
// @access  Private (Owner/Admin)
router.delete('/:id', protect, async (req, res) => {
  try {
    let record = await Record.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });

    // Only owner (if draft) or Admin can delete
    if (record.createdBy.toString() !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Not authorized to delete this record' });
    }

    if (record.status !== 'Draft' && req.user.role !== 'Admin') {
      return res.status(400).json({ message: 'Only draft records can be deleted by users' });
    }

    await Record.findByIdAndDelete(req.params.id);
    
    // Also delete associated notifications
    await Notification.deleteMany({ record: req.params.id });

    res.json({ message: 'Record removed successfully' });
  } catch (err) {
    console.error('Error deleting record:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
