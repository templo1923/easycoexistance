import { easy } from "./easy";
import { openbsp } from "./openbsp";
import type { Connection } from "./db/schema";

function missingToken(message: string) {
  const err = new Error(message);
  (err as { status?: number }).status = 409;
  return err;
}

export async function getCredentials(conn: Connection) {
  if (!conn.tokenReady) {
    throw missingToken("token_ready es false: hay que reconectar el número");
  }

  if (conn.provider === "openbsp") {
    if (!conn.openbspAddress) throw missingToken("Faltan datos de la conexión. Reconecta el número.");
    const token = await openbsp.getAddressToken(conn.openbspAddress, conn.openbspService || "whatsapp");
    if (!token) throw missingToken("Las credenciales del número no están disponibles.");
    return {
      access_token: token,
      graph_api_base: process.env.META_GRAPH_BASE_URL || "https://graph.facebook.com/v21.0",
      send_endpoint: "https://graph.facebook.com/v21.0/me/messages",
    };
  }

  const full = await easy.getConnection(conn.easyConnectionId!, true);
  if (!full.credentials?.access_token) {
    throw missingToken("Las credenciales del número no están disponibles.");
  }
  return full.credentials;
}
