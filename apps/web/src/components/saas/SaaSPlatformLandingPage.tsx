"use client";

import { MotionConfig } from "framer-motion";
import { ScrollProgressBar } from "./motion-primitives";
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
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-white text-slate-900 font-tajawal selection:bg-emerald-500 selection:text-white">
        <ScrollProgressBar />
        <SaaSNavbar />

        <main className="flex-1">
          <SaaSHero />
          <SaaSCorePillars />
          <SaaSTrustPartners />
          <SaaSPlatformShowcase />
          <SaaSIndustrySolutions />
          <SaaSPricing />
          <SaaSTestimonials />
          <SaaSFaq />
        </main>

        <SaaSFooter />
      </div>
    </MotionConfig>
  );
}
