import { apiFetch } from "./api";

export interface StorefrontCatalogTheme {
  id: number;
  handle: string;
  name: string;
  description?: string | null;
  pricing_model: string;
  cover_path?: string | null;
  author_label?: string;
  is_platform_default?: boolean;
}

export interface StorefrontThemeInstance {
  id: number;
  name: string;
  is_active: boolean;
  draft_overrides?: Record<string, unknown> | null;
  published_overrides?: Record<string, unknown> | null;
  package_version_id: number;
  entitlement_id: number;
}

export const storefrontThemesApi = {
  catalog() {
    return apiFetch<{ data: StorefrontCatalogTheme[] }>("/storefront-themes/catalog", {
      method: "GET",
    });
  },
  instances() {
    return apiFetch<{ data: StorefrontThemeInstance[] }>("/storefront-themes/instances", {
      method: "GET",
    });
  },
  installFree(catalogThemeId: number) {
    return apiFetch<{ data: StorefrontThemeInstance }>(
      `/storefront-themes/catalog/${catalogThemeId}/install-free`,
      { method: "POST" },
    );
  },
  activate(instanceId: number) {
    return apiFetch<{ data: StorefrontThemeInstance }>(
      `/storefront-themes/instances/${instanceId}/activate`,
      { method: "POST" },
    );
  },
  updateDraft(instanceId: number, draft_overrides: Record<string, unknown>) {
    return apiFetch<{ data: StorefrontThemeInstance }>(
      `/storefront-themes/instances/${instanceId}/draft`,
      { method: "PUT", body: { draft_overrides } },
    );
  },
  publish(instanceId: number) {
    return apiFetch<{ data: StorefrontThemeInstance }>(
      `/storefront-themes/instances/${instanceId}/publish`,
      { method: "POST" },
    );
  },
  previewToken(instanceId: number) {
    return apiFetch<{ data: { token: string; expires_in: number } }>(
      `/storefront-themes/instances/${instanceId}/preview-token`,
      { method: "POST" },
    );
  },
  async customUpload(file: File, name?: string) {
    const form = new FormData();
    form.append("package", file);
    if (name) form.append("name", name);
    return apiFetch<{ data: StorefrontThemeInstance }>("/storefront-themes/custom-upload", {
      method: "POST",
      body: form,
    });
  },
};
