import { headers } from "next/headers";
import SaaSPlatformLandingPage from "@/components/saas/SaaSPlatformLandingPage";
import StorefrontHomeView from "@/components/storefront/StorefrontHomeView";
import TopBar from "@/components/TopBar";
import Header from "@/components/Header";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default async function RootHomePage() {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  const customDomain = headersList.get("x-tenant-custom-domain");

  // When accessed via tenant subdomain (e.g. tenant.casher.app) or merchant custom domain:
  if (tenantSlug || customDomain) {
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
