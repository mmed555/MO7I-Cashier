import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SUPER_ADMIN_NAV_GROUPS,
  filterNavGroupsForRole,
  flattenSuperAdminNav,
  resolveSuperAdminActiveHref,
} from "./super-admin-nav";

describe("super-admin-nav", () => {
  it("fails closed for null, undefined, empty, or unknown platform_role", () => {
    for (const role of [null, undefined, "", "invalid-role"]) {
      const filtered = filterNavGroupsForRole(role);
      const items = flattenSuperAdminNav(filtered);
      assert.ok(items.length > 0, "Unrestricted platform links should stay accessible");
      for (const item of items) {
        assert.ok(
          !item.roles || item.roles.length === 0,
          `Role "${String(role)}" must not see restricted item "${item.href}"`,
        );
      }
      assert.equal(
        items.some((i) => i.href === "/super-admin/settings"),
        false,
        `Role "${String(role)}" must not see owner-only settings`,
      );
      assert.equal(
        items.some((i) => i.href === "/super-admin/billing"),
        false,
        `Role "${String(role)}" must not see billing-only route`,
      );
    }
  });

  it("shows owner all items, billing only billing+unrestricted, support only support+unrestricted", () => {
    const ownerItems = flattenSuperAdminNav(filterNavGroupsForRole("owner"));
    const allItems = flattenSuperAdminNav(SUPER_ADMIN_NAV_GROUPS);
    assert.equal(ownerItems.length, allItems.length);

    const billingHrefs = new Set(
      flattenSuperAdminNav(filterNavGroupsForRole("billing")).map((i) => i.href),
    );
    assert.equal(billingHrefs.has("/super-admin/billing"), true);
    assert.equal(billingHrefs.has("/super-admin/plans"), true);
    assert.equal(billingHrefs.has("/super-admin/settings"), false);
    assert.equal(billingHrefs.has("/super-admin/whatsapp"), false);

    const supportHrefs = new Set(
      flattenSuperAdminNav(filterNavGroupsForRole("support")).map((i) => i.href),
    );
    assert.equal(supportHrefs.has("/super-admin/whatsapp"), true);
    assert.equal(supportHrefs.has("/super-admin/tours"), true);
    assert.equal(supportHrefs.has("/super-admin/billing"), false);
    assert.equal(supportHrefs.has("/super-admin/settings"), false);
  });

  it("resolves most specific active href", () => {
    const links = flattenSuperAdminNav().map(({ href, exact }) => ({ href, exact }));
    assert.equal(resolveSuperAdminActiveHref("/super-admin", links), "/super-admin");
    assert.equal(
      resolveSuperAdminActiveHref("/super-admin/settings/nova", links),
      "/super-admin/settings/nova",
    );
    assert.equal(
      resolveSuperAdminActiveHref("/super-admin/settings", links),
      "/super-admin/settings",
    );
    assert.equal(
      resolveSuperAdminActiveHref("/super-admin/tenants/42", links),
      "/super-admin/tenants",
    );
  });
});
