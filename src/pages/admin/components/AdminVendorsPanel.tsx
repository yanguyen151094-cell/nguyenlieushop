import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { formatCurrency, formatDateTime } from '@/lib/format';

interface VendorRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  balance: number;
  isActive: boolean;
  createdAt: string;
  productCount: number;
  activeCount: number;
}

interface ConfirmState {
  vendorId: string;
  withProducts: boolean;
}

export default function AdminVendorsPanel() {
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [keyword, setKeyword] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, productRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, store_name, email, phone, balance, is_active, created_at')
          .eq('role', 'vendor')
          .order('created_at', { ascending: true }),
        supabase.from('products').select('id, vendor_id, is_active').not('vendor_id', 'is', null),
      ]);
      if (profileRes.error) throw profileRes.error;

      const counts = new Map<string, { total: number; active: number }>();
      (productRes.data ?? []).forEach((row) => {
        const item = row as { vendor_id: string | null; is_active: boolean };
        if (!item.vendor_id) return;
        const current = counts.get(item.vendor_id) ?? { total: 0, active: 0 };
        current.total += 1;
        if (item.is_active) current.active += 1;
        counts.set(item.vendor_id, current);
      });

      setVendors(
        (profileRes.data ?? []).map((row) => {
          const item = row as {
            id: string;
            full_name: string | null;
            store_name: string | null;
            email: string | null;
            phone: string | null;
            balance: number;
            is_active: boolean;
            created_at: string;
          };
          const count = counts.get(item.id) ?? { total: 0, active: 0 };
          return {
            id: item.id,
            name: item.store_name?.trim() || item.full_name?.trim() || item.email?.split('@')[0] || 'Đối tác',
            email: item.email ?? '',
            phone: item.phone ?? '',
            balance: Number(item.balance ?? 0),
            isActive: item.is_active,
            createdAt: item.created_at,
            productCount: count.total,
            activeCount: count.active,
          };
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách đối tác.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const key = keyword.trim().toLowerCase();
    if (!key) return vendors;
    return vendors.filter(
      (item) =>
        item.name.toLowerCase().includes(key) ||
        item.email.toLowerCase().includes(key) ||
        item.phone.includes(key),
    );
  }, [vendors, keyword]);

  const removeVendor = async (vendor: VendorRow, withProducts: boolean) => {
    setBusyId(vendor.id);
    setNote(null);
    try {
      const { error: rpcError } = await supabase.rpc('admin_remove_partner', {
        p_user_id: vendor.id,
        p_delete_products: withProducts,
      });
      if (rpcError) throw rpcError;

      setConfirm(null);
      setNote({
        ok: true,
        text: `Đã thu hồi kênh bán của đối tác “${vendor.name}”${
          withProducts ? ' và xoá toàn bộ sản phẩm của đối tác' : ''
        }. Tài khoản vẫn đăng nhập được với vai trò người mua.`,
      });
      await load();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setNote({
        ok: false,
        text: raw.includes('FORBIDDEN')
          ? 'Chỉ quản trị viên mới được xoá đối tác.'
          : raw.includes('CANNOT_REMOVE_ADMIN')
            ? 'Không thể xoá tài khoản quản trị viên.'
            : raw.includes('PROFILE_NOT_FOUND')
              ? 'Không tìm thấy hồ sơ đối tác này.'
              : 'Không xoá được đối tác này. Vui lòng thử lại.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-lg border border-background-200 bg-background-50 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 border-b border-background-200">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 flex items-center justify-center rounded-md bg-accent-100 text-accent-900">
            <i className="ri-team-line text-sm leading-none"></i>
          </span>
          <div>
            <p className="text-sm font-bold text-foreground-950">Quản lý đối tác</p>
            <p className="text-[11px] text-foreground-500">
              {loading ? 'Đang tải...' : `${vendors.length} đối tác đang có kênh bán`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0">
            <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-foreground-400 text-sm leading-none"></i>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm đối tác theo tên, email, số điện thoại"
              className="w-full sm:w-64 h-8 pl-9 pr-3 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
            />
          </div>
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
        {note && (
          <p
            className={`mb-2 rounded-md border px-3 py-2 text-[11px] ${
              note.ok
                ? 'border-accent-200 bg-accent-50 text-accent-900'
                : 'border-primary-200 bg-primary-50 text-primary-800'
            }`}
          >
            {note.text}
          </p>
        )}

        {loading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-20 rounded-md bg-background-100 animate-pulse"></div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-md border border-dashed border-background-300 px-4 py-8 text-center">
            <span className="mx-auto w-11 h-11 flex items-center justify-center rounded-full bg-background-100 text-foreground-500">
              <i className="ri-user-search-line text-lg leading-none"></i>
            </span>
            <p className="mt-2.5 text-xs font-semibold text-foreground-800">Chưa có đối tác phù hợp</p>
            <p className="mt-1 text-[11px] text-foreground-500">
              Đối tác xuất hiện ở đây sau khi hồ sơ đăng ký được duyệt.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {visible.map((vendor) => (
              <div key={vendor.id} className="rounded-md border border-background-200 bg-background-50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-bold text-foreground-950 truncate">{vendor.name}</p>
                      <span
                        className={`h-5 px-1.5 inline-flex items-center rounded-full text-[9px] font-bold whitespace-nowrap ${
                          vendor.isActive ? 'bg-primary-100 text-primary-800' : 'bg-background-200 text-foreground-700'
                        }`}
                      >
                        {vendor.isActive ? 'Đang hợp tác' : 'Đã tạm khoá'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-foreground-600 break-all">
                      {vendor.email || 'Không có email'}
                      {vendor.phone ? ` · ${vendor.phone}` : ''}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-foreground-500">
                      <span>{vendor.productCount} sản phẩm</span>
                      <span>Đang bán: {vendor.activeCount}</span>
                      <span className="font-semibold text-foreground-800">Ví: {formatCurrency(vendor.balance)}</span>
                      <span className="whitespace-nowrap">Tham gia {formatDateTime(vendor.createdAt)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirm(
                        confirm?.vendorId === vendor.id ? null : { vendorId: vendor.id, withProducts: true },
                      )
                    }
                    className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-primary-300 text-[11px] font-semibold text-primary-800 hover:bg-primary-50 whitespace-nowrap cursor-pointer"
                  >
                    <i className="ri-user-unfollow-line text-xs leading-none"></i>
                    Xoá đối tác
                  </button>
                </div>

                {confirm?.vendorId === vendor.id && (
                  <div className="mt-2 rounded-md border border-primary-200 bg-primary-50 px-3 py-2.5">
                    <p className="text-[11px] font-semibold text-primary-900">
                      Bạn đang thu hồi kênh bán của “{vendor.name}”. Tài khoản này sẽ trở về vai trò người mua và
                      không còn đăng nhập được vào kênh đối tác.
                    </p>
                    <label className="mt-2 flex items-start gap-2 text-[11px] text-primary-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirm.withProducts}
                        onChange={(e) =>
                          setConfirm((prev) => (prev ? { ...prev, withProducts: e.target.checked } : prev))
                        }
                        className="mt-0.5 w-3.5 h-3.5 accent-[oklch(var(--primary-600))]"
                      />
                      <span>
                        Xoá toàn bộ {vendor.productCount} sản phẩm của đối tác này ({vendor.activeCount} đang bán)
                      </span>
                    </label>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => removeVendor(vendor, confirm.withProducts)}
                        disabled={busyId === vendor.id}
                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-primary-600 text-background-50 text-[11px] font-semibold hover:bg-primary-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        {busyId === vendor.id ? (
                          <i className="ri-loader-4-line animate-spin text-xs leading-none"></i>
                        ) : (
                          <i className="ri-check-line text-xs leading-none"></i>
                        )}
                        Xác nhận xoá đối tác
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirm(null)}
                        className="h-8 px-3 rounded-md border border-background-300 bg-background-50 text-[11px] font-semibold text-foreground-700 whitespace-nowrap cursor-pointer"
                      >
                        Huỷ
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}