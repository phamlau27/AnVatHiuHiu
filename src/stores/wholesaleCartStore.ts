import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getWholesalePrice, type CartItem, type Product } from "@/types";

interface WholesaleCartStore {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  setProductQuantity: (product: Product, quantity: number) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  toggleSelectItem: (productId: string) => void;
  selectAll: (selected: boolean) => void;
  clearCart: () => void;
  clearSelectedCart: () => void;
  syncItems: (products: Product[]) => void;
  getTotalPrice: () => number;
  getTotalItems: () => number;
  getSelectedItemsCount: () => number;
}

export const useWholesaleCartStore = create<WholesaleCartStore>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (item) => {
        const existing = get().items.find(
          (i) => i.productId === item.productId
        );
        if (existing) {
          set({
            items: get().items.map((i) =>
              i.productId === item.productId
                ? { ...i, quantity: i.quantity + item.quantity }
                : i
            ),
          });
        } else {
          set({ items: [...get().items, { ...item, selected: true }] });
        }
      },

      setProductQuantity: (product, quantity) => {
        if (quantity <= 0) {
          get().removeItem(product.id);
          return;
        }
        const price = getWholesalePrice(product);
        const existing = get().items.find((i) => i.productId === product.id);
        if (existing) {
          set({
            items: get().items.map((i) =>
              i.productId === product.id
                ? { ...i, name: product.name, price, quantity, imageUrl: product.imageUrl || i.imageUrl }
                : i
            ),
          });
        } else {
          set({
            items: [
              ...get().items,
              {
                productId: product.id,
                name: product.name,
                price,
                quantity,
                imageUrl: product.imageUrl,
                selected: true,
              },
            ],
          });
        }
      },

      removeItem: (productId) => {
        set({ items: get().items.filter((i) => i.productId !== productId) });
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        set({
          items: get().items.map((i) =>
            i.productId === productId ? { ...i, quantity } : i
          ),
        });
      },

      toggleSelectItem: (productId) => {
        set({
          items: get().items.map((i) =>
            i.productId === productId ? { ...i, selected: !i.selected } : i
          ),
        });
      },

      selectAll: (selected) => {
        set({
          items: get().items.map((i) => ({ ...i, selected })),
        });
      },

      clearCart: () => set({ items: [] }),
      clearSelectedCart: () =>
        set({ items: get().items.filter((i) => !i.selected) }),

      syncItems: (products) => {
        const productMap = new Map(products.map((p) => [p.id, p]));
        set({
          items: get().items.map((item) => {
            const fresh = productMap.get(item.productId);
            if (fresh) {
              return {
                ...item,
                name: fresh.name,
                price: getWholesalePrice(fresh),
                imageUrl: fresh.imageUrl,
              };
            }
            return item;
          }),
        });
      },

      getTotalPrice: () =>
        get()
          .items.filter((i) => i.selected)
          .reduce((sum, i) => sum + i.price * i.quantity, 0),

      getTotalItems: () => get().items.length,

      getSelectedItemsCount: () =>
        get().items.filter((i) => i.selected).length,
    }),
    {
      name: "an-vat-hai-hiu-wholesale-cart",
    }
  )
);
