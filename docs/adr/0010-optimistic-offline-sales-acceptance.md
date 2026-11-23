# Optimistic Offline Sales Acceptance

We will unconditionally accept offline POS sales transactions upon synchronization, even if current cloud stock is zero or depleted. When stock turns negative due to concurrent storefront sales, the system reconciles the sale, decrements inventory below zero, and flags an urgent stock reconciliation alert to the merchant manager rather than discarding legitimate in-person transactions.
