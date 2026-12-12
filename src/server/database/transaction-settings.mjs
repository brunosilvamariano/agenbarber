// Transaction-scoped settings also work with PgBouncer transaction pooling.
// No schema or timeout setting is sent in the PostgreSQL startup packet.
export async function beginTransaction(client, schema, statementTimeoutMillis) {
  await client.query("BEGIN");
  await client.query(
    "SELECT set_config('search_path',$1,true), set_config('TimeZone','UTC',true), set_config('statement_timeout',$2,true)",
    [`${schema},public`, String(statementTimeoutMillis)],
  );
}
