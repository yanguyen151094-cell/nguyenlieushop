import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSiteSetting } from '@/hooks/useSiteSetting';
import { DEFAULT_MARQUEE_NOTICE, SETTING_KEYS, type MarqueeNoticeConfig } from '@/lib/siteContent';

type MarqueeSetting = MarqueeNoticeConfig & Record<string, unknown>;

export default function NoticeMarquee() {
  const { value } = useSiteSetting<MarqueeSetting>(SETTING_KEYS.marquee, {
    ...DEFAULT_MARQUEE_NOTICE,
  });
  const [closed, setClosed] = useState(false);

  const text = (value.text ?? '').trim();
  if (closed || !value.enabled || !text) return null;

  const link = (value.link ?? '').trim();
  const linkLabel = (value.link_label ?? '').trim();
  const isInternal = link.startsWith('/');

  return (
    <section className="w-full bg-primary-900 border-b border-primary-800">
      <div className="flex items-stretch">
        <div className="hidden sm:flex items-center gap-1.5 pl-4 md:pl-8 pr-3 shrink-0">
          <span className="w-5 h-5 flex items-center justify-center rounded-full bg-accent-500 text-primary-950">
            <i className="ri-notification-3-fill text-[10px] leading-none"></i>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-200 whitespace-nowrap">
            Thông báo
          </span>
        </div>

        <div className="group relative flex-1 min-w-0 overflow-hidden py-2 sm:py-[9px]">
          <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]">
            <span className="pr-14 text-[11px] sm:text-xs font-medium text-background-100 whitespace-nowrap">
              {text}
            </span>
            <span
              aria-hidden="true"
              className="pr-14 text-[11px] sm:text-xs font-medium text-background-100 whitespace-nowrap"
            >
              {text}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 pr-3 md:pr-6 pl-2 shrink-0">
          {link && linkLabel && (
            <>
              {isInternal ? (
                <Link
                  to={link}
                  className="hidden sm:inline-flex h-7 px-2.5 items-center gap-1 rounded-full bg-accent-500 text-primary-950 text-[10px] font-bold hover:bg-accent-400 whitespace-nowrap cursor-pointer"
                >
                  {linkLabel}
                  <i className="ri-arrow-right-line text-[11px] leading-none"></i>
                </Link>
              ) : (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex h-7 px-2.5 items-center gap-1 rounded-full bg-accent-500 text-primary-950 text-[10px] font-bold hover:bg-accent-400 whitespace-nowrap cursor-pointer"
                >
                  {linkLabel}
                  <i className="ri-arrow-right-line text-[11px] leading-none"></i>
                </a>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setClosed(true)}
            aria-label="Đóng dòng thông báo"
            className="w-6 h-6 flex items-center justify-center rounded-full text-background-200 hover:bg-background-50/10 hover:text-background-50 cursor-pointer"
          >
            <i className="ri-close-line text-sm leading-none"></i>
          </button>
        </div>
      </div>
    </section>
  );
}