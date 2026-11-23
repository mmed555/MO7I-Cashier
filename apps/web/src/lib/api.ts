export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

export function getAuthHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  };

  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('casher_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const tenantId = localStorage.getItem('casher_tenant_id');
    if (tenantId) {
      headers['X-Tenant-ID'] = tenantId;
    } else {
      try {
        const userStr = localStorage.getItem('casher_user');
        if (userStr) {
          const user = JSON.parse(userStr);
          if (user?.tenant_id) {
            headers['X-Tenant-ID'] = String(user.tenant_id);
          }
        }
      } catch {}
    }
  }

  return headers;
}
