import { setRequestLocale } from 'next-intl/server';
import { UserHeader } from '@/components/layout/headers';
import { HeroSection } from '@/components/landing/HeroSection';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { ShowcaseSection } from '@/components/landing/ShowcaseSection';
import { Footer } from '@/components/landing/Footer';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <UserHeader />
      <main>
        <HeroSection />
        <HowItWorksSection />
        <ShowcaseSection />
      </main>
      <Footer />
    </>
  );
}
