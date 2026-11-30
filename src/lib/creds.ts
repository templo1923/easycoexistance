import { easy } from "./easy";
import type { Connection } from "./db/schema";

export async function getCredentials(conn: Connection) {
  if (!conn.tokenReady) {
    const err = new Error("token_ready es false: hay que reconectar el número");
    (err as { status?: number }).status = 409;
    throw err;
  }
  const full = await easy.getConnection(conn.easyConnectionId, true);
  if (!full.credentials?.access_token) {
    const err = new Error("Easy no entregó access_token");
    (err as { status?: number }).status = 409;
    throw err;
  }
  return full.credentials;
}
