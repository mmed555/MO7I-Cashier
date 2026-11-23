"use client";

import SaaSNavbar from "./SaaSNavbar";
import SaaSHero from "./SaaSHero";
import SaaSTrustPartners from "./SaaSTrustPartners";
import SaaSCorePillars from "./SaaSCorePillars";
import SaaSPlatformShowcase from "./SaaSPlatformShowcase";
import SaaSIndustrySolutions from "./SaaSIndustrySolutions";
import SaaSPricing from "./SaaSPricing";
import SaaSTestimonials from "./SaaSTestimonials";
import SaaSFaq from "./SaaSFaq";
import SaaSFooter from "./SaaSFooter";

export default function SaaSPlatformLandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 font-tajawal selection:bg-emerald-500 selection:text-white">
      {/* 1. Header & Navigation */}
      <SaaSNavbar />

      <main className="flex-1">
        {/* 2. Hero Section with Interactive Multi-Platform Mockup */}
        <SaaSHero />

        {/* 3. Social Proof & Government Tax/Payment Accreditations */}
        <SaaSTrustPartners />

        {/* 4. Core Differentiators & Offline-First Superpowers */}
        <SaaSCorePillars />

        {/* 5. Cross-Platform Ecosystem (Tauri Desktop, Next.js Web, Expo Mobile) */}
        <SaaSPlatformShowcase />

        {/* 6. Tailored Industry Solutions (F&B, Supermarket, Retail, Maintenance) */}
        <SaaSIndustrySolutions />

        {/* 7. Transparent SaaS Pricing & Self-Serve Free Trial */}
        <SaaSPricing />

        {/* 8. Verified Merchant Testimonials & Success Stories */}
        <SaaSTestimonials />

        {/* 9. Interactive FAQ Accordion */}
        <SaaSFaq />
      </main>

      {/* 10. Global Pre-Footer Conversion Banner & Links */}
      <SaaSFooter />
    </div>
  );
}
