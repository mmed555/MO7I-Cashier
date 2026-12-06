import StorefrontHomeView from "@/components/storefront/StorefrontHomeView";
import TopBar from "@/components/TopBar";
import Header from "@/components/Header";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

/**
 * Platform Host demo Storefront path (`/store` on cashier.muqtaren.com, etc.).
 * Tenant context comes from middleware (`x-tenant-slug` / DEMO_TENANT_SLUG).
 * Served as a real route so middleware never rewrites to the Next bind address (localhost:3100).
 */
export default function StoreDemoPage() {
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
