const express = require('express');
const router = express.Router();
const User = require('../models/User');
const auth = require('../middleware/auth');

const { body, param, validationResult } = require('express-validator');

// Validation middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(err => ({ field: err.param, message: err.msg })) });
  }
  next();
};

// @desc    Get all users
// @route   GET /api/users
// @access  Private (Admin)
router.get('/', auth, async (req, res) => {
  if (!['SuperAdmin', 'Admin'].includes(req.user.role)) {
    return res.status(403).json({ msg: 'Not authorized' });
  }

  try {
    const users = await User.find({ isDeleted: false }).select('-password');
    res.json(users);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @desc    Update a user
// @route   PUT /api/users/:id
// @access  Private (Admin)
router.put('/:id', [
  auth,
  param('id').isMongoId().withMessage('Invalid ID'),
  body('email').optional().isEmail().normalizeEmail(),
  validate
], async (req, res) => {
  if (!['SuperAdmin', 'Admin'].includes(req.user.role)) {
    return res.status(403).json({ msg: 'Not authorized' });
  }

  try {
    let user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ msg: 'User not found' });
    
    const { name, email, username, phone, role, departmentId, employeeId, status, password } = req.body;
    
    if (email && email !== user.email) {
      const emailTaken = await User.findOne({ email });
      if (emailTaken) return res.status(400).json({ message: 'Email already taken' });
      user.email = email;
    }
    if (username && username !== user.username) {
      const usernameTaken = await User.findOne({ username });
      if (usernameTaken) return res.status(400).json({ message: 'Username already taken' });
      user.username = username;
    }

    if (name) user.name = name;
    if (phone) user.phone = phone;
    if (role) user.role = role;
    if (departmentId) user.departmentId = departmentId;
    if (employeeId) user.employeeId = employeeId;
    if (status) user.status = status;
    if (password) user.password = password;

    user.auditLog.push({
      action: 'Update',
      performedBy: req.user.id,
      details: req.body
    });

    await user.save();
    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @desc    Soft delete a user
// @route   DELETE /api/users/:id
// @access  Private (Admin)
router.delete('/:id', [
  auth,
  param('id').isMongoId().withMessage('Invalid ID'),
  validate
], async (req, res) => {
  if (!['SuperAdmin', 'Admin'].includes(req.user.role)) {
    return res.status(403).json({ msg: 'Not authorized' });
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ msg: 'User not found' });

    user.isDeleted = true;
    user.deletedAt = new Date();
    user.auditLog.push({
      action: 'Soft Delete',
      performedBy: req.user.id
    });

    await user.save();
    res.json({ msg: 'User removed' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @desc    Create a user
// @route   POST /api/users
// @access  Private (Admin)
router.post('/', [
  auth,
  body('name').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  validate
], async (req, res) => {
  if (!['SuperAdmin', 'Admin'].includes(req.user.role)) {
    return res.status(403).json({ msg: 'Not authorized' });
  }

  const { name, email, username, phone, password, role, departmentId, employeeId, status } = req.body;

  try {
    let userByEmail = await User.findOne({ email });
    if (userByEmail) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const finalUsername = username || email.split('@')[0];
    let userByUsername = await User.findOne({ username: finalUsername });
    if (userByUsername) {
      return res.status(400).json({ message: 'Username already exists' });
    }

    const user = new User({
      name,
      email,
      username: finalUsername,
      phone,
      password: password || 'password123',
      role,
      departmentId,
      employeeId,
      status: status || 'approved'
    });

    user.auditLog.push({
      action: 'Create',
      performedBy: req.user.id
    });

    await user.save();
    res.status(201).json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

module.exports = router;
