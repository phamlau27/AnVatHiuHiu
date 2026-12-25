"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useUIStore } from "@/stores/uiStore";
import { useCartStore } from "@/stores/cartStore";
import { useWholesaleCartStore } from "@/stores/wholesaleCartStore";
import { useHasMounted } from "@/hooks/useHasMounted";
import CartItem from "./CartItem";
import { formatPrice } from "@/data/mockProducts";
import Link from "next/link";
import { useEffect, useState } from "react";
import { subscribeToProductsByIds } from "@/lib/firestore";
import { isRetailProduct, isWholesaleProduct } from "@/types";

export default function CartDrawer({ mode = "retail" }: { mode?: "retail" | "wholesale" }) {
  const mounted = useHasMounted();
  const isOpen = useUIStore((s) => s.isCartOpen);
  const closeCart = useUIStore((s) => s.closeCart);
  const cartMode = useUIStore((s) => s.cartMode);
  const onCartSubmit = useUIStore((s) => s.onCartSubmit);

  const retailItems = useCartStore((s) => s.items);
  const retailTotalItems = useCartStore((s) => s.getTotalItems());

  const wholesaleItems = useWholesaleCartStore((s) => s.items);
  const wholesaleTotalItems = useWholesaleCartStore((s) => s.getTotalItems());

  const isWholesale = mode === "wholesale";
  const items = isWholesale ? wholesaleItems : retailItems;
  const totalItems = isWholesale ? wholesaleTotalItems : retailTotalItems;
  const [invalidProductIds, setInvalidProductIds] = useState<string[]>([]);
  const [validatedKey, setValidatedKey] = useState<string | null>(null);
  const currentKey = isOpen && items.length > 0 ? items.map((i) => i.productId).join(",") : null;
  const isValidating = currentKey !== null && validatedKey !== currentKey;

  const validItems = items.filter((i) => !invalidProductIds.includes(i.productId));
  const validSelectedItems = validItems.filter((i) => i.selected);
  const selectedCount = isValidating ? 0 : validSelectedItems.length;
  const totalPrice = isValidating
    ? 0
    : validSelectedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const allSelected = validItems.length > 0 && validItems.every((i) => i.selected);

  useEffect(() => {
    if (!isOpen || items.length === 0) return;

    const productIds = items.map((i) => i.productId);
    const key = productIds.join(",");
    const storeApi = isWholesale ? useWholesaleCartStore : useCartStore;

    const unsub = subscribeToProductsByIds(productIds, (validProducts) => {
      // Hidden or wrong-channel products are treated as unavailable for ordering
      const availableProducts = validProducts.filter(
        (p) => !p.hidden && (isWholesale ? isWholesaleProduct(p) : isRetailProduct(p))
      );
      const validIds = new Set(availableProducts.map((p) => p.id));
      const invalidIds = productIds.filter((id) => !validIds.has(id));

      // Update local store with fresh data (price, name, etc.)
      storeApi.getState().syncItems(availableProducts);

      setInvalidProductIds(invalidIds);
      setValidatedKey(key);

      // Auto unselect invalid items
      if (invalidIds.length > 0) {
        const { items: latestItems, toggleSelectItem } = storeApi.getState();
        latestItems.forEach((item) => {
          if (item.selected && invalidIds.includes(item.productId)) {
            toggleSelectItem(item.productId);
          }
        });
      }
    });

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, items.length, isWholesale]);

  if (!mounted) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={closeCart}
            className="fixed inset-0 bg-black/45 z-[70]"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-sm bg-white z-[75] flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-lg">Giỏ hàng</h2>
                {totalItems > 0 && (
                  <span className="bg-mint text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    {totalItems}
                  </span>
                )}
              </div>
              <button
                onClick={closeCart}
                className="p-2 rounded-lg hover:bg-surface transition-colors"
                aria-label="Đóng giỏ hàng"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Select All */}
            {items.length > 0 && (
              <div className="px-5 py-3 border-b border-border bg-surface flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => {
                      const storeApi = isWholesale ? useWholesaleCartStore : useCartStore;
                      const checked = e.target.checked;
                      storeApi.getState().selectAll(checked);
                      if (checked && invalidProductIds.length > 0) {
                        const { items: latestItems, toggleSelectItem } = storeApi.getState();
                        latestItems.forEach((item) => {
                          if (item.selected && invalidProductIds.includes(item.productId)) {
                            toggleSelectItem(item.productId);
                          }
                        });
                      }
                    }}
                    className="w-5 h-5 rounded accent-mint cursor-pointer"
                  />
                  <span className="text-sm font-medium">Chọn tất cả</span>
                </label>
                <button
                  onClick={() =>
                    (isWholesale ? useWholesaleCartStore : useCartStore)
                      .getState()
                      .clearCart()
                  }
                  className="text-xs text-red-500 hover:text-red-600 font-medium"
                >
                  Xóa tất cả
                </button>
              </div>
            )}

            {/* Items */}
            <div className="flex-1 overflow-y-auto px-5 py-3">
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <span className="text-6xl mb-4">🛒</span>
                  <p className="text-text-secondary text-sm mb-1">Giỏ hàng trống</p>
                  <p className="text-text-secondary text-xs">Hãy thêm món ăn vặt yêu thích!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <AnimatePresence>
                    {items.map((item) => (
                      <CartItem 
                        key={item.productId} 
                        item={item} 
                        isInvalid={invalidProductIds.includes(item.productId)}
                        mode={mode}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div className="border-t border-border px-5 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-text-secondary text-sm">Tổng cộng</span>
                  <span className="text-xl font-bold text-mint-dark">
                    {formatPrice(totalPrice)}
                  </span>
                </div>
                {cartMode === "edit-order" ? (
                  <button
                    onClick={() => {
                      if (selectedCount > 0 && onCartSubmit) {
                        onCartSubmit();
                        closeCart();
                      }
                    }}
                    disabled={selectedCount === 0}
                    className={`block w-full py-3 text-center rounded-xl font-bold transition-colors ${
                      selectedCount > 0
                        ? "bg-mint hover:bg-mint-dark text-white"
                        : "bg-gray-200 text-gray-500 cursor-not-allowed"
                    }`}
                  >
                    Thêm món ({selectedCount})
                  </button>
                ) : (
                  <Link
                    href={isWholesale ? "/ban-si/checkout" : "/checkout"}
                    onClick={(e) => {
                      if (isValidating || selectedCount === 0) e.preventDefault();
                      else closeCart();
                    }}
                    className={`block w-full py-3 text-center rounded-xl font-bold transition-colors ${
                      !isValidating && selectedCount > 0
                        ? "bg-mint hover:bg-mint-dark text-white"
                        : "bg-gray-200 text-gray-500 cursor-not-allowed"
                    }`}
                  >
                    {isValidating ? "Đang kiểm tra giỏ hàng..." : `Đặt hàng (${selectedCount} món)`}
                  </Link>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
