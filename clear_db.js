const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '.env') });

const clearDatabase = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI;
    if (!mongoURI) {
      console.error('MONGODB_URI is not defined in .env');
      process.exit(1);
    }

    console.log('Connecting to MongoDB for database initialization...');
    await mongoose.connect(mongoURI);
    console.log('Successfully connected to MongoDB.');

    // Get all collection names
    const collections = await mongoose.connection.db.listCollections().toArray();
    
    if (collections.length === 0) {
      console.log('Database is already empty. No collections to drop.');
    } else {
      console.log(`Found ${collections.length} collections. Clearing data...`);
      
      for (const collection of collections) {
        await mongoose.connection.db.dropCollection(collection.name);
        console.log(`- Dropped collection: ${collection.name}`);
      }
      
      console.log('All collections have been removed successfully.');
    }

    console.log('Database state initialized successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Error during database initialization:', err.message);
    process.exit(1);
  }
};

clearDatabase();
