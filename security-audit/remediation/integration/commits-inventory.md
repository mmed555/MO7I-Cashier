# Commits Inventory — Phase 8.5 Controlled Integration

## 1. Source Branch Commits (Based on `main` @ `90753df`)

| Finding | Branch | Commit Hash | Message | Diff Summary |
|---|---|---|---|---|
| `MO7I-SEC-001` | `security/fix-MO7I-SEC-001` | `08c513f73f10ef82f280bedf9052a35208328746` | `fix(security): resolve MO7I-SEC-001 tenant isolation` | `5 files changed, 779 insertions(+), 64 deletions(-)` |
| `MO7I-SEC-002` | `security/fix-MO7I-SEC-002` | `66cea21a96a298af0b7d5ba4f538591b6d614ee1` | `fix(security): resolve MO7I-SEC-002 warranty exposure` | `6 files changed, 936 insertions(+), 68 deletions(-)` |
| `MO7I-SEC-003` | `security/fix-MO7I-SEC-003` | `ca12dfa7fed9dd95008bbbb2c9db8e33ef79c4b2` | `fix(security): resolve MO7I-SEC-003 super-admin authorization` | `15 files changed, 793 insertions(+), 113 deletions(-)` |
| `MO7I-SEC-004` | `security/fix-MO7I-SEC-004` | `53d818c2baf63cdaf16a73969265b46b4628c371` | `fix(security): resolve MO7I-SEC-004 impersonation privilege abuse` | `5 files changed, 527 insertions(+), 13 deletions(-)` |
| `MO7I-SEC-005` | `security/fix-MO7I-SEC-005` | `c17adcea762fb688e16d35c28596625f44790dff` | `fix(security): resolve MO7I-SEC-005 offline sync integrity` | `8 files changed, 1635 insertions(+), 155 deletions(-)` |
| `MO7I-SEC-006` | `security/fix-MO7I-SEC-006` | `b3639b225cc24e5dd4cd2adb66aafd619299c8b6` | `fix(security): resolve MO7I-SEC-006 POS financial integrity` | `3 files changed, 1471 insertions(+), 199 deletions(-)` |
| `MO7I-SEC-007` | `security/fix-MO7I-SEC-007` | `00cdb904e021d23829c7a030a105485067c13e11` | `fix(security): partially resolve MO7I-SEC-007 plan upgrade security` | `3 files changed, 329 insertions(+), 5 deletions(-)` |
| `MO7I-SEC-009` | `security/fix-MO7I-SEC-009` | `182380adc2e71ddb4e2f575ffb1c32779dbbcc33` | `fix(security): resolve MO7I-SEC-009 Meta webhook and Nova authorization` | `6 files changed, 762 insertions(+), 27 deletions(-)` |
| `MO7I-SEC-010` | `security/fix-MO7I-SEC-010` | `e1f38316b644705619bbbf77a0e71389375a6f83` | `fix(security): resolve MO7I-SEC-010 PDF and Chromium security` | `8 files changed, 1455 insertions(+), 137 deletions(-)` |

## 2. Integration Branch Commits (`integration/phase-8-critical-remediation`, Base: `origin/main` @ `6198e4c`)

| Order | Wave | Commit Hash | Short | Message | Type |
|---|---|---|---|---|---|
| 1 | Wave 1 | `64b11780675d22fa33cb9a6ab8b4ad58c91f0a99` | `64b1178` | `fix(security): resolve MO7I-SEC-001 tenant isolation` | Cherry-pick (`001`) |
| 2 | Wave 1 | `d78b811c78cc4d46c14714d2d8792d1f60ac47a5` | `d78b811` | `fix(security): resolve MO7I-SEC-002 warranty exposure` | Cherry-pick (`002`) |
| 3 | Wave 1 | `2b576451033048161c139e5439a5e92a6ca8fc40` | `2b57645` | `test(security): align PublicWarrantyTrackingTest with SEC-001 middleware precedence` | Integration test fix |
| 4 | Wave 1 | `2d1239f7d400b25cbfb092aa1a7b41f3e0a7c1ad` | `2d1239f` | `fix(security): resolve MO7I-SEC-003 super-admin authorization` | Cherry-pick (`003`) |
| 5 | Wave 1 | `19db48b1e951724ff200bf4b5b36394b81d191e8` | `19db48b` | `fix(security): resolve MO7I-SEC-004 impersonation privilege abuse` | Cherry-pick (`004`) + manual shared-file merge |
| 6 | Wave 2 | `db522dafbe2f5c9b322046bcbec9cbbb3033048e` | `db522da` | `fix(security): resolve MO7I-SEC-005 offline sync integrity` | Cherry-pick (`005`) |
| 7 | Wave 2 | `c6c451dd6567838cb9fa495bb1c61053790b4bc9` | `c6c451d` | `fix(security): resolve MO7I-SEC-006 POS financial integrity` | Cherry-pick (`006`) |
| 8 | Wave 3 | `2b138ab9e497d20922a992b97e79170dea707d6d` | `2b138ab` | `fix(security): partially resolve MO7I-SEC-007 plan upgrade security` | Cherry-pick (`007` non-protected half) |
| 9 | Wave 4 | `f65e0e440136b8f2c280335d8c8247cb161224e4` | `f65e0e4` | `fix(security): resolve MO7I-SEC-009 Meta webhook and Nova authorization` | Cherry-pick (`009`) |
| 10 | Post-Wave 4 | `c947f8bbf790d92aeb9c8fc876b377ef394bd886` | `c947f8b` | `fix(integration): align User is_active default attribute and orphan-user TENANT_REQUIRED code` | Integration regression fix |
| 11 | Wave 4 | `c208cdddf5dcd807a0aa4e09e61ba255856af93e` | `c208cdd` | `fix(security): resolve MO7I-SEC-010 PDF and Chromium security` | Cherry-pick (`010`) |
| 12 | Post-Wave 4 | `08227bead1b1bb282adda0b8cb4329761215be81` | `08227be` | `fix(integration): recognize tenant_admin in SalesController sensitive-action authorization` | Integration regression fix |
| 13 | PG Validation | `556fe76c5cdd64909fe54403866742c601b32ce9` | `556fe76` | `fix(integration): resolve PostgreSQL check constraint and column compatibility failures` | PostgreSQL compatibility fix (`SyncController`, `WarrantyController`, `MaintenanceTicketController`, `BillingUpgradeSecurityTest`) |

## 3. Protected Paths Verification (`git diff --name-only 6198e4c..556fe76`)

**Result:** `CLEAN: 0 protected files modified` — zero changes to `AGENTS.md`, `.github/workflows/`, `database/migrations/`, lockfiles, `BillingWebhookController.php`, `AuthController.php`, `config/sanctum.php`, or production configuration files.
