const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const userRoutes = require('../routes/users');
const User = require('../models/User');
const auth = require('../middleware/auth');

// Mock auth middleware
jest.mock('../middleware/auth', () => (req, res, next) => {
  req.user = { id: 'admin_id', role: 'Admin' };
  next();
});

const app = express();
app.use(express.json());
app.use('/api/users', userRoutes);

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await User.deleteMany({});
});

describe('User API Endpoints', () => {
  test('GET /api/users should return all non-deleted users', async () => {
    await User.create([
      { name: 'User 1', email: 'u1@test.com', username: 'u1', password: 'password', isDeleted: false },
      { name: 'User 2', email: 'u2@test.com', username: 'u2', password: 'password', isDeleted: true }
    ]);

    const res = await request(app).get('/api/users');
    expect(res.statusCode).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].name).toBe('User 1');
  });

  test('POST /api/users should create a new user', async () => {
    const newUser = {
      name: 'New User',
      email: 'new@test.com',
      username: 'newuser',
      role: 'Employee',
      departmentId: 'dept1'
    };

    const res = await request(app).post('/api/users').send(newUser);
    expect(res.statusCode).toBe(201);
    expect(res.body.name).toBe('New User');
    
    const user = await User.findOne({ email: 'new@test.com' });
    expect(user).toBeTruthy();
    expect(user.auditLog.length).toBe(1);
    expect(user.auditLog[0].action).toBe('Create');
  });

  test('PUT /api/users/:id should update a user', async () => {
    const user = await User.create({ name: 'Old Name', email: 'old@test.com', username: 'old', password: 'password' });

    const res = await request(app)
      .put(`/api/users/${user._id}`)
      .send({ name: 'New Name' });

    expect(res.statusCode).toBe(200);
    expect(res.body.name).toBe('New Name');

    const updatedUser = await User.findById(user._id);
    expect(updatedUser.auditLog.length).toBe(1);
    expect(updatedUser.auditLog[0].action).toBe('Update');
  });

  test('DELETE /api/users/:id should soft delete a user', async () => {
    const user = await User.create({ name: 'To Delete', email: 'del@test.com', username: 'del', password: 'password' });

    const res = await request(app).delete(`/api/users/${user._id}`);
    expect(res.statusCode).toBe(200);

    const deletedUser = await User.findById(user._id);
    expect(deletedUser.isDeleted).toBe(true);
    expect(deletedUser.auditLog.length).toBe(1);
    expect(deletedUser.auditLog[0].action).toBe('Soft Delete');
  });
});