"use client";

import { use } from "react";
import EditOrderPageContent from "@/components/orders/EditOrderPageContent";

export default function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <EditOrderPageContent orderId={id} mode="retail" />;
}
