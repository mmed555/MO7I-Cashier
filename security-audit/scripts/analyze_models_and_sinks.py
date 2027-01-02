#!/usr/bin/env python3
"""Read-only static analyzer for MO7I-Cashier backend routes, models, and sinks."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

ROOT = Path("/root/github.com/mmed555/MO7I-Cashier")
BACKEND = ROOT / "apps" / "backend"
EVIDENCE = ROOT / "security-audit" / "evidence"
EVIDENCE.mkdir(parents=True, exist_ok=True)


def analyze_models() -> dict:
    models_dir = BACKEND / "app" / "Models"
    results = []
    for path in sorted(models_dir.rglob("*.php")):
        rel = str(path.relative_to(ROOT))
        if "Scopes/" in rel:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        cls_m = re.search(r"class\s+(\w+)\s+extends\s+([\w\\]+)", text)
        cls_name = cls_m.group(1) if cls_m else path.stem
        uses_btt = bool(re.search(r"\buse\b[^;]*\bBelongsToTenant\b", text))
        has_tenant_scope = "TenantScope" in text
        has_tenant_id_fillable = bool(re.search(r"['\"]tenant_id['\"]", text))
        has_tenant_rel = bool(re.search(r"function\s+tenant\s*\(", text))
        guarded_empty = bool(re.search(r"\$guarded\s*=\s*\[\s*\]", text))
        has_fillable = "$fillable" in text
        results.append(
            {
                "model": cls_name,
                "file": rel,
                "uses_BelongsToTenant": uses_btt,
                "mentions_TenantScope": has_tenant_scope,
                "mentions_tenant_id": has_tenant_id_fillable,
                "has_tenant_relation": has_tenant_rel,
                "guarded_empty": guarded_empty,
                "has_fillable": has_fillable,
            }
        )

    # Also check migrations for tables having tenant_id column
    tables_with_tenant_id = set()
    mig_dir = BACKEND / "database" / "migrations"
    for mig in sorted(mig_dir.glob("*.php")):
        text = mig.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(
            r"Schema::(?:create|table)\s*\(\s*['\"]([^'\"]+)['\"](.*?)^\s*\}\s*\)\s*;",
            text,
            flags=re.DOTALL | re.MULTILINE,
        ):
            tbl, body = m.group(1), m.group(2)
            if re.search(r"['\"]tenant_id['\"]", body):
                tables_with_tenant_id.add(tbl)

    return {
        "total_models": len(results),
        "with_BelongsToTenant": sum(1 for r in results if r["uses_BelongsToTenant"]),
        "without_BelongsToTenant": [r for r in results if not r["uses_BelongsToTenant"]],
        "with_tenant_id_but_no_BelongsToTenant": [
            r for r in results if not r["uses_BelongsToTenant"] and (r["mentions_tenant_id"] or r["has_tenant_relation"])
        ],
        "guarded_empty_models": [r for r in results if r["guarded_empty"]],
        "tables_with_tenant_id_count": len(tables_with_tenant_id),
        "tables_with_tenant_id": sorted(tables_with_tenant_id),
        "all_models": results,
    }


def analyze_sinks() -> dict:
    patterns = {
        "withoutGlobalScopes": r"withoutGlobalScope(?:s)?\s*\(",
        "bypass_tenant_scope": r"bypass_tenant_scope",
        "DB_raw_or_whereRaw": r"\b(?:DB::raw|DB::select|DB::statement|DB::unprepared|whereRaw|orWhereRaw|orderByRaw|selectRaw|havingRaw|groupByRaw)\s*\(",
        "DB_table": r"\bDB::table\s*\(",
        "shell_exec_process": r"\b(?:exec|shell_exec|system|passthru|proc_open|popen|pcntl_exec)\s*\(|Process::(?:run|fromShellCommandline)\s*\(",
        "unserialize_eval": r"\b(?:unserialize|eval)\s*\(",
        "blade_unescaped": r"\{!!",
        "dangerouslySetInnerHTML": r"dangerouslySetInnerHTML",
        "innerHTML_outerHTML": r"\.(?:innerHTML|outerHTML)\s*=",
        "http_outbound": r"Http::(?:with|timeout|get|post|put|patch|delete|send|baseUrl)|curl_exec|file_get_contents\s*\(\s*\$",
        "zip_archive": r"ZipArchive",
        "storage_disk_public": r"Storage::disk\s*\(\s*['\"]public['\"]",
    }

    scan_roots = [
        ROOT / "apps" / "backend" / "app",
        ROOT / "apps" / "backend" / "resources",
        ROOT / "apps" / "web" / "src",
        ROOT / "packages",
    ]
    exclude_parts = {"node_modules", "vendor", ".next", "build", ".dart_tool", "tests"}

    findings: dict[str, list[dict]] = {k: [] for k in patterns}
    compiled = {k: re.compile(v) for k, v in patterns.items()}

    for base in scan_roots:
        if not base.exists():
            continue
        for path in sorted(base.rglob("*")):
            if not path.is_file():
                continue
            if any(part in exclude_parts for part in path.parts):
                continue
            if path.suffix not in {".php", ".ts", ".tsx", ".js", ".jsx", ".dart", ".blade.php"}:
                continue
            if ".test." in path.name or path.name.endswith("Test.php"):
                continue
            try:
                lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
            except OSError:
                continue
            rel = str(path.relative_to(ROOT))
            for idx, line in enumerate(lines, start=1):
                for key, rx in compiled.items():
                    if rx.search(line):
                        findings[key].append(
                            {"file": rel, "line": idx, "snippet": line.strip()[:180]}
                        )

    return {
        "counts": {k: len(v) for k, v in findings.items()},
        "matches": findings,
    }


def main() -> None:
    models_report = analyze_models()
    (EVIDENCE / "static-models-analysis.json").write_text(
        json.dumps(models_report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    sinks_report = analyze_sinks()
    (EVIDENCE / "static-sinks-analysis.json").write_text(
        json.dumps(sinks_report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Models total: {models_report['total_models']}")
    print(f"Models with BelongsToTenant: {models_report['with_BelongsToTenant']}")
    print(f"Models WITHOUT BelongsToTenant: {len(models_report['without_BelongsToTenant'])}")
    print(
        f"Models WITH tenant_id/relation but NO BelongsToTenant: "
        f"{len(models_report['with_tenant_id_but_no_BelongsToTenant'])}"
    )
    print(f"Models with $guarded = []: {len(models_report['guarded_empty_models'])}")
    print("Sink counts:")
    for k, v in sinks_report["counts"].items():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
