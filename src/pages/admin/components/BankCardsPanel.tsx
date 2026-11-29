import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { formatDateTime } from '@/lib/format';
import type { Profile, VendorBankCard } from '@/types/db';

type Filter = 'pending' | 'approved' | 'all';

export default function BankCardsPanel() {
  const [cards, setCards] = useState<VendorBankCard[]>([]);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [filter, setFilter] = useState<Filter>('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase
        .from('vendor_bank_cards')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150);
      if (queryError) throw queryError;
      const list = (data ?? []) as VendorBankCard[];
      setCards(list);

      const ids = Array.from(new Set(list.map((item) => item.vendor_id)));
      if (ids.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, email, full_name, store_name, store_code')
          .in('id', ids);
        const map: Record<string, Profile> = {};
        (profileRows ?? []).forEach((row) => {
          const item = row as Profile;
          map[item.id] = item;
        });
        setPeople(map);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được thẻ ngân hàng đối tác.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pendingCount = cards.filter((item) => item.status === 'pending').length;

  const visible = useMemo(() => {
    if (filter === 'pending') return cards.filter((item) => item.status === 'pending');
    if (filter === 'approved') return cards.filter((item) => item.status === 'approved');
    return cards;
  }, [cards, filter]);

  const review = async (card: VendorBankCard, approve: boolean) => {
    const reason = (noteText[card.id] ?? '').trim();
    if (!approve && !reason) {
      setError('Vui lòng nhập lý do từ chối thẻ ngân hàng.');
      return;
    }
    setBusyId(card.id);
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('admin_review_bank_card', {
        p_card_id: card.id,
        p_approve: approve,
        p_note: approve ? 'Thẻ đã được xác minh.' : reason,
      });
      if (rpcError) throw rpcError;
      setRejectingId(null);
      setNoteText((prev) => ({ ...prev, [card.id]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được thẻ ngân hàng.');
    } finally {
      setBusyId(null);
    }
  };

  const vendorName = (id: string) => {
    const person = people[id];
    return person?.store_name?.trim() || person?.full_name?.trim() || person?.email?.split('@')[0] || 'Đối tác';
  };

  return (
    <section className="rounded-lg border border-background-200 bg-background-50 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-background-200">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 flex items-center justify-center rounded-md bg-accent-100 text-accent-800">
            <i className="ri-bank-line text-sm leading-none"></i>
          </span>
          <div>
            <p className="text-sm font-bold text-foreground-950">Tài khoản ngân hàng đối tác</p>
            <p className="text-[11px] text-foreground-500">
              {loading ? 'Đang tải...' : `${pendingCount} thẻ đang chờ duyệt`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-full bg-background-100 border border-background-200">
            {[
              { key: 'pending' as Filter, label: 'Chờ duyệt' },
              { key: 'approved' as Filter, label: 'Đã duyệt' },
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
              <div key={i} className="h-20 rounded-md bg-background-100 animate-pulse"></div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-md border border-dashed border-background-300 px-4 py-8 text-center">
            <span className="mx-auto w-11 h-11 flex items-center justify-center rounded-full bg-background-100 text-foreground-500">
              <i className="ri-bank-card-line text-lg leading-none"></i>
            </span>
            <p className="mt-2.5 text-xs font-semibold text-foreground-800">
              {filter === 'pending' ? 'Không có thẻ nào đang chờ duyệt' : 'Chưa có thẻ ngân hàng nào'}
            </p>
            <p className="mt-1 text-[11px] text-foreground-500">
              Đối tác thêm thẻ trong mục Ví &amp; rút tiền, thẻ sẽ xuất hiện tại đây để duyệt.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visible.map((card) => {
              const statusMeta =
                card.status === 'approved'
                  ? { label: 'Đã duyệt', className: 'bg-accent-100 text-accent-900' }
                  : card.status === 'rejected'
                    ? { label: 'Bị từ chối', className: 'bg-primary-100 text-primary-800' }
                    : { label: 'Chờ duyệt', className: 'bg-secondary-100 text-secondary-900' };
              return (
                <div key={card.id} className="rounded-md border border-background-200 bg-background-50 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-foreground-950 truncate">{card.bank_name}</p>
                        <span className={`h-5 px-2 inline-flex items-center rounded-full text-[10px] font-bold whitespace-nowrap ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                        {card.is_default && (
                          <span className="h-5 px-2 inline-flex items-center rounded-full bg-background-100 text-[10px] font-semibold text-foreground-700 whitespace-nowrap">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-foreground-900 font-mono break-all">
                        {card.bank_number} · {card.bank_holder}
                      </p>
                      <p className="mt-0.5 text-[11px] text-foreground-600">
                        Đối tác: {vendorName(card.vendor_id)}
                        {people[card.vendor_id]?.email ? ` · ${people[card.vendor_id].email}` : ''}
                      </p>
                      <p className="text-[10px] text-foreground-400">Gửi lúc {formatDateTime(card.created_at)}</p>
                      {card.status === 'rejected' && card.admin_note?.trim() && (
                        <p className="mt-1 text-[11px] leading-relaxed text-primary-800">Lý do: {card.admin_note}</p>
                      )}
                    </div>
                  </div>

                  {rejectingId === card.id && (
                    <div className="mt-2 flex flex-col sm:flex-row gap-2">
                      <input
                        value={noteText[card.id] ?? ''}
                        onChange={(e) => setNoteText((prev) => ({ ...prev, [card.id]: e.target.value.slice(0, 200) }))}
                        placeholder="Lý do từ chối (bắt buộc)"
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => review(card, false)}
                          disabled={busyId === card.id}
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

                  {card.status === 'pending' && rejectingId !== card.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => review(card, true)}
                        disabled={busyId === card.id}
                        className="h-8 px-3 inline-flex items-center gap-1 rounded-md bg-primary-500 text-background-50 text-[11px] font-semibold hover:bg-primary-600 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        {busyId === card.id ? (
                          <i className="ri-loader-4-line animate-spin text-xs leading-none"></i>
                        ) : (
                          <i className="ri-check-line text-xs leading-none"></i>
                        )}
                        Duyệt thẻ
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingId(card.id)}
                        className="h-8 px-3 rounded-md border border-background-300 text-[11px] font-semibold text-foreground-700 hover:bg-background-100 whitespace-nowrap cursor-pointer"
                      >
                        Từ chối
                      </button>
                    </div>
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