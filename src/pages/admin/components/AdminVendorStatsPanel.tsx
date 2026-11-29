import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { formatCurrency } from '@/lib/format';

interface VendorStat {
  id: string;
  name: string;
  email: string;
  revenue: number;
  orderCount: number;
  itemCount: number;
  productCount: number;
  activeCount: number;
  lowStockCount: number;
}

interface LowStockItem {
  id: string;
  name: string;
  stock: number;
  sold: number;
  vendorName: string;
  isActive: boolean;
}

const LOW_STOCK_THRESHOLD = 5;
const PAID_STATUSES = ['completed', 'paid', 'delivered', 'success'];

interface RawOrder {
  vendor_id: string | null;
  total_amount: number | null;
  quantity: number | null;
  status: string | null;
}

interface RawProduct {
  id: string;
  vendor_id: string | null;
  name: string;
  stock_count: number | null;
  sold_count: number | null;
  is_active: boolean;
}

interface RawProfile {
  id: string;
  role: string | null;
  full_name: string | null;
  store_name: string | null;
  email: string | null;
}

export default function AdminVendorStatsPanel() {
  const [orders, setOrders] = useState<RawOrder[]>([]);
  const [products, setProducts] = useState<RawProduct[]>([]);
  const [profiles, setProfiles] = useState<RawProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [sortBy, setSortBy] = useState<'revenue' | 'orders' | 'products'>('revenue');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orderRes, productRes, profileRes] = await Promise.all([
        supabase
          .from('orders')
          .select('vendor_id, total_amount, quantity, status')
          .order('created_at', { ascending: false })
          .limit(5000),
        supabase
          .from('products')
          .select('id, vendor_id, name, stock_count, sold_count, is_active')
          .limit(2000),
        supabase.from('profiles').select('id, role, full_name, store_name, email').limit(5000),
      ]);
      if (orderRes.error) throw orderRes.error;
      if (productRes.error) throw productRes.error;
      if (profileRes.error) throw profileRes.error;

      setOrders((orderRes.data ?? []) as RawOrder[]);
      setProducts((productRes.data ?? []) as RawProduct[]);
      setProfiles((profileRes.data ?? []) as RawProfile[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được số liệu thống kê.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const accountCounts = useMemo(() => {
    const total = profiles.length;
    const admin = profiles.filter((item) => item.role === 'admin').length;
    const vendor = profiles.filter((item) => item.role === 'vendor').length;
    return { total, admin, vendor, buyer: Math.max(total - admin - vendor, 0) };
  }, [profiles]);

  const paidOrders = useMemo(
    () => orders.filter((item) => PAID_STATUSES.includes((item.status ?? '').toLowerCase())),
    [orders],
  );

  const stats = useMemo<VendorStat[]>(() => {
    const vendorList = profiles.filter((item) => item.role === 'vendor');
    const map = new Map<string, VendorStat>();

    vendorList.forEach((item) => {
      map.set(item.id, {
        id: item.id,
        name: item.store_name?.trim() || item.full_name?.trim() || item.email?.split('@')[0] || 'Đối tác',
        email: item.email ?? '',
        revenue: 0,
        orderCount: 0,
        itemCount: 0,
        productCount: 0,
        activeCount: 0,
        lowStockCount: 0,
      });
    });

    paidOrders.forEach((order) => {
      if (!order.vendor_id) return;
      const stat = map.get(order.vendor_id);
      if (!stat) return;
      stat.revenue += Number(order.total_amount ?? 0);
      stat.orderCount += 1;
      stat.itemCount += Number(order.quantity ?? 1);
    });

    products.forEach((product) => {
      if (!product.vendor_id) return;
      const stat = map.get(product.vendor_id);
      if (!stat) return;
      stat.productCount += 1;
      if (product.is_active) {
        stat.activeCount += 1;
        if (Number(product.stock_count ?? 0) <= LOW_STOCK_THRESHOLD) stat.lowStockCount += 1;
      }
    });

    return Array.from(map.values());
  }, [paidOrders, products, profiles]);

  const totals = useMemo(
    () => ({
      revenue: stats.reduce((sum, item) => sum + item.revenue, 0),
      orders: stats.reduce((sum, item) => sum + item.orderCount, 0),
      lowStock: stats.reduce((sum, item) => sum + item.lowStockCount, 0),
    }),
    [stats],
  );

  const lowStockItems = useMemo<LowStockItem[]>(() => {
    const nameOf = (id: string | null) => {
      if (!id) return 'Sản phẩm demo';
      const vendor = stats.find((item) => item.id === id);
      return vendor?.name ?? 'Đối tác đã rời sàn';
    };
    return products
      .filter((product) => product.vendor_id && product.is_active && Number(product.stock_count ?? 0) <= LOW_STOCK_THRESHOLD)
      .map((product) => ({
        id: product.id,
        name: product.name,
        stock: Number(product.stock_count ?? 0),
        sold: Number(product.sold_count ?? 0),
        vendorName: nameOf(product.vendor_id),
        isActive: product.is_active,
      }))
      .sort((a, b) => a.stock - b.stock);
  }, [products, stats]);

  const visible = useMemo(() => {
    const key = keyword.trim().toLowerCase();
    const filtered = key
      ? stats.filter(
          (item) =>
            item.name.toLowerCase().includes(key) || item.email.toLowerCase().includes(key),
        )
      : stats;
    return filtered.slice().sort((a, b) => {
      if (sortBy === 'orders') return b.orderCount - a.orderCount;
      if (sortBy === 'products') return b.productCount - a.productCount;
      return b.revenue - a.revenue;
    });
  }, [stats, keyword, sortBy]);

  const maxRevenue = Math.max(...visible.map((item) => item.revenue), 1);

  const cards = [
    {
      key: 'accounts',
      label: 'Tổng tài khoản',
      value: accountCounts.total.toLocaleString('vi-VN'),
      sub: `${accountCounts.vendor} đối tác · ${accountCounts.buyer} người mua`,
      icon: 'ri-group-line',
      tone: 'bg-secondary-100 text-secondary-800',
    },
    {
      key: 'revenue',
      label: 'Doanh thu đối tác',
      value: formatCurrency(totals.revenue),
      sub: `${totals.orders} đơn đã hoàn tất`,
      icon: 'ri-line-chart-line',
      tone: 'bg-primary-100 text-primary-800',
    },
    {
      key: 'orders',
      label: 'Số đơn theo đối tác',
      value: `${totals.orders}`,
      sub: `${stats.length} đối tác có kênh bán`,
      icon: 'ri-file-list-3-line',
      tone: 'bg-background-200 text-foreground-800',
    },
    {
      key: 'lowstock',
      label: 'Hàng sắp hết',
      value: `${totals.lowStock}`,
      sub: `Tồn kho ≤ ${LOW_STOCK_THRESHOLD} sản phẩm`,
      icon: 'ri-error-warning-line',
      tone: 'bg-accent-100 text-accent-900',
    },
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-background-200 bg-background-50 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 border-b border-background-200">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 flex items-center justify-center rounded-md bg-primary-100 text-primary-800">
              <i className="ri-bar-chart-box-line text-sm leading-none"></i>
            </span>
            <div>
              <p className="text-sm font-bold text-foreground-950">Thống kê doanh thu &amp; đơn hàng</p>
              <p className="text-[11px] text-foreground-500">
                {loading ? 'Đang tải số liệu...' : 'Tổng hợp theo từng đối tác trên sàn'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={load}
              className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-background-300 text-[11px] font-semibold text-foreground-700 hover:bg-background-100 whitespace-nowrap cursor-pointer"
            >
              <i className="ri-refresh-line text-xs leading-none"></i>
              Tải lại
            </button>
          </div>
        </div>

        <div className="px-4 py-3">
          {error && (
            <p className="mb-2 rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-[11px] text-primary-800">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {cards.map((card) => (
              <div key={card.key} className="rounded-md border border-background-200 bg-background-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-foreground-500">
                    {card.label}
                  </p>
                  <span className={`w-7 h-7 flex items-center justify-center rounded-md ${card.tone}`}>
                    <i className={`${card.icon} text-xs leading-none`}></i>
                  </span>
                </div>
                <p className="mt-1.5 font-heading text-lg md:text-xl font-extrabold text-foreground-950 break-words">
                  {loading ? '—' : card.value}
                </p>
                <p className="mt-0.5 text-[10px] text-foreground-500">{card.sub}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-2">
            <div className="relative min-w-0">
              <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-foreground-400 text-sm leading-none"></i>
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm đối tác theo tên hoặc email"
                className="w-full h-9 pl-9 pr-3 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'revenue' | 'orders' | 'products')}
              className="w-full h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs text-foreground-800 focus:outline-none focus:border-primary-400 cursor-pointer"
            >
              <option value="revenue">Xếp theo doanh thu</option>
              <option value="orders">Xếp theo số đơn</option>
              <option value="products">Xếp theo số sản phẩm</option>
            </select>
          </div>

          <div className="mt-3 overflow-x-auto rounded-md border border-background-200">
            <table className="w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="bg-background-100">
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-foreground-600 whitespace-nowrap">
                    Đối tác
                  </th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-foreground-600 whitespace-nowrap">
                    Doanh thu
                  </th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-foreground-600 whitespace-nowrap">
                    Số đơn
                  </th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-foreground-600 whitespace-nowrap">
                    Sản phẩm
                  </th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-foreground-600 whitespace-nowrap">
                    Sắp hết
                  </th>
                  <th className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-foreground-600 whitespace-nowrap w-[140px]">
                    Tỷ trọng
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [0, 1, 2].map((i) => (
                    <tr key={i} className="border-t border-background-200">
                      <td colSpan={6} className="px-3 py-3">
                        <div className="h-4 rounded bg-background-100 animate-pulse"></div>
                      </td>
                    </tr>
                  ))
                ) : visible.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-xs text-foreground-500">
                      Chưa có đối tác phù hợp để thống kê.
                    </td>
                  </tr>
                ) : (
                  visible.map((vendor) => {
                    const share = Math.round((vendor.revenue / maxRevenue) * 100);
                    return (
                      <tr key={vendor.id} className="border-t border-background-200 hover:bg-background-100/60">
                        <td className="px-3 py-2.5 align-middle">
                          <p className="text-xs font-bold text-foreground-950 truncate max-w-[220px]">{vendor.name}</p>
                          <p className="text-[10px] text-foreground-500 truncate max-w-[220px]">
                            {vendor.email || 'Không có email'}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                          <span className="text-xs font-semibold text-foreground-900">
                            {formatCurrency(vendor.revenue)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-secondary-100 text-[10px] font-bold text-secondary-900">
                            <i className="ri-file-list-3-line text-[10px] leading-none"></i>
                            {vendor.orderCount}
                          </span>
                          <span className="ml-1 text-[10px] text-foreground-500">{vendor.itemCount} món</span>
                        </td>
                        <td className="px-3 py-2.5 align-middle whitespace-nowrap text-[11px] text-foreground-700">
                          {vendor.activeCount}/{vendor.productCount} đang bán
                        </td>
                        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                          {vendor.lowStockCount > 0 ? (
                            <span className="inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-accent-100 text-[10px] font-bold text-accent-900">
                              <i className="ri-error-warning-line text-[10px] leading-none"></i>
                              {vendor.lowStockCount} mặt hàng
                            </span>
                          ) : (
                            <span className="text-[10px] text-foreground-400">Đủ hàng</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <div className="h-1.5 w-full rounded-full bg-background-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary-500"
                              style={{ width: `${vendor.revenue > 0 ? Math.max(share, 4) : 0}%` }}
                            ></div>
                          </div>
                          <p className="mt-1 text-[10px] text-foreground-500">
                            {totals.revenue > 0 ? Math.round((vendor.revenue / totals.revenue) * 100) : 0}% tổng
                          </p>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-accent-200 bg-background-50 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-accent-100 bg-accent-50/60">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 flex items-center justify-center rounded-md bg-accent-100 text-accent-900">
              <i className="ri-alarm-warning-line text-sm leading-none"></i>
            </span>
            <div>
              <p className="text-sm font-bold text-foreground-950">Cảnh báo hàng sắp hết</p>
              <p className="text-[11px] text-foreground-600">
                {loading
                  ? 'Đang kiểm tra tồn kho...'
                  : `${lowStockItems.length} sản phẩm còn từ ${LOW_STOCK_THRESHOLD} tài khoản trở xuống`}
              </p>
            </div>
          </div>
          <span className="h-6 px-2 inline-flex items-center gap-1 rounded-full bg-accent-100 text-[10px] font-bold text-accent-900 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-500"></span>
            Cần nhập thêm
          </span>
        </div>

        <div className="px-4 py-3">
          {loading ? (
            <div className="space-y-2">
              {[0, 1].map((i) => (
                <div key={i} className="h-12 rounded-md bg-background-100 animate-pulse"></div>
              ))}
            </div>
          ) : lowStockItems.length === 0 ? (
            <div className="rounded-md border border-dashed border-background-300 px-4 py-6 text-center">
              <span className="mx-auto w-11 h-11 flex items-center justify-center rounded-full bg-background-100 text-foreground-500">
                <i className="ri-checkbox-circle-line text-lg leading-none"></i>
              </span>
              <p className="mt-2 text-xs font-semibold text-foreground-800">Tồn kho đang ở mức an toàn</p>
              <p className="mt-1 text-[11px] text-foreground-500">Chưa có sản phẩm nào sắp hết hàng.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded-md border border-accent-200 bg-accent-50/50 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground-950 truncate">{item.name}</p>
                    <p className="mt-0.5 text-[10px] text-foreground-600 truncate">
                      {item.vendorName} · đã bán {item.sold}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 h-6 px-2 inline-flex items-center rounded-full text-[10px] font-bold whitespace-nowrap ${
                      item.stock <= 0 ? 'bg-primary-600 text-background-50' : 'bg-accent-200 text-accent-900'
                    }`}
                  >
                    {item.stock <= 0 ? 'Hết hàng' : `Còn ${item.stock}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}