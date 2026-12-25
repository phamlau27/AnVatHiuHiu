export interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
}

export interface FirestoreDoc {
  name: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
}

export interface LightweightProduct {
  id: string;
  name: string;
  price: number;
  promoPrice?: number;
  wholesalePrice?: number;
  sellRetail: boolean;
  sellWholesale: boolean;
  imageUrl: string;
  category: string;
  isPromotion: boolean;
  hidden: boolean;
  soldCount: number;
  description?: string;
  hasDescriptionImages: boolean;
  createdAt: number;
}

export function readString(field?: FirestoreValue): string {
  return field?.stringValue ?? "";
}

export function readNumber(field?: FirestoreValue): number {
  if (!field) return 0;
  if (field.integerValue !== undefined) return Number(field.integerValue);
  if (field.doubleValue !== undefined) return Number(field.doubleValue);
  return 0;
}

export function readBoolean(field?: FirestoreValue): boolean {
  return Boolean(field?.booleanValue);
}

export function readTimestampMs(field?: FirestoreValue, fallback?: string): number {
  const iso = field?.timestampValue || fallback;
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function parseFirestoreDoc(doc: FirestoreDoc): LightweightProduct {
  const id = doc.name.split("/").pop() || "";
  const f = doc.fields ?? {};
  const promoPriceVal = readNumber(f.promoPrice);
  const hasWholesalePrice =
    f.wholesalePrice?.integerValue !== undefined ||
    f.wholesalePrice?.doubleValue !== undefined;
  const wholesalePriceVal = hasWholesalePrice ? readNumber(f.wholesalePrice) : undefined;
  const sellRetail =
    f.sellRetail?.booleanValue !== undefined ? f.sellRetail.booleanValue : true;
  const sellWholesale =
    f.sellWholesale?.booleanValue !== undefined ? f.sellWholesale.booleanValue : true;
  const description = readString(f.description);

  return {
    id,
    name: readString(f.name),
    price: readNumber(f.price),
    promoPrice: promoPriceVal > 0 ? promoPriceVal : undefined,
    wholesalePrice: wholesalePriceVal,
    sellRetail,
    sellWholesale,
    imageUrl: readString(f.imageUrl),
    category: readString(f.category),
    isPromotion: readBoolean(f.isPromotion),
    hidden: readBoolean(f.hidden),
    soldCount: readNumber(f.soldCount),
    description,
    hasDescriptionImages: Boolean(description),
    createdAt: readTimestampMs(f.createdAt, doc.createTime),
  };
}

export async function runProductsQuery(options: {
  projectId: string;
  category?: string;
  offset: number;
  limit: number;
  fields: string[];
}): Promise<LightweightProduct[]> {
  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: "products" }],
    select: {
      fields: options.fields.map((fieldPath) => ({ fieldPath })),
    },
    offset: options.offset,
    limit: options.limit,
  };

  if (options.category) {
    // Filter by category only (no orderBy) to avoid requiring a composite Firestore index
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: "category" },
        op: "EQUAL",
        value: { stringValue: options.category },
      },
    };
  } else {
    structuredQuery.orderBy = [
      {
        field: { fieldPath: "createdAt" },
        direction: "DESCENDING",
      },
    ];
  }

  const url = `https://firestore.googleapis.com/v1/projects/${options.projectId}/databases/(default)/documents:runQuery`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Firestore runQuery error: ${res.status}`);
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreDoc }>;
  const results: LightweightProduct[] = [];
  for (const row of rows) {
    if (row.document) {
      results.push(parseFirestoreDoc(row.document));
    }
  }
  return results;
}
