import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { formatDateTime } from '@/lib/format';
import type { PartnerApplication, Profile } from '@/types/db';

interface Props {
  profile: Profile;
  onChanged: () => Promise<void> | void;
}

export default function PartnerApplicationPanel({ profile, onChanged }: Props) {
  const [application, setApplication] = useState<PartnerApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formNote, setFormNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase
        .from('partner_applications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(1);
      if (queryError) throw queryError;
      const item = ((data ?? [])[0] as PartnerApplication | undefined) ?? null;
      setApplication(item);
      if (item && item.status !== 'approved') {
        setShopName((prev) => prev || item.shop_name);
        setPhone((prev) => prev || item.phone);
        setNote((prev) => prev || item.product_note);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được hồ sơ đối tác.');
    } finally {
      setLoading(false);
    }
  }, [profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    setFormNote(null);
    if (shopName.trim().length < 2) {
      setFormNote('Vui lòng nhập tên gian hàng bạn muốn mở.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: insertError } = await supabase.from('partner_applications').insert({
        user_id: profile.id,
        shop_name: shopName.trim(),
        phone: phone.trim(),
        product_note: note.trim(),
        status: 'pending',
      });
      if (insertError) throw insertError;
      setFormNote('Đã gửi hồ sơ đăng ký đối tác. Vui lòng chờ quản trị viên duyệt.');
      await load();
      await onChanged();
    } catch (err) {
      setFormNote(err instanceof Error ? err.message : 'Không gửi được hồ sơ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-background-200 bg-background-50 p-6">
        <div className="h-20 rounded-md bg-background-100 animate-pulse"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-accent-300 bg-accent-50 p-5 text-center">
        <p className="text-sm text-accent-900">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-3 h-9 px-4 rounded-md bg-background-50 text-xs font-semibold text-accent-900 whitespace-nowrap cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (application?.status === 'pending') {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-background-200 bg-background-50 p-6 md:p-8 text-center">
        <span className="mx-auto w-14 h-14 flex items-center justify-center rounded-full bg-secondary-100 text-secondary-700">
          <i className="ri-time-line text-2xl leading-none"></i>
        </span>
        <h1 className="mt-4 font-heading text-xl font-extrabold text-foreground-950">Hồ sơ đối tác đang chờ duyệt</h1>
        <p className="mt-2 text-sm leading-relaxed text-foreground-600">
          Quản trị viên sẽ xem hồ sơ và mở gian hàng cho bạn. Bạn không cần gửi lại, chỉ cần quay lại trang này để kiểm
          tra trạng thái.
        </p>

        <dl className="mt-5 space-y-2 rounded-md border border-background-200 bg-background-100/70 p-3.5 text-left">
          {[
            { label: 'Tên gian hàng', value: application.shop_name || 'Chưa cập nhật' },
            { label: 'Điện thoại / Zalo', value: application.phone || 'Chưa cập nhật' },
            { label: 'Mặt hàng muốn bán', value: application.product_note || 'Chưa cập nhật' },
            { label: 'Thời gian gửi', value: formatDateTime(application.created_at) },
          ].map((item) => (
            <div key={item.label} className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-foreground-500 whitespace-nowrap">
                {item.label}
              </dt>
              <dd className="text-xs text-foreground-900 sm:text-right break-words">{item.value}</dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          onClick={load}
          className="mt-5 h-10 px-4 inline-flex items-center gap-1.5 rounded-md border border-background-300 text-sm font-semibold text-foreground-800 hover:bg-background-100 whitespace-nowrap cursor-pointer"
        >
          <i className="ri-refresh-line text-sm leading-none"></i>
          Kiểm tra lại trạng thái
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl rounded-lg border border-background-200 bg-background-50 p-6 md:p-8">
      <div className="flex items-start gap-3">
        <span className="w-12 h-12 shrink-0 flex items-center justify-center rounded-full bg-accent-100 text-accent-800">
          <i className="ri-store-2-line text-xl leading-none"></i>
        </span>
        <div className="min-w-0">
          <h1 className="font-heading text-lg md:text-xl font-extrabold text-foreground-950">
            {application?.status === 'rejected' ? 'Hồ sơ đối tác bị từ chối' : 'Đăng ký trở thành đối tác'}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground-600">
            {application?.status === 'rejected'
              ? 'Bạn có thể sửa lại thông tin và gửi lại hồ sơ để quản trị viên xem xét.'
              : 'Gửi hồ sơ để quản trị viên duyệt. Sau khi được duyệt, bạn sẽ có kênh đối tác để đăng sản phẩm, cài gói bảo hành và thêm tài khoản ngân hàng rút tiền.'}
          </p>
        </div>
      </div>

      {application?.status === 'rejected' && (
        <div className="mt-4 rounded-md border border-accent-300 bg-accent-50 px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-accent-800">Lý do từ chối</p>
          <p className="mt-1 text-xs leading-relaxed text-accent-900">
            {application.admin_note?.trim() || 'Quản trị viên chưa ghi lý do cụ thể.'}
          </p>
        </div>
      )}

      <div className="mt-5 space-y-3">
        <div>
          <label htmlFor="applyShopName" className="block text-xs font-semibold text-foreground-700 mb-1.5">
            Tên gian hàng
          </label>
          <input
            id="applyShopName"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="VD: Shop Tài Khoản Số"
            className="w-full h-10 px-3 rounded-md border border-background-300 bg-background-50 text-sm focus:outline-none focus:border-primary-400"
          />
        </div>
        <div>
          <label htmlFor="applyPhone" className="block text-xs font-semibold text-foreground-700 mb-1.5">
            Số điện thoại / Zalo
          </label>
          <input
            id="applyPhone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09xx xxx xxx"
            className="w-full h-10 px-3 rounded-md border border-background-300 bg-background-50 text-sm focus:outline-none focus:border-primary-400"
          />
        </div>
        <div>
          <label htmlFor="applyNote" className="block text-xs font-semibold text-foreground-700 mb-1.5">
            Bạn muốn bán mặt hàng gì?
          </label>
          <textarea
            id="applyNote"
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 300))}
            placeholder="VD: Tài khoản TikTok, Gmail cổ, ChatGPT Plus..."
            className="w-full px-3 py-2.5 rounded-md border border-background-300 bg-background-50 text-sm leading-relaxed resize-none focus:outline-none focus:border-primary-400"
          />
          <p className="mt-1 text-right text-[10px] text-foreground-400">{note.length}/300</p>
        </div>

        {formNote && (
          <p className="rounded-md border border-background-200 bg-background-100 px-3 py-2 text-[11px] leading-relaxed text-foreground-700">
            {formNote}
          </p>
        )}

        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="h-10 px-4 inline-flex items-center gap-1.5 rounded-md bg-primary-500 text-background-50 text-sm font-semibold hover:bg-primary-600 disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          {submitting ? (
            <i className="ri-loader-4-line animate-spin text-sm leading-none"></i>
          ) : (
            <i className="ri-send-plane-2-line text-sm leading-none"></i>
          )}
          Gửi hồ sơ đăng ký
        </button>
      </div>
    </div>
  );
}