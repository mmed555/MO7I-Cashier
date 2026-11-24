import { headers } from "next/headers";
import SaaSPlatformLandingPage from "@/components/saas/SaaSPlatformLandingPage";
import StorefrontHomeView from "@/components/storefront/StorefrontHomeView";
import TopBar from "@/components/TopBar";
import Header from "@/components/Header";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default async function RootHomePage({
  searchParams,
}: {
  searchParams?: Promise<{ mode?: string; tenant?: string }>;
}) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");
  const params = searchParams ? await searchParams : {};

  // When explicitly requesting storefront mode, or accessed via tenant subdomain/custom domain:
  if (tenantSlug || customDomain || params.mode === "storefront" || params.tenant) {
    return (
      <div className="flex flex-col min-h-screen">
        <TopBar />
        <Header />
        <Navbar />
        <main className="flex-1">
          <StorefrontHomeView />
        </main>
        <Footer />
      </div>
    );
  }

  // Root platform domain (casher.app, mo7i-cashier.com, localhost):
  return <SaaSPlatformLandingPage />;
}
