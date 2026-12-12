'use client';

/**
 * Order Hooks for Print Ordering System
 *
 * Provides hooks for managing orders, cart, and print configuration
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import type {
  Order,
  AdminOrder,
  OrderStatus,
  ShippingAddress,
  CartItem,
  CartState,
  CreateOrderRequest,
  CreateOrderResponse,
  GetOrdersResponse,
  CancelOrderResponse,
  PrintConfigResponse,
  MaterialConfig,
  SizeConfig,
  ColorOption,
  PrintMaterial,
  PrintSizeId,
  UpdateOrderStatusRequest,
  UpdateOrderStatusResponse,
  OrderStatsResponse,
} from '@/types/order';

const EMPTY_PRICING = {} as Record<PrintMaterial, Record<PrintSizeId, number>>;

// ============================================
// Print Config Hook
// ============================================

interface UsePrintConfigReturn {
  materials: MaterialConfig[];
  sizes: SizeConfig[];
  colors: ColorOption[];
  pricing: Record<PrintMaterial, Record<PrintSizeId, number>>;
  loading: boolean;
  error: string | null;
  getPrice: (material: PrintMaterial, size: PrintSizeId) => number;
  refresh: () => Promise<boolean>;
}

export function usePrintConfig(): UsePrintConfigReturn {
  const [materials, setMaterials] = useState<MaterialConfig[]>([]);
  const [sizes, setSizes] = useState<SizeConfig[]>([]);
  const [colors, setColors] = useState<ColorOption[]>([]);
  const [pricing, setPricing] = useState<Record<PrintMaterial, Record<PrintSizeId, number>>>(EMPTY_PRICING);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const configRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++configRequest.current;
    if (!functions) {
      setError('unavailable');
      setLoading(false);
      return false;
    }

    setLoading(true);
    setError(null);

    try {
      const getPrintConfigFn = httpsCallable<void, PrintConfigResponse>(
        functions,
        'getPrintConfig'
      );
      const result = await getPrintConfigFn();
      if (request !== configRequest.current) return false;
      if (!result.data.success) throw new Error('getPrintConfig');

      setMaterials(result.data.materials);
      setSizes(result.data.sizes);
      setColors(result.data.colors);
      setPricing(result.data.pricing);
      return true;
    } catch (err) {
      if (request !== configRequest.current) return false;
      const message = err instanceof Error ? err.message : 'Failed to load print configuration';
      setError(message);
      return false;
    } finally {
      if (request === configRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => { configRequest.current += 1; };
  }, [refresh]);

  const getPrice = useCallback(
    (material: PrintMaterial, size: PrintSizeId): number => {
      return pricing[material]?.[size] || 0;
    },
    [pricing]
  );

  return {
    materials,
    sizes,
    colors,
    pricing,
    loading,
    error,
    getPrice,
    refresh,
  };
}

// ============================================
// Cart Hook (Client-side state)
// ============================================

interface UseCartReturn {
  items: CartItem[];
  shippingAddress: ShippingAddress | null;
  shippingMethod: 'standard' | 'express';
  itemCount: number;
  subtotal: number;
  addItem: (item: Omit<CartItem, 'unitPrice'>, unitPrice: number) => void;
  removeItem: (pipelineId: string) => void;
  updateQuantity: (pipelineId: string, quantity: number) => void;
  setShippingAddress: (address: ShippingAddress) => void;
  setShippingMethod: (method: 'standard' | 'express') => void;
  clearCart: () => void;
}

export function useCart(): UseCartReturn {
  const [cart, setCart] = useState<CartState>({
    items: [],
    shippingAddress: null,
    shippingMethod: 'standard',
  });

  const addItem = useCallback((item: Omit<CartItem, 'unitPrice'>, unitPrice: number) => {
    setCart((prev) => {
      // Check if item already exists
      const existingIndex = prev.items.findIndex(
        (i) =>
          i.pipelineId === item.pipelineId &&
          i.material === item.material &&
          i.size === item.size &&
          JSON.stringify(i.colors) === JSON.stringify(item.colors)
      );

      if (existingIndex >= 0) {
        // Update quantity
        const newItems = [...prev.items];
        newItems[existingIndex].quantity += item.quantity;
        return { ...prev, items: newItems };
      }

      // Add new item
      return {
        ...prev,
        items: [...prev.items, { ...item, unitPrice }],
      };
    });
  }, []);

  const removeItem = useCallback((pipelineId: string) => {
    setCart((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.pipelineId !== pipelineId),
    }));
  }, []);

  const updateQuantity = useCallback((pipelineId: string, quantity: number) => {
    if (quantity < 1) return;

    setCart((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.pipelineId === pipelineId ? { ...i, quantity } : i
      ),
    }));
  }, []);

  const setShippingAddress = useCallback((address: ShippingAddress) => {
    setCart((prev) => ({ ...prev, shippingAddress: address }));
  }, []);

  const setShippingMethod = useCallback((method: 'standard' | 'express') => {
    setCart((prev) => ({ ...prev, shippingMethod: method }));
  }, []);

  const clearCart = useCallback(() => {
    setCart({
      items: [],
      shippingAddress: null,
      shippingMethod: 'standard',
    });
  }, []);

  const itemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = cart.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  return {
    items: cart.items,
    shippingAddress: cart.shippingAddress,
    shippingMethod: cart.shippingMethod,
    itemCount,
    subtotal,
    addItem,
    removeItem,
    updateQuantity,
    setShippingAddress,
    setShippingMethod,
    clearCart,
  };
}

// ============================================
// User Orders Hook
// ============================================

interface UseUserOrdersReturn {
  orders: Order[];
  loading: boolean;
  error: string | null;
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  } | null;
  fetchOrders: (limit?: number, offset?: number) => Promise<void>;
  createOrder: (request: CreateOrderRequest) => Promise<CreateOrderResponse | null>;
  cancelOrder: (orderId: string, reason?: string) => Promise<boolean>;
  creatingOrder: boolean;
  cancellingOrder: boolean;
}

export function useUserOrders(): UseUserOrdersReturn {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<UseUserOrdersReturn['pagination']>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);

  const fetchOrders = useCallback(async (limit = 20, offset = 0) => {
    if (!functions) {
      setError('unavailable');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const getUserOrdersFn = httpsCallable<
        { limit: number; offset: number },
        GetOrdersResponse
      >(functions, 'getUserOrders');

      const result = await getUserOrdersFn({ limit, offset });
      setOrders((previous) => {
        if (!offset) return result.data.orders;
        const byId = new Map(previous.map((order) => [order.id, order]));
        for (const order of result.data.orders) byId.set(order.id, order);
        return Array.from(byId.values());
      });
      setPagination(result.data.pagination);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch orders';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const createOrder = useCallback(async (
    request: CreateOrderRequest
  ): Promise<CreateOrderResponse | null> => {
    if (!functions) return null;

    setCreatingOrder(true);
    setError(null);

    try {
      const createOrderFn = httpsCallable<CreateOrderRequest, CreateOrderResponse>(
        functions,
        'createOrder'
      );

      const result = await createOrderFn(request);
      // Refresh orders list
      await fetchOrders();
      return result.data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create order';
      setError(message);
      return null;
    } finally {
      setCreatingOrder(false);
    }
  }, [fetchOrders]);

  const cancelOrder = useCallback(async (
    orderId: string,
    reason?: string
  ): Promise<boolean> => {
    if (!functions) return false;

    setCancellingOrder(true);
    setError(null);

    try {
      const cancelOrderFn = httpsCallable<
        { orderId: string; reason?: string },
        CancelOrderResponse
      >(functions, 'cancelOrder');

      await cancelOrderFn({ orderId, reason });
      // Refresh orders list
      await fetchOrders();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to cancel order';
      setError(message);
      return false;
    } finally {
      setCancellingOrder(false);
    }
  }, [fetchOrders]);

  return {
    orders,
    loading,
    error,
    pagination,
    fetchOrders,
    createOrder,
    cancelOrder,
    creatingOrder,
    cancellingOrder,
  };
}

// ============================================
// Shipping Addresses Hook
// ============================================

interface UseShippingAddressesReturn {
  addresses: ShippingAddress[];
  loading: boolean;
  error: string | null;
  fetchAddresses: () => Promise<void>;
  saveAddress: (address: ShippingAddress) => Promise<string | null>;
  deleteAddress: (addressId: string) => Promise<boolean>;
  savingAddress: boolean;
  deletingAddress: boolean;
}

export function useShippingAddresses(): UseShippingAddressesReturn {
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [deletingAddress, setDeletingAddress] = useState(false);

  const fetchAddresses = useCallback(async () => {
    if (!functions) return;

    setLoading(true);
    setError(null);

    try {
      const getAddressesFn = httpsCallable<
        void,
        { success: boolean; addresses: ShippingAddress[] }
      >(functions, 'getShippingAddresses');

      const result = await getAddressesFn();
      setAddresses(result.data.addresses);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch addresses';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const saveAddress = useCallback(async (
    address: ShippingAddress
  ): Promise<string | null> => {
    if (!functions) return null;

    setSavingAddress(true);
    setError(null);

    try {
      const saveAddressFn = httpsCallable<
        { address: ShippingAddress },
        { success: boolean; addressId: string }
      >(functions, 'saveShippingAddress');

      const result = await saveAddressFn({ address });
      await fetchAddresses();
      return result.data.addressId;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save address';
      setError(message);
      return null;
    } finally {
      setSavingAddress(false);
    }
  }, [fetchAddresses]);

  const deleteAddress = useCallback(async (addressId: string): Promise<boolean> => {
    if (!functions) return false;

    setDeletingAddress(true);
    setError(null);

    try {
      const deleteAddressFn = httpsCallable<
        { addressId: string },
        { success: boolean }
      >(functions, 'deleteShippingAddress');

      await deleteAddressFn({ addressId });
      await fetchAddresses();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete address';
      setError(message);
      return false;
    } finally {
      setDeletingAddress(false);
    }
  }, [fetchAddresses]);

  return {
    addresses,
    loading,
    error,
    fetchAddresses,
    saveAddress,
    deleteAddress,
    savingAddress,
    deletingAddress,
  };
}

// ============================================
// Admin Orders Hook
// ============================================

interface AdminOrderQuery {
  status?: OrderStatus;
  offset: number;
  limit: number;
}

export type OrderChange = UpdateOrderStatusRequest | ({ orderId: string } & NonNullable<UpdateOrderStatusRequest['tracking']>);

export function useAdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [pagination, setPagination] = useState<GetOrdersResponse['pagination'] | null>(null);
  const [stats, setStats] = useState<OrderStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [statsError, setStatsError] = useState(false);
  const [updating, setUpdating] = useState(false);
  const orderRequest = useRef(0);
  const statsRequest = useRef(0);
  const mutationInFlight = useRef(false);

  const fetchOrders = useCallback(async (query: AdminOrderQuery) => {
    const request = ++orderRequest.current;
    setLoading(true);
    setLoadError(false);
    setPagination(null);
    setOrders([]);
    try {
      if (!functions) throw new Error('unavailable');
      const list = httpsCallable<AdminOrderQuery, GetOrdersResponse & { orders: AdminOrder[] }>(functions, 'listAllOrders');
      const { data } = await list(query);
      if (request !== orderRequest.current) return;
      if (!data.success) throw new Error('listAllOrders');
      setOrders(data.orders);
      setPagination(data.pagination);
    } catch {
      if (request === orderRequest.current) setLoadError(true);
    } finally {
      if (request === orderRequest.current) setLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    const request = ++statsRequest.current;
    setStatsError(false);
    try {
      if (!functions) throw new Error('unavailable');
      const getStats = httpsCallable<void, OrderStatsResponse>(functions, 'getOrderStats');
      const { data } = await getStats();
      if (request !== statsRequest.current) return;
      if (!data.success) throw new Error('getOrderStats');
      setStats(data);
    } catch {
      if (request !== statsRequest.current) return;
      setStats(null);
      setStatsError(true);
    }
  }, []);

  const updateOrder = useCallback(async (
    request: OrderChange
  ): Promise<boolean> => {
    if (!functions || mutationInFlight.current) return false;
    mutationInFlight.current = true;
    setUpdating(true);
    try {
      if ('newStatus' in request) {
        const update = httpsCallable<UpdateOrderStatusRequest, UpdateOrderStatusResponse>(functions, 'updateOrderStatus');
        return (await update(request)).data.success;
      }
      const update = httpsCallable<typeof request, { success: boolean }>(functions, 'updateTrackingInfo');
      return (await update(request)).data.success;
    } catch {
      return false;
    } finally {
      mutationInFlight.current = false;
      setUpdating(false);
    }
  }, []);

  return { orders, pagination, loading, loadError, stats, statsError, fetchOrders, fetchStats, updateOrder, updating };
}
