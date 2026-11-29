import { useEffect, useState } from 'react';
import { saveSiteSetting, useSiteSetting } from '@/hooks/useSiteSetting';
import { DEFAULT_MARQUEE_NOTICE, SETTING_KEYS, type MarqueeNoticeConfig } from '@/lib/siteContent';

type MarqueeSetting = MarqueeNoticeConfig & Record<string, unknown>;

export default function AdminMarqueeEditor() {
  const marquee = useSiteSetting<MarqueeSetting>(SETTING_KEYS.marquee, { ...DEFAULT_MARQUEE_NOTICE });
  const [enabled, setEnabled] = useState(DEFAULT_MARQUEE_NOTICE.enabled);
  const [text, setText] = useState(DEFAULT_MARQUEE_NOTICE.text);
  const [link, setLink] = useState(DEFAULT_MARQUEE_NOTICE.link);
  const [linkLabel, setLinkLabel] = useState(DEFAULT_MARQUEE_NOTICE.link_label);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setEnabled(marquee.value.enabled ?? true);
    setText(marquee.value.text ?? DEFAULT_MARQUEE_NOTICE.text);
    setLink(marquee.value.link ?? '');
    setLinkLabel(marquee.value.link_label ?? '');
  }, [marquee.value.enabled, marquee.value.text, marquee.value.link, marquee.value.link_label]);

  const save = async () => {
    if (enabled && !text.trim()) {
      setNote({ ok: false, text: 'Vui lòng nhập nội dung thông báo trước khi bật.' });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      await saveSiteSetting(SETTING_KEYS.marquee, {
        enabled,
        text: text.trim().slice(0, 300),
        link: link.trim(),
        link_label: linkLabel.trim(),
      });
      await marquee.refresh();
      setNote({ ok: true, text: 'Đã cập nhật dòng thông báo chạy ở trang chủ.' });
    } catch {
      setNote({ ok: false, text: 'Không lưu được thông báo. Vui lòng thử lại.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-background-200 bg-background-50 p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-extrabold text-foreground-950">Dòng thông báo chạy trang chủ</h2>
          <p className="mt-1 text-xs text-foreground-600">
            Nội dung này chạy ngang ngay dưới thanh menu trang chủ, dùng để thông báo khuyến mãi hoặc tin quan trọng.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground-800 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 accent-[oklch(var(--primary-500))]"
          />
          Bật dòng thông báo
        </label>
      </div>

      <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="min-w-0">
          <label htmlFor="marquee-text" className="text-[11px] font-semibold text-foreground-700">
            Nội dung chạy (tối đa 300 ký tự)
          </label>
          <textarea
            id="marquee-text"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 300))}
            rows={3}
            placeholder="VD: MOMO SHOP · Giảm 10% cho đơn nạp từ 500.000đ trong hôm nay"
            className="mt-1 w-full px-2.5 py-2 rounded-md border border-background-300 bg-background-50 text-xs resize-none focus:outline-none focus:border-primary-400"
          />
          <p className="mt-1 text-[10px] text-foreground-500">{text.length}/300 ký tự</p>
        </div>

        <div className="min-w-0 space-y-2">
          <div>
            <label htmlFor="marquee-link" className="text-[11px] font-semibold text-foreground-700">
              Liên kết khi bấm nút (không bắt buộc)
            </label>
            <input
              id="marquee-link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="VD: /san-pham hoặc https://..."
              className="mt-1 w-full h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
            />
          </div>
          <div>
            <label htmlFor="marquee-link-label" className="text-[11px] font-semibold text-foreground-700">
              Chữ trên nút (không bắt buộc)
            </label>
            <input
              id="marquee-link-label"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="VD: Xem ưu đãi"
              className="mt-1 w-full h-9 px-2.5 rounded-md border border-background-300 bg-background-50 text-xs focus:outline-none focus:border-primary-400"
            />
          </div>
        </div>
      </div>

      <div className="mt-3">
        <p className="text-[11px] font-semibold text-foreground-700">Xem trước</p>
        <div className="mt-1 rounded-md overflow-hidden border border-primary-800 bg-primary-900">
          <div className="flex items-stretch">
            <div className="hidden sm:flex items-center gap-1.5 pl-3 pr-2 shrink-0">
              <span className="w-4 h-4 flex items-center justify-center rounded-full bg-accent-500 text-primary-950">
                <i className="ri-notification-3-fill text-[9px] leading-none"></i>
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-accent-200 whitespace-nowrap">
                Thông báo
              </span>
            </div>
            <div className="relative flex-1 min-w-0 overflow-hidden py-2">
              <div className="flex w-max animate-marquee">
                <span className="pr-12 text-[11px] font-medium text-background-100 whitespace-nowrap">
                  {text.trim() || DEFAULT_MARQUEE_NOTICE.text}
                </span>
                <span
                  aria-hidden="true"
                  className="pr-12 text-[11px] font-medium text-background-100 whitespace-nowrap"
                >
                  {text.trim() || DEFAULT_MARQUEE_NOTICE.text}
                </span>
              </div>
            </div>
            {linkLabel.trim() && (
              <span className="hidden sm:inline-flex items-center mr-2 h-6 px-2 rounded-full bg-accent-500 text-primary-950 text-[9px] font-bold whitespace-nowrap">
                {linkLabel.trim()}
              </span>
            )}
          </div>
        </div>
        {!enabled && (
          <p className="mt-1 text-[10px] text-foreground-500">
            Dòng thông báo đang tắt nên sẽ không hiển thị trên trang chủ.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="h-9 px-4 inline-flex items-center gap-1.5 rounded-md bg-primary-500 text-background-50 text-xs font-semibold hover:bg-primary-600 disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          {saving ? (
            <i className="ri-loader-4-line animate-spin text-sm leading-none"></i>
          ) : (
            <i className="ri-save-3-line text-sm leading-none"></i>
          )}
          Lưu thông báo
        </button>
      </div>

      {note && (
        <p
          className={`mt-3 rounded-md border px-3 py-2 text-[11px] ${
            note.ok
              ? 'border-accent-200 bg-accent-50 text-accent-900'
              : 'border-primary-200 bg-primary-50 text-primary-800'
          }`}
        >
          {note.text}
        </p>
      )}
    </section>
  );
}