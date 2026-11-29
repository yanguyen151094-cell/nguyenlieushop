import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { formatDateTime } from '@/lib/format';
import type { PartnerApplication, Profile } from '@/types/db';

type Filter = 'pending' | 'all';

export default function PartnerApprovalPanel() {
  const [items, setItems] = useState<PartnerApplication[]>([]);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [filter, setFilter] = useState<Filter>('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteText, setNoteText] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase
        .from('partner_applications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120);
      if (queryError) throw queryError;
      const list = (data ?? []) as PartnerApplication[];
      setItems(list);

      const ids = Array.from(new Set(list.map((item) => item.user_id)));
      if (ids.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, email, full_name, phone, role, store_name, store_code, is_active')
          .in('id', ids);
        const map: Record<string, Profile> = {};
        (profileRows ?? []).forEach((row) => {
          const item = row as Profile;
          map[item.id] = item;
        });
        setPeople(map);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được hồ sơ đối tác.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(
    () => (filter === 'pending' ? items.filter((item) => item.status === 'pending') : items),
    [items, filter],
  );

  const pendingCount = items.filter((item) => item.status === 'pending').length;

  const approve = async (item: PartnerApplication) => {
    setBusyId(item.id);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('partner_applications')
        .update({
          status: 'approved',
          admin_note: 'Hồ sơ hợp lệ, gian hàng đã được mở.',
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);
      if (updateError) throw updateError;

      const { error: roleError } = await supabase.rpc('set_partner_role', {
        p_user_id: item.user_id,
        p_role: 'vendor',
      });
      if (roleError) throw roleError;

      const current = people[item.user_id];
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          store_name: current?.store_name?.trim() || item.shop_name,
          phone: current?.phone?.trim() || item.phone,
          is_active: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.user_id);
      if (profileError) throw profileError;

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không duyệt được hồ sơ này.');
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (item: PartnerApplication) => {
    const reason = (noteText[item.id] ?? '').trim();
    if (!reason) {
      setError('Vui lòng nhập lý do từ chối để đối tác biết cần bổ sung gì.');
      return;
    }
    setBusyId(item.id);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('partner_applications')
        .update({
          status: 'rejected',
          admin_note: reason,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);
      if (updateError) throw updateError;
      setRejectingId(null);
      setNoteText((prev) => ({ ...prev, [item.id]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không từ chối được hồ sơ này.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-lg border border-background-200 bg-background-50 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-background-200">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 flex items-center justify-center rounded-md bg-secondary-100 text-secondary-800">
            <i className="ri-store-2-line text-sm leading-none"></i>
          </span>
          <div>
            <p className="text-sm font-bold text-foreground-950">Hồ sơ đăng ký đối tác</p>
            <p className="text-[11px] text-foreground-500">
              {loading ? 'Đang tải...' : `${pendingCount} hồ sơ đang chờ duyệt`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-full bg-background-100 border border-background-200">
            {[
              { key: 'pending' as Filter, label: 'Chờ duyệt' },
              { key: 'all' as Filter, label: 'Tất cả' },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setFilter(option.key)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  filter === option.key ? 'bg-primary-500 text-background-50' : 'text-foreground-700'
                }`}
              >
                {option.label}
              </button>
            ))}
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
        {error && <p className="mb-2 rounded-md bg-accent-50 border border-accent-200 px-3 py-2 text-[11px] text-accent-900">{error}</p>}

        {loading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-24 rounded-md bg-background-100 animate-pulse"></div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-md border border-dashed border-background-300 px-4 py-8 text-center">
            <span className="mx-auto w-11 h-11 flex items-center justify-center rounded-full bg-background-100 text-foreground-500">
              <i className="ri-inbox-line text-lg leading-none"></i>
            </span>
            <p className="mt-2.5 text-xs font-semibold text-foreground-800">
              {filter === 'pending' ? 'Không có hồ sơ nào đang chờ duyệt' : 'Chưa có hồ sơ đăng ký đối tác'}
            </p>
            <p className="mt-1 text-[11px] text-foreground-500">
              Hồ sơ mới sẽ xuất hiện tại đây khi người dùng đăng ký làm đối tác.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visible.map((item) => {
              const person = people[item.user_id];
              const statusMeta =
                item.status === 'approved'
                  ? { label: 'Đã duyệt', className: 'bg-accent-100 text-accent-900' }
                  : item.status === 'rejected'
                    ? { label: 'Đã từ chối', className: 'bg-primary-100 text-primary-800' }
                    : { label: 'Chờ duyệt', className: 'bg-secondary-100 text-secondary-900' };
              return (
                <div key={item.id} className="rounded-md border border-background-200 bg-background-50 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-foreground-950 truncate">{item.shop_name || 'Chưa đặt tên shop'}</p>
                        <span className={`h-5 px-2 inline-flex items-center rounded-full text-[10px] font-bold whitespace-nowrap ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-foreground-600 break-all">
                        {person?.full_name?.trim() || 'Chưa có tên'} · {person?.email ?? 'không rõ email'}
                        {item.phone ? ` · ${item.phone}` : ''}
                      </p>
                      <p className="mt-0.5 text-[10px] text-foreground-400">Gửi lúc {formatDateTime(item.created_at)}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-background-100 text-[10px] font-semibold text-foreground-700 whitespace-nowrap">
                      <i className="ri-user-settings-line text-[11px] leading-none"></i>
                      {person?.role ?? 'user'}
                    </span>
                  </div>

                  <div className="mt-2 rounded-md bg-background-100/70 px-2.5 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-foreground-500">Mặt hàng muốn bán</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-foreground-800">
                      {item.product_note?.trim() || 'Không ghi chú'}
                    </p>
                  </div>

                  {item.status === 'rejected' && item.admin_note?.trim() && (
                    <p className="mt-2 text-[11px] leading-relaxed text-primary-800">Lý do đã gửi: {item.admin_note}</p>
                  )}

                  {item.status === 'pending' && (
                    <>
                      {rejectingId === item.id && (
                        <div className="mt-2 flex flex-col sm:flex-row gap-2">
                          <input
                            value={noteText[item.id] ?? ''}
                            onChange={(e) => setNoteText((prev) => ({ ...prev, [item.id]: e.target.value.slice(0, 200) }))}
                            placeholder="Lý do từ chối (bắt buộc)"
                            className="flex-1 min-w-0 h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => reject(item)}
                              disabled={busyId === item.id}
                              className="h-9 px-3 rounded-md bg-accent-500 text-background-50 text-[11px] font-semibold hover:bg-accent-600 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                            >
                              Xác nhận từ chối
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingId(null)}
                              className="h-9 px-3 rounded-md border border-background-300 text-[11px] font-semibold text-foreground-700 whitespace-nowrap cursor-pointer"
                            >
                              Huỷ
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => approve(item)}
                          disabled={busyId === item.id}
                          className="h-8 px-3 inline-flex items-center gap-1 rounded-md bg-primary-500 text-background-50 text-[11px] font-semibold hover:bg-primary-600 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          {busyId === item.id ? (
                            <i className="ri-loader-4-line animate-spin text-xs leading-none"></i>
                          ) : (
                            <i className="ri-check-line text-xs leading-none"></i>
                          )}
                          Duyệt & mở gian hàng
                        </button>
                        {rejectingId !== item.id && (
                          <button
                            type="button"
                            onClick={() => setRejectingId(item.id)}
                            className="h-8 px-3 rounded-md border border-background-300 text-[11px] font-semibold text-foreground-700 hover:bg-background-100 whitespace-nowrap cursor-pointer"
                          >
                            Từ chối
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}