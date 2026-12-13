// Just enough of Cloudflare's D1 types to type-check the Worker's sync routes
// under test (the Worker itself uses @cloudflare/workers-types in push/).
interface D1Result {
  meta: { changes: number };
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
}
