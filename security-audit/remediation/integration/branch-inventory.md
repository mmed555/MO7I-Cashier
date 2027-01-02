# Branch Inventory — Phase 8.5 Controlled Integration

- **Date:** 2026-12-31
- **Repository:** `/root/github.com/mmed555/MO7I-Cashier`
- **Local `main`:** `90753df` (`fix(whatsapp): include queued status in WhatsAppMessageLog type (#275)`) — **UNTOUCHED** (`origin/main: behind 1`)
- **`origin/main`:** `6198e4c` (`feat(whatsapp): add message selection and bulk/single resend (#276)`) — **UNTOUCHED**
- **Integration Branch:** `integration/phase-8-critical-remediation` @ `556fe76` (branched from `origin/main` @ `6198e4c`)
- **Worktree Cleanliness:** All 9 source fix worktrees and the integration worktree are `CLEAN`. Main repo has only untracked `security-audit/`.

## Security Fix Branches (Preserved Intact)

| # | Branch | Base Commit | Source HEAD | Status | Worktree Clean |
|---|---|---|---|---|---|
| 1 | `security/fix-MO7I-SEC-001` | `90753df` | `08c513f73f10ef82f280bedf9052a35208328746` | Committed & preserved | CLEAN |
| 2 | `security/fix-MO7I-SEC-002` | `90753df` | `66cea21a96a298af0b7d5ba4f538591b6d614ee1` | Committed & preserved | CLEAN |
| 3 | `security/fix-MO7I-SEC-003` | `90753df` | `ca12dfa7fed9dd95008bbbb2c9db8e33ef79c4b2` | Committed & preserved | CLEAN |
| 4 | `security/fix-MO7I-SEC-004` | `90753df` | `53d818c2baf63cdaf16a73969265b46b4628c371` | Committed & preserved | CLEAN |
| 5 | `security/fix-MO7I-SEC-005` | `90753df` | `c17adcea762fb688e16d35c28596625f44790dff` | Committed & preserved | CLEAN |
| 6 | `security/fix-MO7I-SEC-006` | `90753df` | `b3639b225cc24e5dd4cd2adb66aafd619299c8b6` | Committed & preserved | CLEAN |
| 7 | `security/fix-MO7I-SEC-007` | `90753df` | `00cdb904e021d23829c7a030a105485067c13e11` | Committed & preserved (Partial — protected webhook untouched) | CLEAN |
| 8 | `security/fix-MO7I-SEC-009` | `90753df` | `182380adc2e71ddb4e2f575ffb1c32779dbbcc33` | Committed & preserved | CLEAN |
| 9 | `security/fix-MO7I-SEC-010` | `90753df` | `e1f38316b644705619bbbf77a0e71389375a6f83` | Committed & preserved | CLEAN |

## Unrelated Pre-Existing Worktrees (Untouched)

- `feat/whatsapp-rate-limit-queue` @ `957f258`
- `fix/homepage-windows-download-url` @ `8c026cc`
- `t3/50b563b3` @ `90753df`
- `feat/customer-credit-payout` @ `2af9a97`

## Git Safety Confirmations

- Zero merges/commits on `main`.
- Zero pushes to any remote.
- Zero force pushes, resets, `git clean`, or branch/worktree deletions.
- `security-audit/` excluded from every commit.
