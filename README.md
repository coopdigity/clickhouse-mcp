# ClickHouse MCP Server

A lightweight MCP (Model Context Protocol) server for ClickHouse database access. Provides tools for listing databases/tables, describing schemas, querying data, and basic DDL operations.

## Tools

| Tool | Description |
|------|-------------|
| `list_databases` | List all ClickHouse databases |
| `list_tables` | List tables in a database with engine, row count, and size |
| `describe_table` | Show columns, types, defaults, and comments for a table |
| `read_data` | Run a SELECT query (read-only, with default LIMIT 100) |
| `run_query` | Run any SQL statement (DDL, DML, SELECT) |
| `create_table` | Create a new table |
| `drop_table` | Drop a table |
| `insert_data` | Insert rows as JSON objects |

## Configuration

Environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `CLICKHOUSE_HOST` | ClickHouse server hostname | `localhost` |
| `CLICKHOUSE_PORT` | HTTP port | `8123` |
| `CLICKHOUSE_USER` | Username | `default` |
| `CLICKHOUSE_PASSWORD` | Password | (empty) |
| `CLICKHOUSE_DATABASE` | Default database | `default` |
| `CLICKHOUSE_TIMEOUT` | Request timeout (ms) | `30000` |

## Usage

```bash
npm install
npm run build
npm start
```

## MCP Configuration

Add to `.mcp.json`:

```json
{
  "mcpServers": {
    "clickhouse": {
      "command": "node",
      "args": ["path/to/tool.clickhouse-mcp/dist/index.js"],
      "env": {
        "CLICKHOUSE_HOST": "your-host",
        "CLICKHOUSE_PORT": "8123",
        "CLICKHOUSE_USER": "your-user",
        "CLICKHOUSE_PASSWORD": "your-password"
      }
    }
  }
}
```

## Tech Stack

- TypeScript
- `@modelcontextprotocol/sdk` 1.12.1
- `@clickhouse/client` 1.8.1
