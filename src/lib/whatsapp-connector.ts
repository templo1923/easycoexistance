export function newWhatsAppConnector() {
  return process.env.WHATSAPP_CONNECTOR === "easy" ? "easy" : "openbsp";
}
