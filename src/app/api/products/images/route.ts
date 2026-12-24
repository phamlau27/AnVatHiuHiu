import { NextRequest, NextResponse } from "next/server";
import type { FirestoreDoc } from "@/lib/firestoreRest";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { ids?: string[] };
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id) => typeof id === "string" && id.length > 0).slice(0, 30)
      : [];

    if (ids.length === 0) {
      return NextResponse.json({ images: {} });
    }

    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    if (!projectId) {
      return NextResponse.json({ error: "Missing project ID" }, { status: 500 });
    }

    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:batchGet`;
    const documents = ids.map(
      (id) => `projects/${projectId}/databases/(default)/documents/products/${id}`
    );

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documents,
        mask: { fieldPaths: ["imageUrl"] },
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Firestore batchGet error: ${res.status}`);
    }

    const rows = (await res.json()) as Array<{ found?: FirestoreDoc }>;
    const images: Record<string, string> = {};
    for (const row of rows) {
      if (row.found) {
        const id = row.found.name.split("/").pop() || "";
        const imageUrl = row.found.fields?.imageUrl?.stringValue ?? "";
        if (id && imageUrl) {
          images[id] = imageUrl;
        }
      }
    }

    return NextResponse.json(
      { images },
      {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    console.error("POST /api/products/images error:", err);
    return NextResponse.json({ error: "Failed to load product images" }, { status: 500 });
  }
}
