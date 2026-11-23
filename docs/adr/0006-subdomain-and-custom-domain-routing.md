# Subdomain and Custom Domain Routing

We will route tenant storefronts and tenant admin portals using dynamic wildcard subdomains (`{tenant}.casher.app`) and custom domains mapped via CNAME records. Next.js Middleware inspects incoming host headers, resolves the corresponding `tenant_id` from cached tenant records, and internally rewrites requests to tenant-isolated route trees, while reserving dedicated domains (`admin.casher.app`) for SuperAdmin operations.
