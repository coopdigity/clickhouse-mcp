import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { z } from "zod";

const client: ClickHouseClient = createClient({
  url: `http://${process.env.CLICKHOUSE_HOST ?? "localhost"}:${process.env.CLICKHOUSE_PORT ?? "8123"}`,
  username: process.env.CLICKHOUSE_USER ?? "default",
  password: process.env.CLICKHOUSE_PASSWORD ?? "",
  database: process.env.CLICKHOUSE_DATABASE ?? "default",
  request_timeout: Number(process.env.CLICKHOUSE_TIMEOUT ?? "30000"),
});

const server = new McpServer({
  name: "mcp-clickhouse",
  version: "1.0.0",
});

// --- Tools ---

server.tool(
  "list_databases",
  "List all ClickHouse databases",
  {},
  async () => {
    const result = await client.query({ query: "SHOW DATABASES", format: "JSONEachRow" });
    const rows = await result.json<{ name: string }>();
    return { content: [{ type: "text", text: rows.map((r) => r.name).join("\n") }] };
  },
);

server.tool(
  "list_tables",
  "List tables in a database",
  {
    database: z.string().optional().describe("Database name (uses current database if omitted)"),
  },
  async ({ database }) => {
    const db = database ?? (process.env.CLICKHOUSE_DATABASE || "default");
    const result = await client.query({
      query: `SELECT name, engine, total_rows, formatReadableSize(total_bytes) as size
              FROM system.tables WHERE database = {db:String} ORDER BY name`,
      query_params: { db },
      format: "JSONEachRow",
    });
    const rows = await result.json<{ name: string; engine: string; total_rows: string; size: string }>();
    const lines = rows.map((r) => `${r.name}  (${r.engine}, ${r.total_rows} rows, ${r.size})`);
    return { content: [{ type: "text", text: lines.join("\n") || "No tables found." }] };
  },
);

server.tool(
  "describe_table",
  "Show columns and types for a table",
  {
    table: z.string().describe("Table name"),
    database: z.string().optional().describe("Database name (uses current database if omitted)"),
  },
  async ({ table, database }) => {
    const db = database ?? (process.env.CLICKHOUSE_DATABASE || "default");
    const result = await client.query({
      query: `SELECT name, type, default_kind, default_expression, comment
              FROM system.columns WHERE database = {db:String} AND table = {table:String} ORDER BY position`,
      query_params: { db, table },
      format: "JSONEachRow",
    });
    const rows = await result.json<{ name: string; type: string; default_kind: string; default_expression: string; comment: string }>();
    const lines = rows.map((r) => {
      let line = `${r.name}  ${r.type}`;
      if (r.default_kind) line += `  ${r.default_kind}=${r.default_expression}`;
      if (r.comment) line += `  -- ${r.comment}`;
      return line;
    });
    return { content: [{ type: "text", text: lines.join("\n") || "Table not found." }] };
  },
);

server.tool(
  "read_data",
  "Run a SELECT query against ClickHouse. Only SELECT statements are allowed.",
  {
    query: z.string().describe("SQL SELECT query"),
    limit: z.number().optional().default(100).describe("Max rows to return (default 100)"),
  },
  async ({ query, limit }) => {
    const trimmed = query.trim().replace(/;$/, "");
    if (!/^SELECT\b/i.test(trimmed)) {
      return { content: [{ type: "text", text: "Error: only SELECT queries are allowed via read_data." }], isError: true };
    }
    const wrapped = /\bLIMIT\b/i.test(trimmed) ? trimmed : `${trimmed} LIMIT ${limit}`;
    const result = await client.query({ query: wrapped, format: "JSONEachRow" });
    const rows = await result.json();
    return { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] };
  },
);

server.tool(
  "create_table",
  "Create a new ClickHouse table",
  {
    query: z.string().describe("Full CREATE TABLE statement"),
  },
  async ({ query }) => {
    const trimmed = query.trim().replace(/;$/, "");
    if (!/^CREATE\s+TABLE\b/i.test(trimmed)) {
      return { content: [{ type: "text", text: "Error: only CREATE TABLE statements are allowed." }], isError: true };
    }
    await client.command({ query: trimmed });
    return { content: [{ type: "text", text: "Table created successfully." }] };
  },
);

server.tool(
  "drop_table",
  "Drop a ClickHouse table",
  {
    table: z.string().describe("Table name"),
    database: z.string().optional().describe("Database name (uses current database if omitted)"),
  },
  async ({ table, database }) => {
    const db = database ?? (process.env.CLICKHOUSE_DATABASE || "default");
    await client.command({ query: `DROP TABLE IF EXISTS ${db}.${table}` });
    return { content: [{ type: "text", text: `Table ${db}.${table} dropped.` }] };
  },
);

server.tool(
  "insert_data",
  "Insert rows into a ClickHouse table",
  {
    table: z.string().describe("Table name"),
    values: z.array(z.record(z.unknown())).describe("Array of row objects to insert"),
  },
  async ({ table, values }) => {
    await client.insert({ table, values, format: "JSONEachRow" });
    return { content: [{ type: "text", text: `Inserted ${values.length} row(s) into ${table}.` }] };
  },
);

server.tool(
  "run_query",
  "Run any ClickHouse SQL statement (DDL, DML, etc.)",
  {
    query: z.string().describe("SQL statement to execute"),
  },
  async ({ query }) => {
    const trimmed = query.trim().replace(/;$/, "");
    if (/^SELECT\b/i.test(trimmed)) {
      const result = await client.query({ query: trimmed, format: "JSONEachRow" });
      const rows = await result.json();
      return { content: [{ type: "text", text: JSON.stringify(rows, null, 2) }] };
    }
    await client.command({ query: trimmed });
    return { content: [{ type: "text", text: "Query executed successfully." }] };
  },
);

// --- Start ---

const transport = new StdioServerTransport();
await server.connect(transport);
