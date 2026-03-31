import type { GlyphSignal, TaskRequest } from "./contracts.js";

const APP_GLYPH_MAP: Record<string, string[]> = {
  general: ["REPLY", "CONTEXT", "CARE"],
  browser: ["DOMAIN_BROWSER", "CAUTION", "OPEN_LOOP"],
  code: ["DOMAIN_CODE", "VERIFY", "CONTEXT"],
  contracts: ["DOMAIN_CONTRACT", "BOUNDARY", "CARE"],
  mail: ["DOMAIN_MAIL", "BOUNDARY", "CARE"],
  voice: ["DOMAIN_VOICE", "CARE", "CAUTION"],
  safety: ["STOP", "CAUTION", "CARE"],
};

export function buildGlyphPacket(request: TaskRequest, appId = "general"): GlyphSignal[] {
  const text = request.input.text.toLowerCase();
  const packet: GlyphSignal[] = [
    { glyphId: "GLYPH_BREATH", weight: 1, source: "policy" },
    { glyphId: "GLYPH_CARE", weight: 1, source: "policy" },
    ...((APP_GLYPH_MAP[appId] || APP_GLYPH_MAP.general).map((glyphId) => ({
      glyphId,
      weight: 0.8,
      source: "app" as const,
    }))),
  ];

  if (text.includes("email") || text.includes("gmail") || text.includes("inbox")) {
    packet.push({ glyphId: "DOMAIN_MAIL", weight: 0.95, source: "lexical" });
  }
  if (text.includes("contract") || text.includes("docx")) {
    packet.push({ glyphId: "DOMAIN_CONTRACT", weight: 0.95, source: "lexical" });
  }
  if (text.includes("code") || text.includes("repo") || text.includes("bug")) {
    packet.push({ glyphId: "DOMAIN_CODE", weight: 0.95, source: "lexical" });
  }
  if (text.includes("browser") || text.includes("site") || text.includes("website")) {
    packet.push({ glyphId: "DOMAIN_BROWSER", weight: 0.95, source: "lexical" });
  }
  if (text.includes("voice")) {
    packet.push({ glyphId: "DOMAIN_VOICE", weight: 0.95, source: "lexical" });
  }
  if (text.includes("approve") || text.includes("review")) {
    packet.push({ glyphId: "AWAITING_APPROVAL", weight: 0.9, source: "workflow" });
  }

  return packet;
}
