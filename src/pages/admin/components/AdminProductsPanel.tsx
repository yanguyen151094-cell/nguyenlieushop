import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Product } from '@/types/db';

interface VendorMeta {
  id: string;
  name: string;
}

type StatusFilter = 'all' | 'active' | 'hidden';

export default function AdminProductsPanel() {
  const [products, setProducts] = useState<Product[]>([]);
  const [vendors, setVendors] = useState<VendorMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [keyword, setKeyword] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [busyDemo, setBusyDemo] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [productRes, vendorRes] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }).limit(600),
        supabase
          .from('profiles')
          .select('id, full_name, store_name, email')
          .eq('role', 'vendor')
          .order('created_at', { ascending: true }),
      ]);
      if (productRes.error) throw productRes.error;
      setProducts((productRes.data ?? []) as Product[]);
      setVendors(
        (vendorRes.data ?? []).map((row) => {
          const item = row as {
            id: string;
            full_name: string | null;
            store_name: string | null;
            email: string | null;
          };
          return {
            id: item.id,
            name: item.store_name?.trim() || item.full_name?.trim() || item.email?.split('@')[0] || 'Đối tác',
          };
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách sản phẩm.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const vendorName = useCallback(
    (id: string | null) => {
      if (!id) return 'Sản phẩm demo';
      return vendors.find((item) => item.id === id)?.name ?? 'Đối tác đã rời sàn';
    },
    [vendors],
  );

  const demoCount = useMemo(() => products.filter((item) => !item.vendor_id).length, [products]);

  const visible = useMemo(() => {
    const key = keyword.trim().toLowerCase();
    return products.filter((item) => {
      if (vendorFilter === 'demo' && item.vendor_id) return false;
      if (vendorFilter !== 'all' && vendorFilter !== 'demo' && item.vendor_id !== vendorFilter) return false;
      if (statusFilter === 'active' && !item.is_active) return false;
      if (statusFilter === 'hidden' && item.is_active) return false;
      if (!key) return true;
      return (
        item.name.toLowerCase().includes(key) ||
        item.category.toLowerCase().includes(key) ||
        (item.vendor_code ?? '').toLowerCase().includes(key)
      );
    });
  }, [products, keyword, vendorFilter, statusFilter]);

  const toggleActive = async (product: Product) => {
    setBusyId(product.id);
    setNote(null);
    try {
      const { error: updateError } = await supabase
        .from('products')
        .update({ is_active: !product.is_active })
        .eq('id', product.id);
      if (updateError) throw updateError;
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? { ...item, is_active: !product.is_active } : item)),
      );
      setNote({
        ok: true,
        text: product.is_active ? 'Đã ẩn sản phẩm khỏi sàn.' : 'Đã đăng bán lại sản phẩm.',
      });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'Không cập nhật được sản phẩm.' });
    } finally {
      setBusyId(null);
    }
  };

  const removeProduct = async (product: Product) => {
    setBusyId(product.id);
    setNote(null);
    try {
      const { error: deleteError } = await supabase.from('products').delete().eq('id', product.id);
      if (deleteError) throw deleteError;
      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      setConfirmId(null);
      setNote({ ok: true, text: `Đã xoá sản phẩm “${product.name}”.` });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'Không xoá được sản phẩm.' });
    } finally {
      setBusyId(null);
    }
  };

  const removeAllDemo = async () => {
    setBusyDemo(true);
    setNote(null);
    try {
      const { error: deleteError } = await supabase.from('products').delete().is('vendor_id', null);
      if (deleteError) throw deleteError;
      setProducts((prev) => prev.filter((item) => item.vendor_id));
      setConfirmDemo(false);
      setNote({ ok: true, text: 'Đã xoá toàn bộ sản phẩm demo.' });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'Không xoá được sản phẩm demo.' });
    } finally {
      setBusyDemo(false);
    }
  };

  return (
    <section className="rounded-lg border border-background-200 bg-background-50 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 border-b border-background-200">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 flex items-center justify-center rounded-md bg-secondary-100 text-secondary-800">
            <i className="ri-store-3-line text-sm leading-none"></i>
          </span>
          <div>
            <p className="text-sm font-bold text-foreground-950">Toàn bộ sản phẩm trên sàn</p>
            <p className="text-[11px] text-foreground-500">
              {loading ? 'Đang tải...' : `${products.length} sản phẩm · ${demoCount} sản phẩm demo`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {demoCount > 0 && !confirmDemo && (
            <button
              type="button"
              onClick={() => setConfirmDemo(true)}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-primary-300 text-[11px] font-semibold text-primary-800 hover:bg-primary-50 whitespace-nowrap cursor-pointer"
            >
              <i className="ri-delete-bin-6-line text-xs leading-none"></i>
              Xoá sản phẩm demo ({demoCount})
            </button>
          )}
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
        {confirmDemo && (
          <div className="mb-3 rounded-md border border-primary-300 bg-primary-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-primary-900">
              Xoá vĩnh viễn {demoCount} sản phẩm demo (không thuộc đối tác nào)? Thao tác này không hoàn tác được.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={removeAllDemo}
                disabled={busyDemo}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-primary-600 text-background-50 text-[11px] font-semibold hover:bg-primary-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {busyDemo ? (
                  <i className="ri-loader-4-line animate-spin text-xs leading-none"></i>
                ) : (
                  <i className="ri-check-line text-xs leading-none"></i>
                )}
                Xác nhận xoá
              </button>
              <button
                type="button"
                onClick={() => setConfirmDemo(false)}
                className="h-8 px-3 rounded-md border border-background-300 bg-background-50 text-[11px] font-semibold text-foreground-700 whitespace-nowrap cursor-pointer"
              >
                Huỷ
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative min-w-0">
            <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-foreground-400 text-sm leading-none"></i>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo tên, thương hiệu, mã sản phẩm"
              className="w-full h-9 pl-9 pr-3 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
            />
          </div>
          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs text-foreground-800 focus:outline-none focus:border-primary-400 cursor-pointer"
          >
            <option value="all">Tất cả nguồn hàng</option>
            <option value="demo">Sản phẩm demo</option>
            {vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="w-full h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs text-foreground-800 focus:outline-none focus:border-primary-400 cursor-pointer"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="active">Đang bán</option>
            <option value="hidden">Đang ẩn</option>
          </select>
        </div>

        {error && (
          <p className="mt-2 rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-[11px] text-primary-800">
            {error}
          </p>
        )}
        {note && (
          <p
            className={`mt-2 rounded-md border px-3 py-2 text-[11px] ${
              note.ok
                ? 'border-accent-200 bg-accent-50 text-accent-900'
                : 'border-primary-200 bg-primary-50 text-primary-800'
            }`}
          >
            {note.text}
          </p>
        )}

        <div className="mt-3 space-y-2">
          {loading ? (
            [0, 1, 2].map((i) => <div key={i} className="h-20 rounded-md bg-background-100 animate-pulse"></div>)
          ) : visible.length === 0 ? (
            <div className="rounded-md border border-dashed border-background-300 px-4 py-8 text-center">
              <span className="mx-auto w-11 h-11 flex items-center justify-center rounded-full bg-background-100 text-foreground-500">
                <i className="ri-inbox-line text-lg leading-none"></i>
              </span>
              <p className="mt-2.5 text-xs font-semibold text-foreground-800">Không tìm thấy sản phẩm phù hợp</p>
              <p className="mt-1 text-[11px] text-foreground-500">Thử đổi bộ lọc hoặc từ khoá tìm kiếm.</p>
            </div>
          ) : (
            visible.map((product) => {
              const isDemo = !product.vendor_id;
              return (
                <div key={product.id} className="rounded-md border border-background-200 bg-background-50 p-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="w-14 h-14 shrink-0 rounded-md overflow-hidden bg-background-100 border border-background-200 flex items-center justify-center">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <i className="ri-image-line text-foreground-400 text-base leading-none"></i>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-foreground-950 truncate max-w-[260px]">{product.name}</p>
                        {isDemo && (
                          <span className="h-5 px-1.5 inline-flex items-center rounded-full bg-accent-100 text-[9px] font-bold text-accent-900 whitespace-nowrap">
                            DEMO
                          </span>
                        )}
                        <span
                          className={`h-5 px-1.5 inline-flex items-center rounded-full text-[9px] font-bold whitespace-nowrap ${
                            product.is_active ? 'bg-primary-100 text-primary-800' : 'bg-background-200 text-foreground-700'
                          }`}
                        >
                          {product.is_active ? 'Đang bán' : 'Đang ẩn'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-foreground-600 line-clamp-1">
                        {vendorName(product.vendor_id)} · {product.category}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-foreground-500">
                        <span className="font-semibold text-foreground-800">{formatCurrency(product.base_price)}</span>
                        <span>Kho: {product.stock_count}</span>
                        <span>Đã bán: {product.sold_count}</span>
                        <span className="whitespace-nowrap">{formatDateTime(product.created_at)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleActive(product)}
                        disabled={busyId === product.id}
                        title={product.is_active ? 'Ẩn sản phẩm' : 'Đăng bán lại'}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-background-300 text-[11px] font-semibold text-foreground-700 hover:bg-background-100 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        <i
                          className={`${
                            product.is_active ? 'ri-eye-off-line' : 'ri-eye-line'
                          } text-xs leading-none`}
                        ></i>
                        {product.is_active ? 'Ẩn' : 'Đăng'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(confirmId === product.id ? null : product.id)}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-primary-300 text-[11px] font-semibold text-primary-800 hover:bg-primary-50 whitespace-nowrap cursor-pointer"
                      >
                        <i className="ri-delete-bin-line text-xs leading-none"></i>
                        Xoá
                      </button>
                    </div>
                  </div>

                  {confirmId === product.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-primary-50 border border-primary-200 px-2.5 py-2">
                      <p className="text-[11px] text-primary-900">
                        Xoá vĩnh viễn “{product.name}”? Không thể hoàn tác.
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => removeProduct(product)}
                          disabled={busyId === product.id}
                          className="h-7 px-2.5 rounded-md bg-primary-600 text-background-50 text-[11px] font-semibold hover:bg-primary-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          {busyId === product.id ? (
                            <i className="ri-loader-4-line animate-spin text-xs leading-none"></i>
                          ) : (
                            'Xác nhận xoá'
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="h-7 px-2.5 rounded-md border border-background-300 bg-background-50 text-[11px] font-semibold text-foreground-700 whitespace-nowrap cursor-pointer"
                        >
                          Huỷ
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}