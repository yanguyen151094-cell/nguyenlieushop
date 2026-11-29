import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

interface VendorInfo {
  store_code: string;
  avatar_url: string | null;
  banner_url: string | null;
  shop_description: string | null;
}

interface MediaItem {
  id: string;
  image_url: string;
  caption: string | null;
}

interface Props {
  vendorId: string;
  channelLabel: string;
  channelIcon: string;
  channelGradient: string;
}

export default function VendorShopCard({ vendorId, channelLabel, channelIcon, channelGradient }: Props) {
  const [info, setInfo] = useState<VendorInfo | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [{ data: infoData }, { data: mediaData }] = await Promise.all([
          supabase.rpc('public_vendor_info', { p_vendor_id: vendorId }),
          supabase
            .from('shop_media')
            .select('id, image_url, caption')
            .eq('vendor_id', vendorId)
            .order('sort_order', { ascending: true })
            .limit(8),
        ]);
        if (!active) return;
        setInfo((infoData as VendorInfo) ?? null);
        setMedia((mediaData ?? []) as MediaItem[]);
      } catch {
        if (active) setInfo(null);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [vendorId]);

  const sourceName = `Nguồn hàng ${channelLabel}`;

  return (
    <div className="mt-4 rounded-lg border border-background-200 bg-background-50 overflow-hidden">
      <div className="relative w-full h-24 bg-primary-950">
        {info?.banner_url && (
          <img
            src={info.banner_url}
            alt={`Ảnh minh hoạ ${sourceName}`}
            title={`${sourceName} - đối tác đã xác minh`}
            className="w-full h-full object-cover object-top opacity-80"
          />
        )}
      </div>

      <div className="px-4 pb-4">
        <div className="flex items-end gap-3 -mt-7">
          <div
            className="w-14 h-14 rounded-full border-2 border-background-50 flex items-center justify-center shrink-0"
            style={{ backgroundImage: channelGradient }}
          >
            <i className={`${channelIcon} text-background-50 text-xl leading-none`}></i>
          </div>
          <div className="pb-1 min-w-0">
            <p className="font-heading text-sm font-bold text-foreground-950 truncate">{sourceName}</p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-foreground-500">
              <i className="ri-shield-check-line text-xs leading-none text-accent-600"></i>
              Đối tác đã xác minh · giao dịch do sàn bảo vệ
            </p>
          </div>
        </div>

        {info?.shop_description && (
          <p className="mt-2.5 text-[12px] leading-relaxed text-foreground-600">{info.shop_description}</p>
        )}

        {media.length > 0 && (
          <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
            {media.map((item) => (
              <div key={item.id} className="w-full h-16 rounded-md overflow-hidden bg-background-100">
                <img
                  src={item.image_url}
                  alt={item.caption || `Ảnh ${channelLabel}`}
                  title={item.caption || channelLabel}
                  className="w-full h-full object-cover object-top"
                />
              </div>
            ))}
          </div>
        )}

        <p className="mt-2.5 text-[11px] text-foreground-500">
          Gian hàng hiển thị theo loại sản phẩm đang bán. Thông tin người bán được sàn bảo mật.
        </p>
      </div>
    </div>
  );
}