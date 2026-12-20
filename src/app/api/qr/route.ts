import QRCode from "qrcode";
import { fail } from "@/lib/api";

/** Generates a QR code PNG for check in passes and invitation links. */
export async function GET(req: Request) {
  const text = new URL(req.url).searchParams.get("text");
  if (!text || text.length > 500) return fail(400, "Provide text up to 500 characters.");
  const png = await QRCode.toBuffer(text, { type: "png", width: 360, margin: 1, color: { dark: "#2a1638", light: "#ffffff" }, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
