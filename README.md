# Voice-to-SQL

A full-stack application that lets users ask database questions using **voice or text**, converts the request into PostgreSQL, executes the query, and displays the results in a table.

The frontend is built with React. The Express backend uses Ollama (`llama3.2:3b`) for natural-language-to-SQL generation and PostgreSQL for query execution.

## Features

- Voice input through the browser Web Speech API, with text input as a fallback.
- Natural-language-to-SQL generation using a locally running Ollama model.
- Direct SQL input for read-only `SELECT` queries.
- PostgreSQL query execution and tabular result display.
- API endpoints for database connectivity, schema inspection, sample queries, and health checks.
- Basic SQL validation and query execution timeout.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | React, JavaScript, Axios, CSS, Web Speech API |
| Backend | Node.js, Express, Axios |
| Database | PostgreSQL |
| Local language model | Ollama, Llama 3.2 3B |

## Repository structure

```text
voice-to-sql/
├── backend/
│   ├── server.js
│   ├── test-db.js
│   ├── package.json
│   ├── package-lock.json
│   └── .env.example
├── frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── package-lock.json
├── .gitignore
└── README.md
```

## Prerequisites

Install the following before running the project:

- Node.js and npm
- PostgreSQL
- [Ollama](https://ollama.com/)

Pull the model used by the backend:

```bash
ollama pull llama3.2:3b
```

Start Ollama and make sure its local API is available at `http://localhost:11434`.

## Setup

### 1. Configure PostgreSQL

Create a PostgreSQL database named `voice_to_sql_db` (or use another name and update the environment file). Configure a PostgreSQL user with access to the database.

The SQL-generation prompt currently assumes these tables and columns:

- `customers`: `id`, `name`, `email`, `created_at`, `last_login`
- `orders`: `id`, `customer_id`, `total`, `created_at`
- `products`: `id`, `name`, `price`, `category`
- `order_items`: `id`, `order_id`, `product_id`, `quantity`, `price`, `created_at`

The repository does not currently include a database migration or seed script, so create the tables and add test data in your local database before trying example questions.

### 2. Configure and start the backend

From the repository root:

```bash
cd backend
npm install
```

Create your local environment file by copying the example. On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

On macOS/Linux:

```bash
cp .env.example .env
```

Edit `backend/.env` with your PostgreSQL credentials. Do not commit this file.

Start the API:

```bash
npm run dev
```

The backend runs at `http://localhost:5000` by default. Check `http://localhost:5000/api/test` to verify that the API is responding.

### 3. Start the frontend

Open a second terminal from the repository root:

```bash
cd frontend
npm install
npm start
```

The React application should open at `http://localhost:3000`. The current frontend sends API requests to `http://localhost:5000`.

## Example requests

Try speaking or typing requests such as:

- `Show me all customers`
- `Find products under 50 dollars`
- `Show the top 5 customers by total orders`
- `What products were bought in the last month?`
- `Show monthly sales revenue`

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/test` | Check that the API is running |
| POST | `/api/query` | Generate or accept SQL, execute it, and return results |
| GET | `/api/sample-queries` | Retrieve example prompts |
| GET | `/api/db-test` | Test the PostgreSQL connection |
| GET | `/api/schema` | Retrieve the public database schema |
| GET | `/api/sample-data` | Retrieve row counts for the expected tables |
| GET | `/api/health` | Check database and Ollama availability |
| POST | `/api/test-sql` | Validate and execute a supplied SQL query |
| POST | `/api/test-ollama` | Test natural-language SQL generation |

For `/api/query`, send JSON in this format:

```json
{
  "naturalLanguage": "Show the top 5 customers by total orders"
}
```

## Security notes

This is a learning/demo project, not a production-ready database interface. The backend contains basic SQL checks intended to restrict execution to `SELECT` statements; regular-expression validation is not a complete SQL security boundary. Before deploying or connecting it to sensitive data, use a dedicated PostgreSQL account with read-only permissions, enforce statement timeouts and row limits at the database level, review model-generated SQL, and add stronger parsing/validation and authentication. Keep database credentials in an untracked `.env` file.

## Current limitations

- Browser speech recognition support and behavior depend on the browser; Chrome or Edge is recommended.
- Ollama must be running locally with the configured model.
- The SQL-generation prompt is based on the sample schema above.
- The frontend API URL is currently hard-coded to `http://localhost:5000`.
- Database schema creation and sample-data loading are manual.

## License

No license has been specified yet. Add a license before allowing others to reuse or redistribute the project.
