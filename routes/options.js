const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const OptionCategory = require('../models/OptionCategory');
const EmployeeOption = require('../models/EmployeeOption');
const User = require('../models/User');

// Helper to check if user is admin
const isAdmin = (req) => ['SuperAdmin', 'Admin'].includes(req.user.role);

// @route   POST /api/options/categories
// @desc    Create a new option category
// @access  Private/Admin
router.post('/categories', auth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ message: 'Not authorized' });
  try {
    const { name, description } = req.body;
    const category = new OptionCategory({ name, description });
    await category.save();
    res.status(201).json(category);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @route   GET /api/options/categories
// @desc    Get all option categories
// @access  Private
router.get('/categories', auth, async (req, res) => {
  try {
    const categories = await OptionCategory.find();
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   POST /api/options
// @desc    Create a new employee option
// @access  Private/Admin
router.post('/', auth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ message: 'Not authorized' });
  try {
    const { category, name, value, description, departmentId, type } = req.body;
    const option = new EmployeeOption({ category, name, value, description, departmentId, type });
    await option.save();
    res.status(201).json(option);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @route   GET /api/options
// @desc    Get all employee options (filtered by department if requested)
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const query = {};
    if (req.query.departmentId) {
      query.departmentId = req.query.departmentId;
    }
    const options = await EmployeeOption.find(query).populate('category');
    res.json(options);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   PUT /api/options/:id
// @desc    Update an employee option
// @access  Private/Admin
router.put('/:id', auth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ message: 'Not authorized' });
  try {
    const { category, name, value, description, departmentId, type } = req.body;
    const option = await EmployeeOption.findByIdAndUpdate(
      req.params.id,
      { category, name, value, description, departmentId, type },
      { new: true }
    );
    if (!option) return res.status(404).json({ message: 'Option not found' });
    res.json(option);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @route   DELETE /api/options/:id
// @desc    Delete an employee option
// @access  Private/Admin
router.delete('/:id', auth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ message: 'Not authorized' });
  try {
    const option = await EmployeeOption.findByIdAndDelete(req.params.id);
    if (!option) return res.status(404).json({ message: 'Option not found' });
    res.json({ message: 'Option deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @route   GET /api/options/my-options
// @desc    Get options for the current user's department
// @access  Private
router.get('/my-options', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const options = await EmployeeOption.find({ departmentId: user.departmentId }).populate('category');
    res.json(options);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   PUT /api/options/assign
// @desc    Assign options to a user, role, or department
// @access  Private/Admin
router.put('/assign', auth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ message: 'Not authorized' });
  try {
    const { optionIds, userId, role, departmentId } = req.body;

    if (userId) {
      await User.findByIdAndUpdate(userId, { $addToSet: { assignedOptions: { $each: optionIds } } });
    } else if (role) {
      await User.updateMany({ role }, { $addToSet: { assignedOptions: { $each: optionIds } } });
    } else if (departmentId) {
      await User.updateMany({ departmentId }, { $addToSet: { assignedOptions: { $each: optionIds } } });
    }

    res.json({ message: 'Options assigned successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
