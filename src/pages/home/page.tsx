import PlatformBanner from './components/PlatformBanner';
import LiveAccountsStrip from './components/LiveAccountsStrip';
import CategorySection from './components/CategorySection';
import FeaturedProducts from './components/FeaturedProducts';
import LiveSection from './components/LiveSection';
import TrustSection from './components/TrustSection';
import CtaBand from './components/CtaBand';
import NoticeMarquee from '@/components/feature/NoticeMarquee';

export default function HomePage() {
  return (
    <div className="w-full">
      <NoticeMarquee />
      <PlatformBanner />
      <LiveAccountsStrip />
      <CategorySection />
      <FeaturedProducts />
      <LiveSection />
      <TrustSection />
      <CtaBand />
    </div>
  );
}