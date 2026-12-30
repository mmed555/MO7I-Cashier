import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ADMIN_NAV_SECTIONS,
  SIDEBAR_COOKIE_NAME,
  filterAdminSectionsByQuery,
  filterAdminSectionsByRole,
  normalizeSearchText,
  parseSidebarCookie,
  resolveActiveAdminHref,
  resolveAdminHeaderMeta,
} from "./sidebar-nav";

describe("sidebar-nav", () => {
  it("contains zero duplicate leaf URLs across ADMIN_NAV_SECTIONS", () => {
    const seen = new Map<string, string>();
    for (const section of ADMIN_NAV_SECTIONS) {
      for (const item of section.items) {
        if (item.items && item.items.length > 0) {
          for (const sub of item.items) {
            assert.equal(
              seen.has(sub.url),
              false,
              `Duplicate URL "${sub.url}" found in "${section.groupTitle} > ${item.title} > ${sub.title}" (already in "${seen.get(sub.url)}")`,
            );
            seen.set(sub.url, `${section.groupTitle} > ${item.title} > ${sub.title}`);
          }
        } else if (item.url) {
          assert.equal(
            seen.has(item.url),
            false,
            `Duplicate URL "${item.url}" found in "${section.groupTitle} > ${item.title}" (already in "${seen.get(item.url)}")`,
          );
          seen.set(item.url, `${section.groupTitle} > ${item.title}`);
        }
      }
    }
    assert.ok(seen.size >= 50, `Expected full admin nav tree, got ${seen.size} URLs`);
  });

  it("includes previously unlinked routes in the navigation tree", () => {
    const expected = [
      "/admin/products/catalog",
      "/admin/products/bulk-media",
      "/admin/whatsapp",
      "/admin/whatsapp/inbox",
      "/admin/reports",
      "/admin/reports/employees",
      "/admin/reports/promotions",
      "/admin/reports/suppliers",
    ];
    const allUrls = new Set<string>();
    for (const section of ADMIN_NAV_SECTIONS) {
      for (const item of section.items) {
        if (item.items?.length) {
          for (const sub of item.items) allUrls.add(sub.url);
        } else if (item.url) {
          allUrls.add(item.url);
        }
      }
    }
    for (const url of expected) {
      assert.equal(allUrls.has(url), true, `Missing expected route: ${url}`);
    }
  });

  it("normalizes Arabic hamza, ta marbuta, alif maqsura, tashkeel, and tatweel", () => {
    assert.equal(normalizeSearchText("إِدَارَةٌ"), "اداره");
    assert.equal(normalizeSearchText("أصنافٌ"), "اصناف");
    assert.equal(normalizeSearchText("الـــتقاريرُ"), "التقارير");
    assert.equal(normalizeSearchText("المستشفى"), "المستشفي");
    assert.equal(normalizeSearchText("  KDS   "), "kds");
  });

  it("keeps all children when a parent title matches and no child title matches (regression)", () => {
    const result = filterAdminSectionsByQuery(ADMIN_NAV_SECTIONS, "المخازن والجرد");
    assert.equal(result.length, 1);
    const group = result[0].items.find((i) => i.title === "إدارة المخازن والجرد");
    assert.ok(group, "Expected parent group to be present");
    assert.ok(
      (group.items?.length ?? 0) >= 8,
      `Expected all child items to remain visible when parent matches, got ${group.items?.length}`,
    );
  });

  it("narrows children when specific child items match the query", () => {
    const result = filterAdminSectionsByQuery(ADMIN_NAV_SECTIONS, "فواتير المرتجعات");
    assert.equal(result.length, 1);
    const salesGroup = result[0].items.find((i) => i.title === "المبيعات والفواتير");
    assert.ok(salesGroup);
    assert.equal(salesGroup.items?.length, 1);
    assert.equal(salesGroup.items?.[0].url, "/admin/sales/returns");
  });

  it("keeps the entire section when the section groupTitle matches", () => {
    const result = filterAdminSectionsByQuery(ADMIN_NAV_SECTIONS, "العمليات السريعة");
    assert.equal(result.length, 1);
    assert.equal(result[0].id, "quick-ops");
    assert.equal(result[0].items.length, 4);
  });

  it("matches Arabic queries without hamza or diacritics", () => {
    const result = filterAdminSectionsByQuery(ADMIN_NAV_SECTIONS, "اضافه صنف");
    assert.equal(result.length, 1);
    const urls = result[0].items.flatMap((i) => i.items?.map((s) => s.url) ?? [i.url]);
    assert.deepEqual(urls, ["/admin/products/new"]);
  });

  it("returns empty array when no navigation entry matches", () => {
    const result = filterAdminSectionsByQuery(ADMIN_NAV_SECTIONS, "zzzz-no-match-999");
    assert.deepEqual(result, []);
  });

  it("resolves single best active href for exact, nested, and aliased routes", () => {
    assert.equal(resolveActiveAdminHref("/admin"), "/admin");
    assert.equal(resolveActiveAdminHref("/admin/pos"), "/admin/pos");
    assert.equal(resolveActiveAdminHref("/admin/pos/register-1"), "/admin/pos");
    assert.equal(resolveActiveAdminHref("/admin/products"), "/admin/products");
    assert.equal(resolveActiveAdminHref("/admin/products/42/edit"), "/admin/products");
    assert.equal(resolveActiveAdminHref("/admin/products/new"), "/admin/products/new");
    assert.equal(resolveActiveAdminHref("/admin/categories"), "/admin/products/categories");
    assert.equal(resolveActiveAdminHref("/admin/employees/7"), "/admin/employees");
    assert.equal(resolveActiveAdminHref("/admin/customers/5/statement"), "/admin/customers");
    assert.equal(resolveActiveAdminHref("/admin/settings/subscription"), "/admin/subscription");
    assert.equal(resolveActiveAdminHref("/admin/settings/permissions"), "/admin/settings/roles");
    assert.equal(resolveActiveAdminHref("/admin/settings/"), "/admin/settings");
    assert.equal(resolveActiveAdminHref("/admin/reports/pnl"), "/admin/reports/pnl");
    assert.equal(resolveActiveAdminHref("/admin/whatsapp/inbox"), "/admin/whatsapp/inbox");
    assert.equal(resolveActiveAdminHref("/admin/templates"), "/admin/templates");
    assert.equal(resolveActiveAdminHref("/admin/notifications"), "/admin/templates");
    assert.equal(resolveActiveAdminHref("/admin/whatsapp/templates"), "/admin/templates");
    assert.equal(resolveActiveAdminHref("/admin/settings/invoice-templates"), "/admin/templates");
    assert.equal(resolveActiveAdminHref("/unknown/path"), null);
  });

  it("resolves accurate Arabic header meta for routes", () => {
    assert.deepEqual(resolveAdminHeaderMeta("/admin/pos"), {
      title: "نقطة البيع (الكاشير)",
      section: "العمليات السريعة",
      parentTitle: undefined,
    });
    assert.deepEqual(resolveAdminHeaderMeta("/admin/sales/returns"), {
      title: "فواتير المرتجعات",
      section: "المبيعات والمالية",
      parentTitle: "المبيعات والفواتير",
    });
    assert.deepEqual(resolveAdminHeaderMeta("/admin/products/42/edit"), {
      title: "إدارة المنتجات",
      section: "المخزون والأصناف",
      parentTitle: "إدارة المنتجات",
    });
    assert.deepEqual(resolveAdminHeaderMeta("/admin/does-not-exist"), {
      title: "لوحة التحكم",
    });
  });

  it("filters sections according to role access policy", () => {
    const cashierSections = filterAdminSectionsByRole({
      user: { user_type: "cashier" },
      role: { name_en: "cashier", is_active: true },
      permissionsLoaded: true,
    });
    const urls = new Set<string>();
    for (const s of cashierSections) {
      for (const i of s.items) {
        if (i.items?.length) {
          for (const sub of i.items) urls.add(sub.url);
        } else if (i.url) {
          urls.add(i.url);
        }
      }
    }
    assert.equal(urls.has("/admin/pos"), true);
    assert.equal(urls.has("/admin/settings/roles"), false);
  });

  it("parses sidebar cookie values accurately", () => {
    assert.equal(parseSidebarCookie(undefined), null);
    assert.equal(parseSidebarCookie(""), null);
    assert.equal(parseSidebarCookie("theme=dark; foo=bar"), null);
    assert.equal(parseSidebarCookie(`${SIDEBAR_COOKIE_NAME}=true`), true);
    assert.equal(parseSidebarCookie(`a=1; ${SIDEBAR_COOKIE_NAME}=false; b=2`), false);
    assert.equal(parseSidebarCookie(`${SIDEBAR_COOKIE_NAME}=invalid`), null);
  });
});
