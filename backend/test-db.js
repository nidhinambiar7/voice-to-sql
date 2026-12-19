// Create this file as: backend/test-db.js
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function testDatabase() {
  try {
    console.log('🔍 Testing database connection...');
    
    // Test connection
    const client = await pool.connect();
    console.log('✅ Database connected successfully!');
    
    // Test query
    const result = await client.query(`
      SELECT 'Customers' as table_name, COUNT(*) as record_count FROM customers
      UNION ALL
      SELECT 'Products' as table_name, COUNT(*) as record_count FROM products  
      UNION ALL
      SELECT 'Orders' as table_name, COUNT(*) as record_count FROM orders;
    `);
    
    console.log('📊 Database contents:');
    result.rows.forEach(row => {
      console.log(`  ${row.table_name}: ${row.record_count} records`);
    });
    
    client.release();
    console.log('🎉 Database test completed successfully!');
    
  } catch (err) {
    console.error('❌ Database test failed:', err.message);
    console.error('Full error:', err);
  } finally {
    pool.end();
  }
}

testDatabase();