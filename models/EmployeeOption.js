const mongoose = require('mongoose');

const EmployeeOptionSchema = new mongoose.Schema({
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'OptionCategory', required: true },
  name: { type: String, required: true },
  value: { type: String, required: true },
  description: { type: String },
  departmentId: { type: String, required: true }, // Mapped from MasterData (department category)
  type: { 
    type: String, 
    enum: ['Task', 'Feature', 'Dashboard Action', 'Dropdown Value', 'Workflow Step'],
    required: true 
  },
  createdAt: { type: Date, default: Date.now },
});

EmployeeOptionSchema.index({ category: 1, name: 1, departmentId: 1 }, { unique: true });

module.exports = mongoose.model('EmployeeOption', EmployeeOptionSchema);
