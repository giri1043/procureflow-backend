const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

const connectDB = require('./config/db');
const mongoose = require('mongoose');

dotenv.config();

// Connect to Database
const startServer = async () => {
  try {
    await connectDB();

    // Check for clear-db flag
    if (process.argv.includes('--clear-db')) {
      console.log('Clear-db flag detected. Initializing clean database state...');
      const collections = await mongoose.connection.db.listCollections().toArray();
      for (const collection of collections) {
        await mongoose.connection.db.dropCollection(collection.name);
        console.log(`- Dropped collection: ${collection.name}`);
      }
      console.log('Database cleared successfully.');
    }
    
    const app = express();

    // Middleware
    app.use(cors({
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'x-auth-token', 'Authorization'],
      credentials: true
    }));
    app.use(express.json());

    // Request logging middleware
    app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
      next();
    });

    // Routes
    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/users', require('./routes/users'));
    app.use('/api/masters', require('./routes/masters'));
    app.use('/api/records', require('./routes/records'));
    app.use('/api/notifications', require('./routes/notifications'));
    app.use('/api/options', require('./routes/options'));

    // Health Check Endpoint for container orchestration
    app.get('/health', (req, res) => {
      res.status(200).json({ 
        status: 'UP', 
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      });
    });

    // Root endpoint
    app.get('/', (req, res) => {
      res.send('ProcureFlow API is running...');
    });

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => console.log(`Server started on port ${PORT}`));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
};

startServer();

