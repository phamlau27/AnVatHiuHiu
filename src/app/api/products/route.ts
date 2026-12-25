import { NextRequest, NextResponse } from "next/server";
import {
  type FirestoreDoc,
  type LightweightProduct,
  parseFirestoreDoc,
} from "@/lib/firestoreRest";

const SERVER_CACHE_TTL_MS = 10 * 1000;
let cachedMetaProducts: LightweightProduct[] | null = null;
let metaCacheTimestamp = 0;

async function getMetaProducts(forceFresh = false): Promise<LightweightProduct[]> {
  const now = Date.now();
  if (!forceFresh && cachedMetaProducts && cachedMetaProducts.length > 0 && now - metaCacheTimestamp < SERVER_CACHE_TTL_MS) {
    return cachedMetaProducts;
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error("Missing NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  }

  // Metadata only (excludes imageUrl and descriptionImages) so all ~200 products load in < 0.4s
  const fieldPaths = [
    "name",
    "price",
    "promoPrice",
    "wholesalePrice",
    "sellRetail",
    "sellWholesale",
    "category",
    "isPromotion",
    "hidden",
    "soldCount",
    "description",
    "createdAt",
  ];

  const allItems: LightweightProduct[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({ pageSize: "200" });
    for (const fp of fieldPaths) {
      params.append("mask.fieldPaths", fp);
    }
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/products?${params.toString()}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Firestore REST API error: ${res.status}`);
    }

    const json = (await res.json()) as {
      documents?: FirestoreDoc[];
      nextPageToken?: string;
    };

    for (const doc of json.documents ?? []) {
      allItems.push(parseFirestoreDoc(doc));
    }

    pageToken = json.nextPageToken;
  } while (pageToken);

  allItems.sort((a, b) => b.createdAt - a.createdAt);

  if (allItems.length > 0) {
    cachedMetaProducts = allItems;
    metaCacheTimestamp = now;
  }

  return allItems;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || undefined;
    const channel = searchParams.get("channel") === "wholesale" ? "wholesale" : "retail";
    const all = searchParams.get("all") === "1";
    const fresh = searchParams.get("fresh") === "1";
    const offset = Math.max(0, parseInt(searchParams.get("offset") || "0", 10) || 0);
    const limitParam = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "12", 10) || 12));

    let items = (await getMetaProducts(fresh)).filter(
      (p) => !p.hidden && (channel === "wholesale" ? p.sellWholesale : p.sellRetail)
    );
    if (category) {
      items = items.filter((p) => p.category === category);
    }

    const total = items.length;
    const result = all ? items : items.slice(offset, offset + limitParam);
    const hasMore = !all && offset + limitParam < total;

    return NextResponse.json(
      { products: result, hasMore, total },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    console.error("GET /api/products error:", err);
    return NextResponse.json(
      { error: "Failed to load products" },
      { status: 500 }
    );
  }
}

export async function POST() {
  cachedMetaProducts = null;
  metaCacheTimestamp = 0;
  return NextResponse.json({ ok: true });
}
