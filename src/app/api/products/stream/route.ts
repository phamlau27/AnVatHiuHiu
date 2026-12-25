import { NextRequest } from "next/server";
import { runProductsQuery } from "@/lib/firestoreRest";

const STREAM_FIELDS = [
  "name",
  "price",
  "promoPrice",
  "wholesalePrice",
  "sellRetail",
  "sellWholesale",
  "imageUrl",
  "category",
  "isPromotion",
  "hidden",
  "soldCount",
  "description",
  "createdAt",
];

/**
 * Streams visible products progressively in tiny batches (2 items per round-trip)
 * so the first products render immediately on the client instead of waiting for the full page.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || undefined;
  const channel = searchParams.get("channel") === "wholesale" ? "wholesale" : "retail";
  const startOffset = Math.max(0, parseInt(searchParams.get("offset") || "0", 10) || 0);
  const targetLimit = Math.min(24, Math.max(1, parseInt(searchParams.get("limit") || "12", 10) || 12));

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    return new Response(JSON.stringify({ error: "Missing NEXT_PUBLIC_FIREBASE_PROJECT_ID" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        let cursorOffset = startOffset;
        let sentCount = 0;
        let hasMore = false;
        const batchSize = 2;

        while (sentCount < targetLimit) {
          const batch = await runProductsQuery({
            projectId,
            category,
            offset: cursorOffset,
            limit: batchSize,
            fields: STREAM_FIELDS,
          });

          if (batch.length === 0) {
            hasMore = false;
            break;
          }

          for (const item of batch) {
            cursorOffset++;
            const matchesChannel =
              channel === "wholesale" ? item.sellWholesale : item.sellRetail;
            if (item.hidden || !matchesChannel) continue;

            if (sentCount < targetLimit) {
              controller.enqueue(
                encoder.encode(JSON.stringify({ type: "product", product: item }) + "\n")
              );
              sentCount++;
            } else {
              // At least one more visible item exists beyond targetLimit
              hasMore = true;
              break;
            }
          }

          if (hasMore || batch.length < batchSize) {
            break;
          }
        }

        // If we hit targetLimit exactly at the end of a full batch, probe 1 more doc to know hasMore accurately
        if (!hasMore && sentCount === targetLimit) {
          const probe = await runProductsQuery({
            projectId,
            category,
            offset: cursorOffset,
            limit: 4,
            fields: ["hidden", "sellRetail", "sellWholesale"],
          });
          hasMore = probe.some(
            (p) => !p.hidden && (channel === "wholesale" ? p.sellWholesale : p.sellRetail)
          );
        }

        controller.enqueue(
          encoder.encode(
            JSON.stringify({
              type: "meta",
              hasMore,
              nextOffset: cursorOffset,
            }) + "\n"
          )
        );
      } catch (err) {
        console.error("GET /api/products/stream error:", err);
        controller.enqueue(
          encoder.encode(JSON.stringify({ type: "error", message: "Stream failed" }) + "\n")
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Accel-Buffering": "no",
    },
  });
}
