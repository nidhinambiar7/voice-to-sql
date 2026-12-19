const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const axios = require('axios');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// PostgreSQL connection
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'voice_to_sql_db',
  password: process.env.DB_PASSWORD || 'your_password',
  port: process.env.DB_PORT || 5432,
});

// Ollama configuration
const OLLAMA_BASE_URL = 'http://localhost:11434';

// Enhanced SQL safety validation
function validateSQL(sqlQuery) {
  const query = sqlQuery.toLowerCase().trim();
  
  // Only allow SELECT queries
  if (!query.startsWith('select')) {
    throw new Error('Only SELECT queries are allowed for security');
  }
  
  // Block dangerous operations
  const dangerousKeywords = ['delete', 'drop', 'truncate', 'alter', 'create', 'insert', 'update'];
  
  for (const keyword of dangerousKeywords) {
    const dangerousPattern = new RegExp(`\\b${keyword}\\b`, 'i');
    if (dangerousPattern.test(query)) {
      throw new Error(`Dangerous operation '${keyword}' is not allowed`);
    }
  }
  
  // Check for SQL injection patterns
  const suspiciousPatterns = [
    /;\s*(drop|delete|truncate|alter|create|insert|update)/i,
    /union\s+select/i,
    /\/\*.*\*\//,
    /--(?!\s*$)/,
    /xp_/i,
    /sp_/i,
    /exec\s*\(/i,
    /execute\s*\(/i
  ];
  
  for (const pattern of suspiciousPatterns) {
    if (pattern.test(sqlQuery)) {
      throw new Error('Potentially unsafe SQL pattern detected');
    }
  }
  
  return true;
}

// Enhanced Ollama function with complex query support
async function generateSQLWithOllama(naturalLanguageQuery) {
  const prompt = `You are an expert SQL query generator. Convert natural language to PostgreSQL queries ONLY. Return ONLY the SQL query, no explanations or formatting.

Database Schema:
- customers: id (INTEGER), name (VARCHAR), email (VARCHAR), created_at (TIMESTAMP), last_login (TIMESTAMP)
- orders: id (INTEGER), customer_id (INTEGER), total (DECIMAL), created_at (TIMESTAMP)
- products: id (INTEGER), name (VARCHAR), price (DECIMAL), category (VARCHAR)
- order_items: id (INTEGER), order_id (INTEGER), product_id (INTEGER), quantity (INTEGER), price (DECIMAL), created_at (TIMESTAMP)

Relationships:
- orders.customer_id → customers.id
- order_items.order_id → orders.id
- order_items.product_id → products.id

Important Rules:
1. Always use proper JOINs for related tables
2. Use aggregate functions (COUNT, SUM, AVG, MAX, MIN) when appropriate
3. Always add LIMIT clause for safety (max 1000)
4. Use proper WHERE conditions
5. Format dates correctly for PostgreSQL

Complex Query Examples:

"Show customers who bought more than $100 worth of products"
SELECT DISTINCT c.id, c.name, c.email, SUM(o.total) as total_spent
FROM customers c
JOIN orders o ON c.id = o.customer_id
GROUP BY c.id, c.name, c.email
HAVING SUM(o.total) > 100
ORDER BY total_spent DESC
LIMIT 100;

"Find products in electronics category under $50"
SELECT id, name, price, category
FROM products
WHERE category = 'electronics' AND price < 50
ORDER BY price ASC
LIMIT 100;

"Show top 5 customers by total orders"
SELECT c.name, c.email, COUNT(o.id) as order_count, SUM(o.total) as total_spent
FROM customers c
JOIN orders o ON c.id = o.customer_id
GROUP BY c.id, c.name, c.email
ORDER BY order_count DESC
LIMIT 5;

"What products were bought in the last month"
SELECT DISTINCT p.name, p.category, p.price, SUM(oi.quantity) as total_sold
FROM products p
JOIN order_items oi ON p.id = oi.product_id
JOIN orders o ON oi.order_id = o.id
WHERE o.created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY p.id, p.name, p.category, p.price
ORDER BY total_sold DESC
LIMIT 100;

"Show customers who haven't ordered in 30 days"
SELECT c.id, c.name, c.email, MAX(o.created_at) as last_order
FROM customers c
LEFT JOIN orders o ON c.id = o.customer_id
GROUP BY c.id, c.name, c.email
HAVING MAX(o.created_at) < CURRENT_DATE - INTERVAL '30 days' OR MAX(o.created_at) IS NULL
ORDER BY last_order DESC NULLS LAST
LIMIT 100;

"Average order value by customer"
SELECT c.name, c.email, AVG(o.total) as avg_order_value, COUNT(o.id) as order_count
FROM customers c
JOIN orders o ON c.id = o.customer_id
GROUP BY c.id, c.name, c.email
ORDER BY avg_order_value DESC
LIMIT 100;

"Most popular products by quantity sold"
SELECT p.name, p.category, SUM(oi.quantity) as total_quantity, COUNT(DISTINCT oi.order_id) as order_count
FROM products p
JOIN order_items oi ON p.id = oi.product_id
GROUP BY p.id, p.name, p.category
ORDER BY total_quantity DESC
LIMIT 20;

"Monthly sales revenue"
SELECT 
  DATE_TRUNC('month', created_at) as month,
  SUM(total) as monthly_revenue,
  COUNT(*) as order_count
FROM orders
GROUP BY DATE_TRUNC('month', created_at)
ORDER BY month DESC
LIMIT 12;

"Customers with no orders"
SELECT c.id, c.name, c.email, c.created_at
FROM customers c
LEFT JOIN orders o ON c.id = o.customer_id
WHERE o.id IS NULL
ORDER BY c.created_at DESC
LIMIT 100;

"Products never ordered"
SELECT p.id, p.name, p.price, p.category
FROM products p
LEFT JOIN order_items oi ON p.id = oi.product_id
WHERE oi.product_id IS NULL
ORDER BY p.price DESC
LIMIT 100;

Query: ${naturalLanguageQuery}
SQL:`;

  try {
    const response = await axios.post(`${OLLAMA_BASE_URL}/api/generate`, {
      model: 'llama3.2:3b',
      prompt: prompt,
      stream: false,
      options: {
        temperature: 0.1,
        top_p: 0.9,
        max_tokens: 200,
        stop: ['\n\n', 'Query:', 'Examples:', 'Database', 'Schema:']
      }
    });

    let sqlQuery = response.data.response.trim();
    
    // Clean up the response
    sqlQuery = sqlQuery.replace(/```sql\n?/g, '').replace(/```\n?/g, '').trim();
    sqlQuery = sqlQuery.replace(/^(The SQL query.*?is:?\s*)/i, '');
    sqlQuery = sqlQuery.replace(/^(Here.*?query:?\s*)/i, '');
    sqlQuery = sqlQuery.replace(/^(SQL:?\s*)/i, '');
    sqlQuery = sqlQuery.replace(/^(Answer:?\s*)/i, '');
    
    // Handle multi-line queries - take until first semicolon or end
    const lines = sqlQuery.split('\n');
    let cleanQuery = '';
    
    for (const line of lines) {
      cleanQuery += line + ' ';
      if (line.trim().endsWith(';')) {
        break;
      }
    }
    
    sqlQuery = cleanQuery.trim();
    
    // Remove any trailing explanatory text after semicolon
    if (sqlQuery.includes(';')) {
      sqlQuery = sqlQuery.split(';')[0] + ';';
    }
    
    // Validate basic structure
    if (!sqlQuery || sqlQuery.length < 10) {
      throw new Error('Generated SQL query is too short or empty');
    }
    
    if (!sqlQuery.toUpperCase().startsWith('SELECT')) {
      throw new Error('Generated query does not start with SELECT');
    }
    
    // Ensure semicolon at end
    if (!sqlQuery.endsWith(';')) {
      sqlQuery += ';';
    }
    
    // Add LIMIT if not present for safety
    if (!sqlQuery.toUpperCase().includes('LIMIT') && !sqlQuery.toUpperCase().includes('COUNT(*)')) {
      sqlQuery = sqlQuery.slice(0, -1) + ' LIMIT 100;';
    }
    
    console.log('Generated SQL:', sqlQuery);
    return sqlQuery;
    
  } catch (error) {
    console.error('Error calling Ollama:', error.message);
    if (error.code === 'ECONNREFUSED') {
      throw new Error('Ollama service is not running. Please start Ollama with: ollama serve');
    }
    throw new Error('Failed to generate SQL query: ' + error.message);
  }
}

// Enhanced query execution with timeout
async function executeQuerySafely(sqlQuery, timeoutMs = 30000) {
  return new Promise(async (resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Query execution timeout'));
    }, timeoutMs);
    
    try {
      const result = await pool.query(sqlQuery);
      clearTimeout(timeout);
      resolve(result);
    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
}

// Test endpoint
app.get('/api/test', (req, res) => {
  res.json({ 
    message: 'Voice-to-SQL API is running with Ollama - Complex Query Support!',
    timestamp: new Date().toISOString(),
    version: '2.0.0',
    features: ['Basic SELECT', 'JOINs', 'Aggregates', 'WHERE clauses', 'Complex conditions']
  });
});

// Main query endpoint - Enhanced for complex queries
app.post('/api/query', async (req, res) => {
  try {
    const { naturalLanguage } = req.body;
    
    if (!naturalLanguage) {
      return res.status(400).json({ error: 'Natural language query is required' });
    }

    // Basic input validation
    if (naturalLanguage.length > 1000) {
      return res.status(400).json({ error: 'Query too long. Please keep it under 1000 characters.' });
    }

    console.log('Received natural language query:', naturalLanguage);
    
    // If it's already a SQL query, validate and use it directly
    let sqlQuery;
    if (naturalLanguage.toLowerCase().trim().startsWith('select')) {
      sqlQuery = naturalLanguage.trim();
      console.log('Using direct SQL query:', sqlQuery);
    } else {
      // Generate SQL using Ollama
      sqlQuery = await generateSQLWithOllama(naturalLanguage);
      console.log('Generated SQL:', sqlQuery);
    }
    
    // Validate SQL safety
    validateSQL(sqlQuery);
    
    // Execute the SQL query with timeout
    const startTime = Date.now();
    const result = await executeQuerySafely(sqlQuery, 30000);
    const executionTime = Date.now() - startTime;
    
    // Log successful execution
    console.log(`Query executed successfully. Rows returned: ${result.rowCount}, Time: ${executionTime}ms`);
    
    // Analyze query complexity
    const queryComplexity = analyzeQueryComplexity(sqlQuery);
    
    res.json({
      success: true,
      naturalLanguage,
      generatedSQL: sqlQuery,
      results: result.rows,
      rowCount: result.rowCount,
      executionTime: executionTime,
      queryComplexity,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error processing query:', error);
    
    // Enhanced error categorization
    let errorType = 'unknown';
    let userMessage = 'An unexpected error occurred';
    
    if (error.message.includes('Only SELECT queries are allowed')) {
      errorType = 'security';
      userMessage = 'Only SELECT queries are allowed for security reasons.';
    } else if (error.message.includes('Dangerous operation')) {
      errorType = 'security';
      userMessage = 'Query contains potentially dangerous operations.';
    } else if (error.message.includes('unsafe SQL pattern')) {
      errorType = 'security';
      userMessage = 'Query contains potentially unsafe SQL patterns.';
    } else if (error.message.includes('Ollama service')) {
      errorType = 'ollama_connection';
      userMessage = 'AI service is not available. Please make sure Ollama is running.';
    } else if (error.message.includes('timeout')) {
      errorType = 'timeout';
      userMessage = 'Query took too long to execute. Please try a simpler query.';
    } else if (error.message.includes('syntax error')) {
      errorType = 'sql_syntax';
      userMessage = 'The SQL query has syntax errors. Please try rephrasing your request.';
    } else if (error.message.includes('relation') && error.message.includes('does not exist')) {
      errorType = 'table_not_found';
      userMessage = 'Referenced table does not exist. Available tables: customers, orders, products, order_items.';
    } else if (error.message.includes('column') && error.message.includes('does not exist')) {
      errorType = 'column_not_found';
      userMessage = 'Referenced column does not exist. Please check the table schema.';
    } else if (error.code === 'ECONNREFUSED') {
      errorType = 'connection';
      userMessage = 'Cannot connect to the database. Please check if the database is running.';
    } else if (error.message.includes('Could not extract valid SQL') || error.message.includes('Generated SQL query is too short')) {
      errorType = 'sql_generation';
      userMessage = 'Could not generate valid SQL from your request. Please try rephrasing.';
    }
    
    res.status(500).json({ 
      error: userMessage,
      errorType,
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
      timestamp: new Date().toISOString()
    });
  }
});

// Function to analyze query complexity
function analyzeQueryComplexity(sqlQuery) {
  const query = sqlQuery.toLowerCase();
  const complexity = {
    level: 'simple',
    features: [],
    score: 0
  };
  
  // Check for various SQL features
  if (query.includes('join')) {
    complexity.features.push('JOINs');
    complexity.score += 2;
  }
  
  if (query.includes('group by')) {
    complexity.features.push('GROUP BY');
    complexity.score += 2;
  }
  
  if (query.includes('having')) {
    complexity.features.push('HAVING');
    complexity.score += 2;
  }
  
  if (query.includes('order by')) {
    complexity.features.push('ORDER BY');
    complexity.score += 1;
  }
  
  if (query.match(/\b(sum|count|avg|max|min)\b/)) {
    complexity.features.push('Aggregate Functions');
    complexity.score += 1;
  }
  
  if (query.includes('where')) {
    complexity.features.push('WHERE clause');
    complexity.score += 1;
  }
  
  if (query.includes('distinct')) {
    complexity.features.push('DISTINCT');
    complexity.score += 1;
  }
  
  if (query.includes('left join') || query.includes('right join') || query.includes('full join')) {
    complexity.features.push('Outer JOINs');
    complexity.score += 1;
  }
  
  if (query.includes('subquery') || query.match(/\(\s*select/)) {
    complexity.features.push('Subqueries');
    complexity.score += 3;
  }
  
  // Determine complexity level
  if (complexity.score >= 5) {
    complexity.level = 'complex';
  } else if (complexity.score >= 2) {
    complexity.level = 'moderate';
  }
  
  return complexity;
}

// Get sample complex queries for testing
app.get('/api/sample-queries', (req, res) => {
  const sampleQueries = [
    {
      category: 'Basic',
      queries: [
        'Show me all customers',
        'List all products',
        'Show recent orders'
      ]
    },
    {
      category: 'Aggregates',
      queries: [
        'Count total customers',
        'Average order value',
        'Total revenue this month'
      ]
    },
    {
      category: 'JOINs',
      queries: [
        'Show customers with their orders',
        'List products and their total sales',
        'Find customers who bought electronics'
      ]
    },
    {
      category: 'Complex',
      queries: [
        'Show customers who bought more than $100 worth of products',
        'Find top 5 customers by total orders',
        'Products never ordered',
        'Monthly sales revenue',
        'Customers who haven\'t ordered in 30 days'
      ]
    },
    {
      category: 'Analytics',
      queries: [
        'Most popular products by quantity sold',
        'Customer lifetime value',
        'Products in electronics category under $50',
        'Average order value by customer'
      ]
    }
  ];
  
  res.json({
    message: 'Sample queries for testing complex functionality',
    queries: sampleQueries,
    timestamp: new Date().toISOString()
  });
});

// Database connection test
app.get('/api/db-test', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() as current_time, version() as db_version');
    res.json({ 
      message: 'Database connected successfully', 
      timestamp: result.rows[0].current_time,
      version: result.rows[0].db_version
    });
  } catch (error) {
    res.status(500).json({ 
      error: 'Database connection failed', 
      details: error.message 
    });
  }
});

// Get table schema info
app.get('/api/schema', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT table_name, column_name, data_type, is_nullable
      FROM information_schema.columns 
      WHERE table_schema = 'public' 
      ORDER BY table_name, ordinal_position
    `);
    
    // Group by table for better formatting
    const schema = {};
    result.rows.forEach(row => {
      if (!schema[row.table_name]) {
        schema[row.table_name] = [];
      }
      schema[row.table_name].push({
        column: row.column_name,
        type: row.data_type,
        nullable: row.is_nullable === 'YES'
      });
    });
    
    res.json(schema);
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch schema', 
      details: error.message 
    });
  }
});

// Get sample data for testing
app.get('/api/sample-data', async (req, res) => {
  try {
    const queries = [
      'SELECT COUNT(*) as count, \'customers\' as table_name FROM customers',
      'SELECT COUNT(*) as count, \'orders\' as table_name FROM orders',
      'SELECT COUNT(*) as count, \'products\' as table_name FROM products',
      'SELECT COUNT(*) as count, \'order_items\' as table_name FROM order_items'
    ];
    
    const results = [];
    for (const query of queries) {
      try {
        const result = await pool.query(query);
        results.push(result.rows[0]);
      } catch (error) {
        results.push({ count: 0, table_name: query.split('\'')[1], error: 'Table not found' });
      }
    }
    
    res.json({
      message: 'Sample data counts',
      tables: results
    });
  } catch (error) {
    res.status(500).json({ 
      error: 'Failed to fetch sample data', 
      details: error.message 
    });
  }
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    // Check database
    await pool.query('SELECT 1');
    
    // Check Ollama
    const ollamaResponse = await axios.get(`${OLLAMA_BASE_URL}/api/tags`);
    
    res.json({
      status: 'healthy',
      services: {
        database: 'connected',
        ollama: 'running',
        models: ollamaResponse.data.models?.map(m => m.name) || []
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Debug endpoint to test SQL validation
app.post('/api/test-sql', async (req, res) => {
  try {
    const { sqlQuery } = req.body;
    
    if (!sqlQuery) {
      return res.status(400).json({ error: 'SQL query is required' });
    }
    
    console.log('Testing SQL query:', sqlQuery);
    
    // Test validation
    validateSQL(sqlQuery);
    
    // Analyze complexity
    const complexity = analyzeQueryComplexity(sqlQuery);
    
    // Test execution
    const startTime = Date.now();
    const result = await executeQuerySafely(sqlQuery, 5000);
    const executionTime = Date.now() - startTime;
    
    res.json({
      success: true,
      sqlQuery: sqlQuery,
      results: result.rows,
      rowCount: result.rowCount,
      executionTime: executionTime,
      complexity: complexity,
      message: 'SQL query is valid and executed successfully'
    });
    
  } catch (error) {
    console.error('SQL test error:', error);
    res.status(500).json({
      error: error.message,
      sqlQuery: req.body.sqlQuery,
      timestamp: new Date().toISOString()
    });
  }
});

// Test Ollama generation endpoint
app.post('/api/test-ollama', async (req, res) => {
  try {
    const { naturalLanguage } = req.body;
    
    if (!naturalLanguage) {
      return res.status(400).json({ error: 'Natural language query is required' });
    }
    
    console.log('Testing Ollama generation for:', naturalLanguage);
    
    const sqlQuery = await generateSQLWithOllama(naturalLanguage);
    const complexity = analyzeQueryComplexity(sqlQuery);
    
    res.json({
      success: true,
      naturalLanguage,
      generatedSQL: sqlQuery,
      complexity,
      message: 'SQL generated successfully'
    });
    
  } catch (error) {
    console.error('Ollama test error:', error);
    res.status(500).json({
      error: error.message,
      naturalLanguage: req.body.naturalLanguage,
      timestamp: new Date().toISOString()
    });
  }
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});

app.listen(port, () => {
  console.log(`🚀 Server running on port ${port}`);
  console.log(`📊 Database: ${process.env.DB_NAME || 'voice_to_sql_db'}`);
  console.log(`🤖 Ollama: ${OLLAMA_BASE_URL}`);
  console.log(`🔗 Test API: http://localhost:${port}/api/test`);
  console.log(`💾 Health check: http://localhost:${port}/api/health`);
  console.log(`🔍 DB Test: http://localhost:${port}/api/db-test`);
  console.log(`📋 Schema: http://localhost:${port}/api/schema`);
  console.log(`🧪 SQL Test: POST http://localhost:${port}/api/test-sql`);
  console.log(`🤖 Ollama Test: POST http://localhost:${port}/api/test-ollama`);
  console.log(`📝 Sample Queries: http://localhost:${port}/api/sample-queries`);
  console.log(`✨ Complex Query Support: JOINs, Aggregates, WHERE clauses, Analytics`);
});