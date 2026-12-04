import pool, { closeDatabasePool } from '../backend/src/config/database.js';
import { seedDemoData } from './seeds/001_demo_data.js';

async function runSeed() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await seedDemoData(connection);
    await connection.commit();
    console.log('🎉 Database seeding completed successfully.');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Database seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    connection.release();
    await closeDatabasePool();
  }
}

runSeed();
