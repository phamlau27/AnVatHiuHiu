"use client";

import { use } from "react";
import EditOrderPageContent from "@/components/orders/EditOrderPageContent";

export default function BanSiEditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <EditOrderPageContent orderId={id} mode="wholesale" />;
}
