"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { subscribeToAllProducts, updateProduct, deleteProduct } from "@/lib/firestore";
import { formatPrice } from "@/data/mockProducts";
import { showToast } from "@/components/ui/Toast";
import { CATEGORIES, getWholesalePrice, isRetailProduct, isWholesaleProduct } from "@/types";
import type { Product } from "@/types";

type StatusFilter = "all" | "visible" | "hidden";
type ChannelFilter = "all" | "retail" | "wholesale" | "both";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState("");

  useEffect(() => {
    const unsub = subscribeToAllProducts((data) => {
      setProducts(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  async function handleToggleHidden(product: Product) {
    const nextHidden = !product.hidden;
    setTogglingId(product.id);
    try {
      await updateProduct(product.id, { hidden: nextHidden });
      showToast(
        nextHidden ? `Đã ẩn "${product.name}"` : `Đã hiện lại "${product.name}"`,
        "success"
      );
    } catch {
      showToast("Lỗi khi cập nhật trạng thái hiển thị", "error");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSaveWholesalePrice(product: Product) {
    const parsed = Number(editingPriceVal);
    if (Number.isNaN(parsed) || parsed < 0) {
      showToast("Giá sỉ không hợp lệ", "error");
      return;
    }
    setTogglingId(product.id);
    try {
      await updateProduct(product.id, { wholesalePrice: parsed });
      showToast(`Đã cập nhật giá sỉ cho "${product.name}"`, "success");
      setEditingPriceId(null);
    } catch {
      showToast("Lỗi khi cập nhật giá sỉ", "error");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Xóa sản phẩm này?")) return;
    try {
      await deleteProduct(id);
      showToast("Đã xóa!", "success");
    } catch { showToast("Lỗi khi xóa", "error"); }
  }

  const counts = useMemo(() => {
    let hidden = 0;
    for (const p of products) {
      if (p.hidden) hidden++;
    }
    return {
      all: products.length,
      visible: products.length - hidden,
      hidden,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter((p) => {
      const ms = !q || p.name.toLowerCase().includes(q);
      const mc = !catFilter || p.category === catFilter;
      const mStatus =
        statusFilter === "all" ||
        (statusFilter === "hidden" ? Boolean(p.hidden) : !p.hidden);
      const retail = isRetailProduct(p);
      const wholesale = isWholesaleProduct(p);
      const mChannel =
        channelFilter === "all" ||
        (channelFilter === "retail" && retail) ||
        (channelFilter === "wholesale" && wholesale) ||
        (channelFilter === "both" && retail && wholesale);
      return ms && mc && mStatus && mChannel;
    });
  }, [products, search, catFilter, statusFilter, channelFilter]);

  if (loading) return <div className="flex justify-center py-20"><div className="animate-spin h-8 w-8 border-4 border-mint border-t-transparent rounded-full" /></div>;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold">🛍️ Sản phẩm</h1>
        <div className="flex gap-2">
          <Link href="/admin/products/new" className="px-4 py-2 bg-mint text-white rounded-xl text-sm font-bold hover:bg-mint-dark">+ Thêm</Link>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { key: "all" as const, label: `Tất cả (${counts.all})` },
          { key: "visible" as const, label: `Đang hiện (${counts.visible})` },
          { key: "hidden" as const, label: `Đang ẩn (${counts.hidden})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              statusFilter === tab.key
                ? "bg-mint text-white shadow-sm"
                : "bg-white text-text-secondary border border-border hover:bg-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex gap-3 flex-wrap">
        <input type="text" placeholder="Tìm..." value={search} onChange={(e) => setSearch(e.target.value)} className="px-4 py-2 bg-white border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-mint/50 flex-1 min-w-[200px]" />
        <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)} className="px-4 py-2 bg-white border border-border rounded-xl text-sm">
          <option value="all">Tất cả kênh (Lẻ &amp; Sỉ)</option>
          <option value="retail">Có bán Lẻ</option>
          <option value="wholesale">Có bán Sỉ</option>
          <option value="both">Bán cả Lẻ &amp; Sỉ</option>
        </select>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-4 py-2 bg-white border border-border rounded-xl text-sm">
          <option value="">Tất cả danh mục</option>
          {CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.icon} {c.name}</option>)}
        </select>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-border/50 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-surface text-text-secondary">
            <tr>
              <th className="text-left px-5 py-3 font-medium">Sản phẩm</th>
              <th className="text-left px-5 py-3 font-medium">Kênh bán</th>
              <th className="text-right px-5 py-3 font-medium">Giá lẻ</th>
              <th className="text-right px-5 py-3 font-medium">Giá sỉ</th>
              <th className="text-center px-5 py-3 font-medium">Trạng thái</th>
              <th className="text-center px-5 py-3 font-medium">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {filtered.map((p) => {
              const retail = isRetailProduct(p);
              const wholesale = isWholesaleProduct(p);
              const wPrice = getWholesalePrice(p);
              return (
              <tr key={p.id} className={`hover:bg-surface/50 transition-opacity ${p.hidden ? "opacity-65 bg-gray-50/60" : ""}`}>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-surface flex-shrink-0 relative"><Image src={p.imageUrl} alt={p.name} unoptimized fill className="object-cover" sizes="40px" /></div>
                    <div>
                      <span className="font-medium block">{p.name}</span>
                      <span className="text-xs text-text-secondary">{CATEGORIES.find((c) => c.slug === p.category)?.name || p.category}</span>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <div className="flex gap-1 flex-wrap">
                    {retail && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700">Lẻ</span>}
                    {wholesale && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700">Sỉ</span>}
                  </div>
                </td>
                <td className="px-5 py-3 text-right font-medium">{formatPrice(p.price)}</td>
                <td className="px-5 py-3 text-right font-medium">
                  {editingPriceId === p.id ? (
                    <div className="flex items-center justify-end gap-1">
                      <input
                        type="number"
                        value={editingPriceVal}
                        onChange={(e) => setEditingPriceVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveWholesalePrice(p);
                          if (e.key === "Escape") setEditingPriceId(null);
                        }}
                        className="w-24 px-2 py-1 border border-mint rounded-lg text-xs text-right focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        disabled={togglingId === p.id}
                        onClick={() => handleSaveWholesalePrice(p)}
                        className="px-2 py-1 bg-mint text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Lưu
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPriceId(p.id);
                        setEditingPriceVal(String(wPrice));
                      }}
                      title="Bấm để sửa nhanh giá sỉ"
                      className="text-purple-700 hover:underline cursor-pointer"
                    >
                      {formatPrice(wPrice)}
                    </button>
                  )}
                </td>
                <td className="px-5 py-3 text-center">
                  {p.hidden ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-200 text-gray-700">
                      Đang ẩn
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                      Đang hiện
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      disabled={togglingId === p.id}
                      onClick={() => handleToggleHidden(p)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                        p.hidden
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                      }`}
                    >
                      {p.hidden ? "👁️ Hiện" : "🙈 Ẩn"}
                    </button>
                    <Link href={`/admin/products/${p.id}`} className="px-2.5 py-1 bg-blue-50 text-blue-600 rounded-lg text-xs font-medium hover:bg-blue-100">✏️ Sửa</Link>
                    <button onClick={() => handleDelete(p.id)} className="px-2.5 py-1 bg-red-50 text-red-500 rounded-lg text-xs font-medium hover:bg-red-100 cursor-pointer">🗑️</button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="py-16 text-center text-text-secondary text-sm">Không tìm thấy sản phẩm</div>}
      </div>
    </div>
  );
}
