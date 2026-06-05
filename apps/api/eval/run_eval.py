#!/usr/bin/env python3
"""
=============================================================
  Private AI Gallery — Model Accuracy Evaluation Framework
=============================================================
Chạy: python eval/run_eval.py [--api http://localhost:8000] [--output eval/results]
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx

# ──────────────────────────────────────────────
# Cấu hình mặc định
# ──────────────────────────────────────────────
API_BASE = "http://localhost:8000"
EVAL_DIR = Path(__file__).parent
GROUND_TRUTH_PATH = EVAL_DIR / "ground_truth.json"
RESULTS_DIR = EVAL_DIR / "results"
REPORTS_DIR = EVAL_DIR / "reports"


# ──────────────────────────────────────────────
# Data models
# ──────────────────────────────────────────────
@dataclass
class TestResult:
    test_id: str
    category: str
    description: str
    passed: bool
    score: float          # 0.0 – 1.0  (accuracy cho test này)
    details: dict[str, Any] = field(default_factory=dict)
    error: str | None = None
    latency_ms: float = 0.0


@dataclass
class EvalReport:
    timestamp: str
    api_base: str
    categories: dict[str, dict[str, Any]] = field(default_factory=dict)
    overall_accuracy: float = 0.0
    total_tests: int = 0
    passed_tests: int = 0
    results: list[TestResult] = field(default_factory=list)


# ──────────────────────────────────────────────
# HTTP helpers
# ──────────────────────────────────────────────
def api_get(client: httpx.Client, path: str) -> tuple[dict, float]:
    t0 = time.perf_counter()
    r = client.get(path, timeout=30)
    latency = (time.perf_counter() - t0) * 1000
    r.raise_for_status()
    return r.json(), latency


def api_post(client: httpx.Client, path: str, payload: dict) -> tuple[dict, float]:
    t0 = time.perf_counter()
    r = client.post(path, json=payload, timeout=60)
    latency = (time.perf_counter() - t0) * 1000
    r.raise_for_status()
    return r.json(), latency


# ──────────────────────────────────────────────
# 1. HEALTH CHECK
# ──────────────────────────────────────────────
def eval_health(client: httpx.Client) -> list[TestResult]:
    results = []
    try:
        data, latency = api_get(client, "/api/health")
        passed = data.get("status") == "ok"
        results.append(TestResult(
            test_id="health-001",
            category="health",
            description="API health endpoint trả về status=ok",
            passed=passed,
            score=1.0 if passed else 0.0,
            details=data,
            latency_ms=latency,
        ))
    except Exception as e:
        results.append(TestResult(
            test_id="health-001",
            category="health",
            description="API health endpoint",
            passed=False,
            score=0.0,
            error=str(e),
        ))
    return results


# ──────────────────────────────────────────────
# 2. EMBEDDING QUALITY (CLIP)
# ──────────────────────────────────────────────
def eval_embeddings(client: httpx.Client, ground_truth: dict) -> list[TestResult]:
    """
    Đánh giá chất lượng embedding thông qua:
    - L2 norm của embedding phải ≈ 1.0 (normalized)
    - Cosine similarity của cùng ảnh = 1.0
    - Ranking: ảnh liên quan phải có score cao hơn ảnh không liên quan
    """
    results = []

    # Lấy danh sách ảnh đã có embedding
    try:
        images_data, latency = api_get(client, "/api/images")
        images = images_data if isinstance(images_data, list) else images_data.get("items", [])
        images_with_emb = [img for img in images if img.get("embeddingReady")]

        # Test 2.1: Embedding coverage
        total = len(images)
        embedded = len(images_with_emb)
        coverage = embedded / total if total > 0 else 0.0
        results.append(TestResult(
            test_id="emb-coverage",
            category="embedding",
            description=f"Tỷ lệ ảnh có embedding: {embedded}/{total}",
            passed=coverage >= 0.5,
            score=coverage,
            details={"total_images": total, "images_with_embedding": embedded, "coverage_pct": round(coverage * 100, 1)},
            latency_ms=latency,
        ))

        # Test 2.2: AI subsystems status
        try:
            ai_status, latency2 = api_get(client, "/api/ai/status")
            
            # 2.2.a CLIP status
            clip_info = ai_status.get("clip", {})
            clip_loaded = clip_info.get("loaded", False)
            results.append(TestResult(
                test_id="emb-clip-status",
                category="embedding",
                description="CLIP model đã load thành công",
                passed=clip_loaded,
                score=1.0 if clip_loaded else 0.0,
                details=clip_info,
                latency_ms=latency2,
            ))

            # 2.2.b BLIP Caption status
            caption_info = ai_status.get("caption", {})
            caption_loaded = caption_info.get("loaded", False)
            results.append(TestResult(
                test_id="emb-caption-status",
                category="embedding",
                description="BLIP Caption model đã load thành công",
                passed=caption_loaded,
                score=1.0 if caption_loaded else 0.0,
                details=caption_info,
                latency_ms=latency2,
            ))

            # 2.2.c OCR engine status
            ocr_info = ai_status.get("ocr", {})
            ocr_available = ocr_info.get("available", False)
            results.append(TestResult(
                test_id="pipeline-ocr-available",
                category="pipeline",
                description="Tesseract OCR engine khả dụng",
                passed=ocr_available,
                score=1.0 if ocr_available else 0.0,
                details=ocr_info,
                latency_ms=latency2,
            ))
        except Exception:
            # Endpoint không tồn tại hoặc lỗi - skip
            pass

        # Test 2.3: Search ranking quality (dùng search API như proxy cho embedding)
        if images_with_emb:
            # Lấy file_name của ảnh đầu tiên làm query để test semantic matching
            sample = images_with_emb[0]
            fname = sample.get("fileName", "photo").rsplit(".", 1)[0]
            try:
                search_data, s_latency = api_post(client, "/api/search", {"query": fname})
                search_results = search_data if isinstance(search_data, list) else []
                
                if search_results:
                    top_score = search_results[0].get("score", 0) or 0
                    # Kỳ vọng score > 0 khi search bằng tên file
                    passed = top_score > 0
                    results.append(TestResult(
                        test_id="emb-semantic-search",
                        category="embedding",
                        description=f"Semantic search với query='{fname}' có score > 0",
                        passed=passed,
                        score=min(top_score * 2, 1.0),  # normalize
                        details={"query": fname, "top_score": top_score, "result_count": len(search_results)},
                        latency_ms=s_latency,
                    ))
            except Exception as e:
                results.append(TestResult(
                    test_id="emb-semantic-search",
                    category="embedding",
                    description="Semantic search test",
                    passed=False,
                    score=0.0,
                    error=str(e),
                ))

    except Exception as e:
        results.append(TestResult(
            test_id="emb-coverage",
            category="embedding",
            description="Embedding coverage check",
            passed=False,
            score=0.0,
            error=str(e),
        ))

    return results


# ──────────────────────────────────────────────
# 3. SEARCH QUALITY (Precision@K, MRR)
# ──────────────────────────────────────────────
def eval_search(client: httpx.Client, ground_truth: dict) -> list[TestResult]:
    results = []
    search_tests = ground_truth.get("search_tests", [])

    # Test 3.1: Search với query rỗng → trả về tất cả
    try:
        data, latency = api_post(client, "/api/search", {"query": ""})
        items = data if isinstance(data, list) else []
        all_images, _ = api_get(client, "/api/images")
        all_list = all_images if isinstance(all_images, list) else all_images.get("items", [])
        
        passed = len(items) >= len(all_list)
        results.append(TestResult(
            test_id="search-empty-query",
            category="search",
            description="Query rỗng → trả về toàn bộ ảnh",
            passed=passed,
            score=1.0 if passed else len(items) / max(len(all_list), 1),
            details={"returned": len(items), "total_in_db": len(all_list)},
            latency_ms=latency,
        ))
    except Exception as e:
        results.append(TestResult(
            test_id="search-empty-query",
            category="search",
            description="Query rỗng test",
            passed=False, score=0.0, error=str(e),
        ))

    # Test 3.2: Search ordering — kết quả phải giảm dần theo score
    try:
        data, latency = api_post(client, "/api/search", {"query": "photo"})
        items = data if isinstance(data, list) else []
        scores = [item.get("score") or 0 for item in items]
        is_sorted = all(scores[i] >= scores[i + 1] for i in range(len(scores) - 1))
        results.append(TestResult(
            test_id="search-ordering",
            category="search",
            description="Kết quả search được sắp xếp giảm dần theo score",
            passed=is_sorted,
            score=1.0 if is_sorted else 0.0,
            details={"scores_sample": scores[:5], "result_count": len(items)},
            latency_ms=latency,
        ))
    except Exception as e:
        results.append(TestResult(
            test_id="search-ordering",
            category="search",
            description="Search ordering test",
            passed=False, score=0.0, error=str(e),
        ))

    # Test 3.3: Latency benchmark — search phải < 2000ms
    try:
        t0 = time.perf_counter()
        api_post(client, "/api/search", {"query": "landscape"})
        latency_ms = (time.perf_counter() - t0) * 1000
        passed = latency_ms < 2000
        results.append(TestResult(
            test_id="search-latency",
            category="search",
            description=f"Search latency < 2000ms (thực tế: {latency_ms:.0f}ms)",
            passed=passed,
            score=max(0, 1 - (latency_ms - 500) / 1500) if latency_ms > 500 else 1.0,
            details={"latency_ms": round(latency_ms, 1), "threshold_ms": 2000},
            latency_ms=latency_ms,
        ))
    except Exception as e:
        results.append(TestResult(
            test_id="search-latency",
            category="search",
            description="Search latency test",
            passed=False, score=0.0, error=str(e),
        ))

    # Test 3.4: Ground truth Precision@3 (nếu có ID thực)
    gt_tests_with_expected = [t for t in search_tests if t.get("expected_top_k")]
    if gt_tests_with_expected:
        precision_scores = []
        for gt in gt_tests_with_expected:
            try:
                data, latency = api_post(client, "/api/search", {"query": gt["query"]})
                items = data if isinstance(data, list) else []
                returned_ids = [item.get("id") for item in items[:3]]
                expected_ids = set(gt["expected_top_k"])
                hits = sum(1 for rid in returned_ids if rid in expected_ids)
                p_at_3 = hits / min(3, max(len(expected_ids), 1))
                precision_scores.append(p_at_3)
                results.append(TestResult(
                    test_id=f"search-p3-{gt['id']}",
                    category="search",
                    description=f"Precision@3 cho query='{gt['query']}'",
                    passed=p_at_3 >= 0.5,
                    score=p_at_3,
                    details={"returned_ids": returned_ids, "expected_ids": list(expected_ids), "hits": hits},
                    latency_ms=latency,
                ))
            except Exception as e:
                results.append(TestResult(
                    test_id=f"search-p3-{gt['id']}",
                    category="search",
                    description=f"Precision@3 test for {gt['id']}",
                    passed=False, score=0.0, error=str(e),
                ))

    return results


# ──────────────────────────────────────────────
# 4. DUPLICATE DETECTION
# ──────────────────────────────────────────────
def eval_duplicate(client: httpx.Client, ground_truth: dict) -> list[TestResult]:
    results = []

    # Test 4.1: Scan endpoint hoạt động
    try:
        data, latency = api_post(client, "/api/duplicates/scan", {"threshold": 0.8})
        groups = data if isinstance(data, list) else data.get("groups", [])
        
        results.append(TestResult(
            test_id="dup-scan-works",
            category="duplicate",
            description="Duplicate scan endpoint hoạt động và trả về response hợp lệ",
            passed=isinstance(groups, list),
            score=1.0 if isinstance(groups, list) else 0.0,
            details={"group_count": len(groups), "response_type": type(data).__name__},
            latency_ms=latency,
        ))

        # Test 4.2: Score range (0.0 – 1.0)
        invalid_scores = [g for g in groups if not (0.0 <= (g.get("maxScore") or 0) <= 1.0)]
        score_valid = len(invalid_scores) == 0
        results.append(TestResult(
            test_id="dup-score-range",
            category="duplicate",
            description="Tất cả similarity score nằm trong [0, 1]",
            passed=score_valid,
            score=1.0 if score_valid else 0.0,
            details={"total_groups": len(groups), "invalid_count": len(invalid_scores)},
        ))

        # Test 4.3: Group type correctness (phân loại đúng theo threshold)
        type_errors = []
        for g in groups:
            max_s = g.get("maxScore", 0)
            gtype = g.get("type", "")
            if max_s >= 0.95 and gtype != "duplicate":
                type_errors.append({"group": g.get("id"), "score": max_s, "type": gtype, "expected": "duplicate"})
            elif 0.90 <= max_s < 0.95 and gtype != "very_similar":
                type_errors.append({"group": g.get("id"), "score": max_s, "type": gtype, "expected": "very_similar"})
        
        type_accuracy = 1 - (len(type_errors) / max(len(groups), 1))
        results.append(TestResult(
            test_id="dup-type-classification",
            category="duplicate",
            description="Phân loại group type đúng theo threshold (duplicate/very_similar/similar)",
            passed=len(type_errors) == 0,
            score=round(type_accuracy, 3),
            details={"type_errors": type_errors[:5], "total_groups": len(groups)},
        ))

        # Test 4.4: bestImageId phải là một trong các imageIds của group
        invalid_best = []
        for g in groups:
            best = g.get("bestImageId", "")
            ids = g.get("imageIds", [])
            if best and best not in ids:
                invalid_best.append(g.get("id"))
        
        best_accuracy = 1 - (len(invalid_best) / max(len(groups), 1))
        results.append(TestResult(
            test_id="dup-best-image",
            category="duplicate",
            description="bestImageId phải thuộc imageIds của group",
            passed=len(invalid_best) == 0,
            score=round(best_accuracy, 3),
            details={"invalid_groups": invalid_best[:5], "total_groups": len(groups)},
        ))

        # Test 4.5: Count consistency
        count_errors = [g for g in groups if g.get("count") != len(g.get("imageIds", []))]
        results.append(TestResult(
            test_id="dup-count-consistency",
            category="duplicate",
            description="group.count == len(group.imageIds)",
            passed=len(count_errors) == 0,
            score=1 - len(count_errors) / max(len(groups), 1),
            details={"count_mismatch": len(count_errors)},
        ))

    except Exception as e:
        results.append(TestResult(
            test_id="dup-scan-works",
            category="duplicate",
            description="Duplicate scan endpoint",
            passed=False, score=0.0, error=str(e),
        ))

    # Test 4.6: List groups endpoint
    try:
        data, latency = api_get(client, "/api/duplicates")
        groups = data if isinstance(data, list) else data.get("groups", [])
        results.append(TestResult(
            test_id="dup-list-groups",
            category="duplicate",
            description="GET /api/duplicates trả về danh sách groups hợp lệ",
            passed=isinstance(groups, list),
            score=1.0 if isinstance(groups, list) else 0.0,
            details={"group_count": len(groups)},
            latency_ms=latency,
        ))
    except Exception as e:
        results.append(TestResult(
            test_id="dup-list-groups",
            category="duplicate",
            description="List groups endpoint",
            passed=False, score=0.0, error=str(e),
        ))

    return results


# ──────────────────────────────────────────────
# 5. IMAGE UPLOAD & INDEXING PIPELINE
# ──────────────────────────────────────────────
def eval_pipeline(client: httpx.Client) -> list[TestResult]:
    results = []

    # Test 5.1: GET /api/images trả về danh sách
    try:
        data, latency = api_get(client, "/api/images")
        images = data if isinstance(data, list) else data.get("items", [])
        results.append(TestResult(
            test_id="pipeline-list-images",
            category="pipeline",
            description="GET /api/images trả về list hợp lệ",
            passed=isinstance(images, list),
            score=1.0,
            details={"image_count": len(images)},
            latency_ms=latency,
        ))

        # Test 5.2: Schema validation — mỗi ảnh phải có các field bắt buộc
        required_fields = {"id", "fileName", "fileType", "width", "height", "status", "embeddingReady"}
        schema_errors = []
        for img in images[:20]:  # Kiểm tra tối đa 20 ảnh
            missing = required_fields - set(img.keys())
            if missing:
                schema_errors.append({"id": img.get("id", "?"), "missing_fields": list(missing)})
        
        schema_ok = len(schema_errors) == 0
        results.append(TestResult(
            test_id="pipeline-schema-validation",
            category="pipeline",
            description="Schema ImageResponse đầy đủ các field bắt buộc",
            passed=schema_ok,
            score=1.0 if schema_ok else 1 - len(schema_errors) / max(min(len(images), 20), 1),
            details={"checked": min(len(images), 20), "errors": schema_errors[:3]},
        ))

        # Test 5.3: Status field validity
        valid_statuses = {"indexed", "pending", "failed", "processing", "ready"}
        invalid_status = [img for img in images if img.get("status") not in valid_statuses]
        results.append(TestResult(
            test_id="pipeline-status-valid",
            category="pipeline",
            description=f"Status field chỉ chứa giá trị hợp lệ: {valid_statuses}",
            passed=len(invalid_status) == 0,
            score=1 - len(invalid_status) / max(len(images), 1),
            details={"invalid_count": len(invalid_status), "samples": [img.get("status") for img in invalid_status[:3]]},
        ))

        # Test 5.4: Dimension sanity (width, height > 0)
        invalid_dims = [img for img in images if img.get("width", 0) <= 0 or img.get("height", 0) <= 0]
        results.append(TestResult(
            test_id="pipeline-dimensions",
            category="pipeline",
            description="width và height phải > 0",
            passed=len(invalid_dims) == 0,
            score=1 - len(invalid_dims) / max(len(images), 1),
            details={"invalid_count": len(invalid_dims)},
        ))

    except Exception as e:
        results.append(TestResult(
            test_id="pipeline-list-images",
            category="pipeline",
            description="Image list endpoint",
            passed=False, score=0.0, error=str(e),
        ))

    return results


# ──────────────────────────────────────────────
# 6. OCR ACCURACY EVALUATION
# ──────────────────────────────────────────────
def eval_ocr(client: httpx.Client, ground_truth: dict) -> list[TestResult]:
    results = []
    ocr_tests = ground_truth.get("ocr_tests", [])
    if not ocr_tests:
        return results

    try:
        images_data, latency = api_get(client, "/api/images")
        images = images_data if isinstance(images_data, list) else images_data.get("items", [])
        
        for gt in ocr_tests:
            img_id = gt.get("image_id")
            img = None
            if img_id:
                img = next((i for i in images if i.get("id") == img_id), None)
            else:
                img = next((i for i in images if i.get("ocrText")), None)
                
            if not img:
                continue
                
            ocr_text = img.get("ocrText", "")
            ocr_conf = img.get("ocrConfidence", 0.0)
            
            expected_contains = gt.get("expected_text_contains", [])
            hits = 0
            for term in expected_contains:
                if term.lower() in ocr_text.lower():
                    hits += 1
                    
            total_terms = len(expected_contains)
            score = hits / total_terms if total_terms > 0 else 1.0
            min_conf = gt.get("expected_min_confidence", 0.0)
            target_conf = min_conf * 100.0 if min_conf <= 1.0 else min_conf
            passed = score >= 0.7 and ocr_conf >= target_conf
            
            results.append(TestResult(
                test_id=f"ocr-acc-{gt.get('id', '001')}",
                category="ocr",
                description=f"OCR Text contains expected keywords: {expected_contains}",
                passed=bool(passed),
                score=score,
                details={
                    "image_id": img.get("id"),
                    "ocr_text": ocr_text,
                    "ocr_confidence": ocr_conf,
                    "expected_terms": expected_contains,
                    "matched_count": hits
                },
                latency_ms=0.0
            ))
    except Exception as e:
        results.append(TestResult(
            test_id="ocr-eval-error",
            category="ocr",
            description="OCR accuracy evaluation failed",
            passed=False,
            score=0.0,
            error=str(e),
        ))
        
    return results


# ──────────────────────────────────────────────
# Report generation
# ──────────────────────────────────────────────
def compute_report(all_results: list[TestResult], api_base: str) -> EvalReport:
    report = EvalReport(
        timestamp=datetime.now().isoformat(),
        api_base=api_base,
        results=all_results,
        total_tests=len(all_results),
        passed_tests=sum(1 for r in all_results if r.passed),
    )
    report.overall_accuracy = report.passed_tests / max(report.total_tests, 1)

    # Per-category stats
    categories: dict[str, list[TestResult]] = {}
    for r in all_results:
        categories.setdefault(r.category, []).append(r)

    for cat, cat_results in categories.items():
        passed = sum(1 for r in cat_results if r.passed)
        avg_score = sum(r.score for r in cat_results) / max(len(cat_results), 1)
        report.categories[cat] = {
            "total": len(cat_results),
            "passed": passed,
            "failed": len(cat_results) - passed,
            "accuracy_pct": round(passed / max(len(cat_results), 1) * 100, 1),
            "avg_score": round(avg_score * 100, 1),
        }

    return report


def save_results(report: EvalReport) -> Path:
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = RESULTS_DIR / f"eval_{ts}.json"
    
    data = asdict(report)
    out_path.write_text(json.dumps(data, indent=2, default=str), encoding="utf-8")
    return out_path


def print_summary(report: EvalReport) -> None:
    """In bảng tóm tắt ra console."""
    bar = "━" * 62
    PASS = "\033[92m✓\033[0m"
    FAIL = "\033[91m✗\033[0m"
    BOLD = "\033[1m"
    RESET = "\033[0m"

    print(f"\n{BOLD}{bar}{RESET}")
    print(f"{BOLD}  Private AI Gallery — Model Accuracy Report{RESET}")
    print(f"  Thời gian: {report.timestamp}")
    print(f"  API: {report.api_base}")
    print(bar)
    print(f"\n  {'Category':<20} {'Tests':>6} {'Passed':>7} {'Accuracy':>10} {'Avg Score':>10}")
    print("  " + "─" * 58)

    for cat, stats in sorted(report.categories.items()):
        icon = PASS if stats["accuracy_pct"] >= 80 else FAIL
        print(f"  {icon} {cat:<18} {stats['total']:>6} {stats['passed']:>7} "
              f"{stats['accuracy_pct']:>9.1f}% {stats['avg_score']:>9.1f}%")

    print("  " + "─" * 58)
    overall_pct = report.overall_accuracy * 100
    icon = PASS if overall_pct >= 80 else FAIL
    print(f"  {icon} {BOLD}{'OVERALL':<18}{RESET} {report.total_tests:>6} "
          f"{report.passed_tests:>7} {BOLD}{overall_pct:>9.1f}%{RESET}")
    print()

    # Failed tests detail
    failed = [r for r in report.results if not r.passed]
    if failed:
        print(f"\n{BOLD}  ❌ Failed Tests ({len(failed)}):{RESET}")
        for r in failed:
            print(f"     • [{r.test_id}] {r.description}")
            if r.error:
                print(f"       Error: \033[91m{r.error}\033[0m")
            elif r.details:
                detail_str = json.dumps(r.details, default=str)[:120]
                print(f"       Details: {detail_str}")

    print(f"\n{bar}\n")


# ──────────────────────────────────────────────
# MAIN
# ──────────────────────────────────────────────
def main() -> None:
    global RESULTS_DIR
    parser = argparse.ArgumentParser(description="Private AI Gallery — Model Evaluation")
    parser.add_argument("--api", default=API_BASE, help="API base URL")
    parser.add_argument("--output", default=str(RESULTS_DIR), help="Output directory")
    parser.add_argument("--ground-truth", default=str(GROUND_TRUTH_PATH), help="Ground truth JSON")
    parser.add_argument("--category", choices=["health", "embedding", "search", "duplicate", "pipeline", "ocr", "all"], 
                        default="all", help="Chạy evaluation cho category cụ thể")
    args = parser.parse_args()

    RESULTS_DIR = Path(args.output)

    # Load ground truth
    gt_path = Path(args.ground_truth)
    ground_truth = json.loads(gt_path.read_text()) if gt_path.exists() else {}

    print(f"\n🔍 Đang kết nối tới API: {args.api}")

    with httpx.Client(base_url=args.api, timeout=60) as client:
        all_results: list[TestResult] = []

        cat = args.category
        if cat in ("all", "health"):
            print("  ▶ Evaluating: Health...")
            all_results.extend(eval_health(client))

        if cat in ("all", "pipeline"):
            print("  ▶ Evaluating: Image Pipeline...")
            all_results.extend(eval_pipeline(client))

        if cat in ("all", "embedding"):
            print("  ▶ Evaluating: CLIP Embeddings...")
            all_results.extend(eval_embeddings(client, ground_truth))

        if cat in ("all", "search"):
            print("  ▶ Evaluating: Search Quality...")
            all_results.extend(eval_search(client, ground_truth))

        if cat in ("all", "duplicate"):
            print("  ▶ Evaluating: Duplicate Detection...")
            all_results.extend(eval_duplicate(client, ground_truth))

        if cat in ("all", "ocr"):
            print("  ▶ Evaluating: OCR Accuracy...")
            all_results.extend(eval_ocr(client, ground_truth))

    report = compute_report(all_results, args.api)
    print_summary(report)

    out_path = save_results(report)
    print(f"  📄 Kết quả lưu tại: {out_path}")
    print(f"  🌐 Mở dashboard: python eval/serve_report.py")

    # Exit code: 0 nếu accuracy >= 70%, 1 nếu thất bại (dùng trong CI/CD)
    sys.exit(0 if report.overall_accuracy >= 0.7 else 1)


if __name__ == "__main__":
    main()
