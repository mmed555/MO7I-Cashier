#!/usr/bin/env python3
"""Parse Laravel route files statically to build a complete Route & AuthZ inventory."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path("/root/github.com/mmed555/MO7I-Cashier")
ROUTES_DIR = ROOT / "apps" / "backend" / "routes"
EVIDENCE = ROOT / "security-audit" / "evidence"
EVIDENCE.mkdir(parents=True, exist_ok=True)


def extract_strings(expr: str) -> list[str]:
    return re.findall(r"['\"]([^'\"]+)['\"]", expr)


def parse_route_file(path: Path, base_prefix: list[str], base_mw: list[str]) -> list[dict]:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    routes: list[dict] = []
    # Stack of (brace_depth, prefix_added, mw_added)
    group_stack: list[tuple[int, list[str], list[str]]] = []
    brace_depth = 0
    i = 0
    n = len(lines)

    while i < n:
        raw_line = lines[i]
        # Strip // comments outside strings roughly
        line = re.sub(r"(?<!:)//.*$", "", raw_line).strip()
        if not line:
            i += 1
            continue

        # Accumulate multi-line Route:: statements until ; or {
        stmt = line
        start_line = i + 1
        if stmt.startswith("Route::"):
            while (
                ";" not in stmt
                and "{" not in stmt
                and i + 1 < n
            ):
                i += 1
                nxt = re.sub(r"(?<!:)//.*$", "", lines[i]).strip()
                stmt += " " + nxt

        # Check if this statement opens a Route::...->group(function ... {
        is_group = bool(re.search(r"->\s*group\s*\(\s*function", stmt))

        # Check for require __DIR__ . '/super_admin.php';
        req_m = re.search(r"require\s+__DIR__\s*\.\s*['\"]/([^'\"]+)['\"]", stmt)
        if req_m:
            cur_prefix = base_prefix + [p for _, ps, _ in group_stack for p in ps]
            cur_mw = base_mw + [m for _, _, ms in group_stack for m in ms]
            sub = ROUTES_DIR / req_m.group(1)
            if sub.exists():
                routes.extend(parse_route_file(sub, cur_prefix, cur_mw))

        if "glob(__DIR__ . '/super_admin_*.php')" in stmt:
            cur_prefix = base_prefix + [p for _, ps, _ in group_stack for p in ps]
            cur_mw = base_mw + [m for _, _, ms in group_stack for m in ms]
            for sub in sorted(ROUTES_DIR.glob("super_admin_*.php")):
                routes.extend(parse_route_file(sub, cur_prefix, cur_mw))

        # Extract middleware and prefix chained on stmt
        mw_added: list[str] = []
        for mm in re.finditer(r"(?:Route::)?middleware\s*\(([^)]+)\)", stmt):
            mw_added.extend(extract_strings(mm.group(1)))

        prefix_added: list[str] = []
        for pm in re.finditer(r"(?:Route::)?prefix\s*\(([^)]+)\)", stmt):
            prefix_added.extend(extract_strings(pm.group(1)))

        cur_prefix = base_prefix + [p for _, ps, _ in group_stack for p in ps] + prefix_added
        cur_mw = base_mw + [m for _, _, ms in group_stack for m in ms] + mw_added

        if not is_group and stmt.startswith("Route::"):
            # Match Route::verb(...) or ->verb(...)
            rm = re.search(
                r"(?:Route::|->)(get|post|put|patch|delete|options|any|apiResource|resource)\s*\(\s*['\"]([^'\"]*)['\"]\s*,\s*(.+?)(?:\)|;)",
                stmt,
            )
            if rm:
                verb = rm.group(1)
                uri_part = rm.group(2).strip("/")
                action_raw = rm.group(3).strip()
                # Check if middleware chained AFTER the route definition on same or next lines
                post_mw: list[str] = []
                # Look ahead until statement ends with ';' (handles multiline closures like GET /api/user)
                look = stmt
                while not look.rstrip().endswith(";") and i + 1 < n:
                    i += 1
                    nxt = re.sub(r"(?<!:)//.*$", "", lines[i]).strip()
                    look += " " + nxt
                for mm in re.finditer(r"->\s*middleware\s*\(([^)]+)\)", look):
                    for s in extract_strings(mm.group(1)):
                        if s not in cur_mw and s not in post_mw:
                            post_mw.append(s)
                # Simplify action
                act_m = re.search(
                    r"([A-Za-z0-9_\\]+::class)\s*,\s*['\"]([^'\"]+)['\"]", look
                )
                if act_m:
                    cls_short = act_m.group(1).split("\\")[-1].replace("::class", "")
                    action = f"{cls_short}@{act_m.group(2)}"
                else:
                    cls_m = re.search(r"([A-Za-z0-9_\\]+::class)", look)
                    if cls_m:
                        cls_short = cls_m.group(1).split("\\")[-1].replace("::class", "")
                        action = f"{cls_short}"
                    elif "function" in action_raw:
                        action = "Closure"
                    else:
                        action = action_raw[:60]

                full_parts = [p.strip("/") for p in cur_prefix if p.strip("/")]
                if uri_part:
                    full_parts.append(uri_part)
                full_uri = "/" + "/".join(full_parts)

                # Deduplicate preserving order
                final_mw = []
                for m in cur_mw + post_mw:
                    if m not in final_mw:
                        final_mw.append(m)

                routes.append(
                    {
                        "file": str(path.relative_to(ROOT)),
                        "line": start_line,
                        "method": verb.upper(),
                        "uri": full_uri,
                        "action": action,
                        "middleware": final_mw,
                    }
                )

        # Update brace depth
        opens = raw_line.count("{")
        closes = raw_line.count("}")
        if is_group and opens > 0:
            group_stack.append((brace_depth, prefix_added, mw_added))
        brace_depth += opens - closes
        while group_stack and brace_depth <= group_stack[-1][0]:
            group_stack.pop()

        i += 1

    return routes


def main() -> None:
    api_routes = parse_route_file(ROUTES_DIR / "api.php", ["api"], ["IdentifyTenant(api)"])
    web_routes = parse_route_file(ROUTES_DIR / "web.php", [], ["web"])
    all_routes = api_routes + web_routes

    # Categorize API routes by authz tier
    summary = {
        "total_routes_parsed": len(all_routes),
        "api_routes_count": len(api_routes),
        "web_routes_count": len(web_routes),
        "tiers": {
            "unauthenticated_api": [],
            "auth_sanctum_only_no_role_mw": [],
            "auth_sanctum_with_store_manager_only": [],
            "auth_sanctum_with_can_action": [],
            "super_admin_generic": [],
            "super_admin_role_scoped": [],
        },
    }

    for r in api_routes:
        mws = r["middleware"]
        has_auth = any(m == "auth:sanctum" for m in mws)
        has_sa = any(m == "super_admin" for m in mws)
        has_sa_scoped = any(m.startswith("super_admin:") for m in mws)
        has_sm = any(m == "store_manager" for m in mws)
        has_ca = any(m.startswith("can_action:") for m in mws)

        if has_sa_scoped:
            summary["tiers"]["super_admin_role_scoped"].append(r)
        elif has_sa:
            summary["tiers"]["super_admin_generic"].append(r)
        elif not has_auth:
            summary["tiers"]["unauthenticated_api"].append(r)
        elif has_ca:
            summary["tiers"]["auth_sanctum_with_can_action"].append(r)
        elif has_sm:
            summary["tiers"]["auth_sanctum_with_store_manager_only"].append(r)
        else:
            summary["tiers"]["auth_sanctum_only_no_role_mw"].append(r)

    out = {
        "summary_counts": {k: len(v) for k, v in summary["tiers"].items()},
        "total_routes_parsed": summary["total_routes_parsed"],
        "api_routes_count": summary["api_routes_count"],
        "web_routes_count": summary["web_routes_count"],
        "routes": all_routes,
        "tiers": summary["tiers"],
    }
    (EVIDENCE / "routes-authz-matrix.json").write_text(
        json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps(out["summary_counts"], indent=2))
    print(f"Total parsed: {out['total_routes_parsed']} (API: {out['api_routes_count']}, Web: {out['web_routes_count']})")


if __name__ == "__main__":
    main()
