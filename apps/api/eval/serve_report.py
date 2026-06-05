#!/usr/bin/env python3
"""
Serve the latest evaluation report as an interactive HTML dashboard.
Chạy: python eval/serve_report.py [--port 8080] [--open]
"""
from __future__ import annotations

import argparse
import http.server
import json
import os
import threading
import webbrowser
from pathlib import Path

RESULTS_DIR = Path(__file__).parent / "results"
REPORTS_DIR = Path(__file__).parent / "reports"

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Model Accuracy Dashboard — Private AI Gallery</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    :root {
      --bg: #0f1117;
      --surface: #1a1d2e;
      --surface2: #252840;
      --accent: #6366f1;
      --accent2: #8b5cf6;
      --success: #10b981;
      --danger: #ef4444;
      --warning: #f59e0b;
      --text: #e2e8f0;
      --muted: #64748b;
      --border: #2d3148;
    }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Inter', -apple-system, sans-serif;
      min-height: 100vh;
    }
    /* Header */
    .header {
      background: linear-gradient(135deg, #1a1d2e 0%, #252840 100%);
      border-bottom: 1px solid var(--border);
      padding: 24px 32px;
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .header-icon {
      width: 48px; height: 48px;
      background: linear-gradient(135deg, var(--accent), var(--accent2));
      border-radius: 12px;
      display: flex; align-items: center; justify-content: center;
      font-size: 24px;
    }
    .header h1 { font-size: 22px; font-weight: 700; }
    .header p { font-size: 13px; color: var(--muted); margin-top: 2px; }
    .header-meta { margin-left: auto; text-align: right; font-size: 12px; color: var(--muted); }
    
    /* Layout */
    .container { max-width: 1200px; margin: 0 auto; padding: 32px; }
    
    /* Overall score ring */
    .score-section {
      display: flex;
      gap: 24px;
      margin-bottom: 32px;
      flex-wrap: wrap;
    }
    .overall-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 32px;
      display: flex;
      align-items: center;
      gap: 32px;
      flex: 1;
      min-width: 280px;
    }
    .ring-container { position: relative; width: 120px; height: 120px; flex-shrink: 0; }
    .ring-label {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      text-align: center;
    }
    .ring-label .pct { font-size: 28px; font-weight: 800; }
    .ring-label .lbl { font-size: 11px; color: var(--muted); }
    svg.ring { transform: rotate(-90deg); }
    
    .overall-stats h2 { font-size: 20px; font-weight: 700; margin-bottom: 8px; }
    .stat-row { display: flex; gap: 24px; margin-top: 12px; flex-wrap: wrap; }
    .stat { text-align: center; }
    .stat .val { font-size: 24px; font-weight: 700; }
    .stat .lbl { font-size: 12px; color: var(--muted); margin-top: 2px; }
    
    /* Category cards */
    .category-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 16px;
      flex: 1;
    }
    .cat-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      transition: transform 0.2s, border-color 0.2s;
    }
    .cat-card:hover { transform: translateY(-2px); border-color: var(--accent); }
    .cat-card .cat-name {
      font-size: 13px; color: var(--muted); text-transform: uppercase;
      letter-spacing: 0.08em; margin-bottom: 8px;
    }
    .cat-card .cat-pct { font-size: 32px; font-weight: 800; }
    .cat-card .cat-detail { font-size: 12px; color: var(--muted); margin-top: 4px; }
    .cat-card .progress-bar {
      height: 6px; background: var(--border); border-radius: 3px; margin-top: 12px; overflow: hidden;
    }
    .cat-card .progress-fill {
      height: 100%; border-radius: 3px;
      transition: width 1s cubic-bezier(.4,0,.2,1);
    }
    
    /* Tests table */
    .section-title {
      font-size: 18px; font-weight: 700; margin-bottom: 16px;
      display: flex; align-items: center; gap: 8px;
    }
    .badge {
      font-size: 11px; padding: 2px 8px; border-radius: 20px;
      font-weight: 600; letter-spacing: 0.05em;
    }
    .badge-pass { background: rgba(16,185,129,0.15); color: var(--success); }
    .badge-fail { background: rgba(239,68,68,0.15); color: var(--danger); }
    .badge-warn { background: rgba(245,158,11,0.15); color: var(--warning); }
    
    .tests-table {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      margin-bottom: 32px;
    }
    .filter-bar {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex; gap: 8px; flex-wrap: wrap; align-items: center;
    }
    .filter-btn {
      padding: 6px 14px; border-radius: 20px; border: 1px solid var(--border);
      background: transparent; color: var(--muted); cursor: pointer;
      font-size: 12px; font-weight: 500; transition: all 0.15s;
    }
    .filter-btn:hover, .filter-btn.active {
      background: var(--accent); color: white; border-color: var(--accent);
    }
    .search-box {
      margin-left: auto;
      padding: 6px 12px; border-radius: 8px;
      border: 1px solid var(--border); background: var(--bg);
      color: var(--text); font-size: 12px;
    }
    table { width: 100%; border-collapse: collapse; }
    th {
      padding: 12px 16px; text-align: left;
      font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em;
      color: var(--muted); border-bottom: 1px solid var(--border);
      background: var(--surface2);
    }
    td { padding: 12px 16px; border-bottom: 1px solid var(--border); font-size: 13px; }
    tr:last-child td { border-bottom: none; }
    tr:hover td { background: rgba(99,102,241,0.05); }
    .status-icon { font-size: 16px; }
    .score-bar {
      display: flex; align-items: center; gap: 8px;
    }
    .score-mini-bar {
      flex: 1; height: 4px; background: var(--border); border-radius: 2px; overflow: hidden;
    }
    .score-mini-fill { height: 100%; border-radius: 2px; }
    .latency-chip {
      font-size: 11px; padding: 2px 6px; border-radius: 4px;
      background: var(--surface2); color: var(--muted);
    }
    .details-btn {
      font-size: 11px; padding: 3px 8px; border-radius: 4px;
      background: transparent; border: 1px solid var(--border);
      color: var(--muted); cursor: pointer;
    }
    .details-btn:hover { border-color: var(--accent); color: var(--accent); }
    
    /* Modal */
    .modal-overlay {
      display: none; position: fixed; inset: 0;
      background: rgba(0,0,0,0.7); z-index: 1000;
      align-items: center; justify-content: center;
    }
    .modal-overlay.open { display: flex; }
    .modal {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 16px; padding: 24px; max-width: 600px; width: 90%;
      max-height: 80vh; overflow-y: auto;
    }
    .modal h3 { font-size: 16px; font-weight: 700; margin-bottom: 16px; }
    pre {
      background: var(--bg); border: 1px solid var(--border);
      border-radius: 8px; padding: 16px; font-size: 12px;
      overflow-x: auto; white-space: pre-wrap; color: #a5f3fc;
    }
    .close-btn {
      float: right; background: none; border: none;
      color: var(--muted); cursor: pointer; font-size: 18px;
    }
    
    /* Responsive */
    @media (max-width: 600px) {
      .container { padding: 16px; }
      .header { padding: 16px; }
    }
    
    /* Animations */
    @keyframes slideIn {
      from { opacity: 0; transform: translateY(20px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .cat-card { animation: slideIn 0.4s ease both; }
    .cat-card:nth-child(2) { animation-delay: 0.05s; }
    .cat-card:nth-child(3) { animation-delay: 0.1s; }
    .cat-card:nth-child(4) { animation-delay: 0.15s; }
    .cat-card:nth-child(5) { animation-delay: 0.2s; }
  </style>
</head>
<body>

<div class="header">
  <div class="header-icon">🤖</div>
  <div>
    <h1>AI Model Accuracy Dashboard</h1>
    <p>Private AI Gallery — CLIP · Search · Duplicate Detection</p>
  </div>
  <div class="header-meta" id="headerMeta">Đang tải...</div>
</div>

<div class="container">

  <!-- Score Overview -->
  <div class="score-section">
    <div class="overall-card" id="overallCard">
      <div class="ring-container">
        <svg class="ring" viewBox="0 0 120 120" width="120" height="120">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#2d3148" stroke-width="12"/>
          <circle id="ringFill" cx="60" cy="60" r="52" fill="none" stroke="#6366f1"
                  stroke-width="12" stroke-linecap="round"
                  stroke-dasharray="326.7" stroke-dashoffset="326.7"
                  style="transition: stroke-dashoffset 1.5s cubic-bezier(.4,0,.2,1)"/>
        </svg>
        <div class="ring-label">
          <div class="pct" id="overallPct">—</div>
          <div class="lbl">accuracy</div>
        </div>
      </div>
      <div class="overall-stats">
        <h2>Overall Accuracy</h2>
        <p style="color:var(--muted);font-size:13px">Tổng hợp tất cả các model AI</p>
        <div class="stat-row">
          <div class="stat">
            <div class="val" id="totalTests">—</div>
            <div class="lbl">Total Tests</div>
          </div>
          <div class="stat">
            <div class="val" style="color:var(--success)" id="passedTests">—</div>
            <div class="lbl">Passed</div>
          </div>
          <div class="stat">
            <div class="val" style="color:var(--danger)" id="failedTests">—</div>
            <div class="lbl">Failed</div>
          </div>
        </div>
      </div>
    </div>
    
    <div class="category-grid" id="categoryGrid"></div>
  </div>

  <!-- Tests Table -->
  <div class="section-title">
    📋 Chi tiết Tests
    <span class="badge badge-pass" id="passCount">0 pass</span>
    <span class="badge badge-fail" id="failCount">0 fail</span>
  </div>

  <div class="tests-table">
    <div class="filter-bar">
      <button class="filter-btn active" onclick="filterTests('all')">Tất cả</button>
      <button class="filter-btn" onclick="filterTests('health')">Health</button>
      <button class="filter-btn" onclick="filterTests('embedding')">Embedding</button>
      <button class="filter-btn" onclick="filterTests('search')">Search</button>
      <button class="filter-btn" onclick="filterTests('duplicate')">Duplicate</button>
      <button class="filter-btn" onclick="filterTests('pipeline')">Pipeline</button>
      <button class="filter-btn" onclick="filterTests('failed')">❌ Failed only</button>
      <input class="search-box" placeholder="Tìm kiếm test..." oninput="searchTests(this.value)" />
    </div>
    <table id="testsTable">
      <thead>
        <tr>
          <th>Status</th>
          <th>Test ID</th>
          <th>Category</th>
          <th>Description</th>
          <th>Score</th>
          <th>Latency</th>
          <th>Details</th>
        </tr>
      </thead>
      <tbody id="testsBody"></tbody>
    </table>
  </div>
</div>

<!-- Modal -->
<div class="modal-overlay" id="modalOverlay" onclick="closeModal()">
  <div class="modal" onclick="event.stopPropagation()">
    <button class="close-btn" onclick="closeModal()">✕</button>
    <h3 id="modalTitle">Test Details</h3>
    <pre id="modalContent"></pre>
  </div>
</div>

<script>
let allResults = [];
let currentFilter = 'all';

const CAT_COLORS = {
  health: '#10b981',
  embedding: '#6366f1',
  search: '#f59e0b',
  duplicate: '#ef4444',
  pipeline: '#8b5cf6',
};

const CAT_ICONS = {
  health: '💚', embedding: '🧠', search: '🔍', duplicate: '🔁', pipeline: '⚙️',
};

async function loadReport() {
  try {
    const r = await fetch('/api/latest-report');
    const report = await r.json();
    renderDashboard(report);
  } catch(e) {
    document.getElementById('overallPct').textContent = 'ERR';
    document.getElementById('testsBody').innerHTML = 
      `<tr><td colspan="7" style="text-align:center;color:#ef4444;padding:32px">
        ❌ Không thể tải report. Chạy: <code>python eval/run_eval.py</code> trước.
      </td></tr>`;
  }
}

function renderDashboard(report) {
  // Header meta
  const ts = new Date(report.timestamp).toLocaleString('vi-VN');
  document.getElementById('headerMeta').innerHTML = 
    `<div>API: <strong>${report.api_base}</strong></div><div>${ts}</div>`;

  // Overall ring
  const pct = Math.round(report.overall_accuracy * 100);
  document.getElementById('overallPct').textContent = pct + '%';
  document.getElementById('overallPct').style.color = pct >= 80 ? 'var(--success)' : pct >= 60 ? 'var(--warning)' : 'var(--danger)';
  document.getElementById('totalTests').textContent = report.total_tests;
  document.getElementById('passedTests').textContent = report.passed_tests;
  document.getElementById('failedTests').textContent = report.total_tests - report.passed_tests;

  setTimeout(() => {
    const circumference = 326.7;
    const offset = circumference * (1 - report.overall_accuracy);
    const ring = document.getElementById('ringFill');
    ring.style.strokeDashoffset = offset;
    ring.style.stroke = pct >= 80 ? 'var(--success)' : pct >= 60 ? 'var(--warning)' : 'var(--danger)';
  }, 100);

  // Category grid
  const grid = document.getElementById('categoryGrid');
  grid.innerHTML = '';
  for (const [cat, stats] of Object.entries(report.categories)) {
    const color = CAT_COLORS[cat] || '#6366f1';
    const icon = CAT_ICONS[cat] || '📊';
    const div = document.createElement('div');
    div.className = 'cat-card';
    div.innerHTML = `
      <div class="cat-name">${icon} ${cat}</div>
      <div class="cat-pct" style="color:${color}">${stats.accuracy_pct}%</div>
      <div class="cat-detail">${stats.passed}/${stats.total} passed · avg score ${stats.avg_score}%</div>
      <div class="progress-bar">
        <div class="progress-fill" style="width:${stats.accuracy_pct}%;background:${color}" 
             data-target="${stats.accuracy_pct}"></div>
      </div>
    `;
    grid.appendChild(div);
  }

  // Tests
  allResults = report.results || [];
  renderTests(allResults);

  // Counts
  const passed = allResults.filter(r => r.passed).length;
  const failed = allResults.length - passed;
  document.getElementById('passCount').textContent = `${passed} pass`;
  document.getElementById('failCount').textContent = `${failed} fail`;
}

function renderTests(results) {
  const tbody = document.getElementById('testsBody');
  tbody.innerHTML = '';
  
  if (!results.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:32px">Không có test nào phù hợp.</td></tr>';
    return;
  }

  for (const r of results) {
    const color = r.passed ? 'var(--success)' : 'var(--danger)';
    const scorePct = Math.round((r.score || 0) * 100);
    const scoreColor = scorePct >= 80 ? 'var(--success)' : scorePct >= 50 ? 'var(--warning)' : 'var(--danger)';
    const catColor = CAT_COLORS[r.category] || '#6366f1';
    
    const tr = document.createElement('tr');
    tr.dataset.category = r.category;
    tr.dataset.passed = r.passed;
    tr.innerHTML = `
      <td class="status-icon">${r.passed ? '✅' : '❌'}</td>
      <td><code style="font-size:11px;color:var(--muted)">${r.test_id}</code></td>
      <td><span class="badge" style="background:${catColor}22;color:${catColor}">${r.category}</span></td>
      <td style="max-width:300px">${r.description}</td>
      <td>
        <div class="score-bar">
          <span style="color:${scoreColor};font-weight:600;min-width:36px">${scorePct}%</span>
          <div class="score-mini-bar">
            <div class="score-mini-fill" style="width:${scorePct}%;background:${scoreColor}"></div>
          </div>
        </div>
      </td>
      <td>${r.latency_ms > 0 ? `<span class="latency-chip">${Math.round(r.latency_ms)}ms</span>` : '—'}</td>
      <td><button class="details-btn" onclick="showDetails(${JSON.stringify(JSON.stringify(r))})">View</button></td>
    `;
    tbody.appendChild(tr);
  }
}

function filterTests(cat) {
  currentFilter = cat;
  document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');
  
  let filtered = allResults;
  if (cat === 'failed') filtered = allResults.filter(r => !r.passed);
  else if (cat !== 'all') filtered = allResults.filter(r => r.category === cat);
  renderTests(filtered);
}

function searchTests(query) {
  const q = query.toLowerCase();
  let base = currentFilter === 'all' ? allResults 
    : currentFilter === 'failed' ? allResults.filter(r => !r.passed)
    : allResults.filter(r => r.category === currentFilter);
  renderTests(base.filter(r => r.test_id.includes(q) || r.description.toLowerCase().includes(q)));
}

function showDetails(jsonStr) {
  const r = JSON.parse(jsonStr);
  document.getElementById('modalTitle').textContent = `[${r.test_id}] ${r.description}`;
  document.getElementById('modalContent').textContent = JSON.stringify({
    passed: r.passed,
    score: r.score,
    latency_ms: r.latency_ms,
    error: r.error,
    details: r.details,
  }, null, 2);
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

loadReport();
setInterval(loadReport, 30000); // Auto-refresh mỗi 30s
</script>
</body>
</html>
"""


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass  # Suppress default logs

    def do_GET(self):
        if self.path == "/" or self.path == "/index.html":
            self._serve_html()
        elif self.path == "/api/latest-report":
            self._serve_latest_report()
        else:
            self.send_response(404)
            self.end_headers()

    def _serve_html(self):
        content = HTML_TEMPLATE.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", len(content))
        self.end_headers()
        self.wfile.write(content)

    def _serve_latest_report(self):
        try:
            reports = sorted(RESULTS_DIR.glob("eval_*.json"), reverse=True)
            if not reports:
                self.send_response(404)
                self.end_headers()
                return
            data = reports[0].read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", len(data))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            self.send_response(500)
            self.end_headers()
            self.wfile.write(str(e).encode())


def main():
    parser = argparse.ArgumentParser(description="Serve evaluation report dashboard")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--open", action="store_true", help="Tự động mở browser")
    args = parser.parse_args()

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    server = http.server.HTTPServer(("0.0.0.0", args.port), Handler)
    url = f"http://localhost:{args.port}"
    print(f"\n🌐 Dashboard đang chạy tại: \033[1;36m{url}\033[0m")
    print(f"   Nhấn Ctrl+C để dừng.\n")

    if args.open:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nĐã dừng dashboard.")


if __name__ == "__main__":
    main()
