import { SERVER_VERSION } from '../../../server-core/src/http-utils.mjs';
import { FAVICON_SVG } from '../../../server-core/src/ui.mjs';

const FAVICON_DATA_URI = 'data:image/svg+xml,' + encodeURIComponent(FAVICON_SVG);

const SEATS_STYLES = `  :root {
    --primary: #f54e00;
    --primary-active: #d04200;
    --primary-soft: rgba(245, 78, 0, 0.1);
    --on-primary: #ffffff;
    --canvas: #f7f7f4;
    --canvas-soft: #fafaf7;
    --surface-card: #ffffff;
    --surface-strong: #e6e5e0;
    --hairline: #e6e5e0;
    --hairline-soft: #efeee8;
    --hairline-strong: #cfcdc4;
    --ink: #26251e;
    --body: #5a5852;
    --muted: #807d72;
    --hover: rgba(38, 37, 30, 0.045);
    --good: #1f8a65;
    --good-bg: rgba(31, 138, 101, 0.11);
    --danger: #cf2d56;
    --danger-bg: rgba(207, 45, 86, 0.11);
    --seat-occupied: #2c2a23;
    --seat-occupied-ring: rgba(38, 37, 30, 0.16);
    --r-xs: 4px;
    --r-sm: 6px;
    --r-md: 10px;
    --r-lg: 14px;
    --r-pill: 9999px;
    --font-sans: "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", Arial, sans-serif;
    --font-mono: "JetBrains Mono", "SFMono-Regular", ui-monospace, Menlo, Consolas, monospace;
  }

  [data-theme="dark"] {
    --primary: #f54e00;
    --primary-active: #ff641f;
    --primary-soft: rgba(245, 78, 0, 0.18);
    --on-primary: #ffffff;
    --canvas: #171612;
    --canvas-soft: #1c1b17;
    --surface-card: #22211c;
    --surface-strong: #2d2c26;
    --hairline: #2f2e28;
    --hairline-soft: #262520;
    --hairline-strong: #44423a;
    --ink: #efefe9;
    --body: #b8b5aa;
    --muted: #8c897f;
    --hover: rgba(255, 255, 255, 0.055);
    --good: #34b385;
    --good-bg: rgba(52, 179, 133, 0.16);
    --danger: #f05277;
    --danger-bg: rgba(240, 82, 119, 0.16);
    --seat-occupied: #d6d3c7;
    --seat-occupied-ring: rgba(239, 239, 233, 0.18);
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { min-height: 100%; }
  html { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  body {
    background: var(--canvas);
    color: var(--ink);
    font-family: var(--font-sans);
    font-size: 14px;
    line-height: 1.5;
  }
  button, input { font: inherit; color: inherit; }
  button:focus-visible, input:focus-visible, a:focus-visible {
    outline: 1.5px solid var(--primary);
    outline-offset: 2px;
  }
  .mono, .num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }
  .hidden { display: none !important; }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 36px;
    padding: 0 14px;
    border-radius: var(--r-sm);
    border: 1px solid var(--hairline);
    background: var(--surface-card);
    color: var(--ink);
    font-size: 13px;
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
  }
  .btn:hover:not(:disabled) {
    background: var(--hover);
    border-color: var(--hairline-strong);
  }
  .btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .btn-sm { height: 30px; padding: 0 10px; font-size: 12.5px; }
  .btn-xs { height: 26px; padding: 0 9px; font-size: 12px; }
  .btn-primary {
    background: var(--primary);
    border-color: var(--primary);
    color: var(--on-primary);
  }
  .btn-primary:hover:not(:disabled) {
    background: var(--primary-active);
    border-color: var(--primary-active);
    color: var(--on-primary);
  }
  .btn-ghost {
    background: transparent;
    border-color: transparent;
  }
  .btn-ghost:hover:not(:disabled) {
    background: var(--hover);
    border-color: var(--hairline);
  }

  .gate-wrap {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px;
    position: relative;
  }
  .gate-utils {
    position: absolute;
    top: 16px;
    right: 18px;
    display: flex;
    gap: 6px;
  }
  .gate-card {
    width: 100%;
    max-width: 390px;
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 28px 26px;
  }
  .gate-head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  .brand-mark {
    width: 26px;
    height: 26px;
    flex-shrink: 0;
    display: inline-flex;
  }
  .brand-mark svg { width: 100%; height: 100%; display: block; }
  .gate-title { font-size: 16.5px; font-weight: 600; letter-spacing: -0.015em; }
  .gate-sub { font-size: 13px; color: var(--body); margin-bottom: 18px; line-height: 1.55; }
  .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
  .field label { font-size: 12px; font-weight: 500; color: var(--body); }
  .input {
    width: 100%;
    height: 38px;
    padding: 0 12px;
    border-radius: var(--r-sm);
    border: 1px solid var(--hairline);
    background: var(--canvas-soft);
    color: var(--ink);
    font-size: 13.5px;
  }
  .input:focus {
    border-color: var(--primary);
    background: var(--surface-card);
    outline: none;
  }
  .alert-banner {
    padding: 9px 11px;
    border-radius: var(--r-sm);
    font-size: 12.5px;
    margin-bottom: 12px;
    border: 1px solid color-mix(in srgb, var(--danger) 35%, var(--hairline));
    background: var(--danger-bg);
    color: var(--danger);
  }
  .closed-box {
    padding: 14px;
    border-radius: var(--r-md);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    font-size: 13px;
    color: var(--body);
    line-height: 1.6;
  }

  .topbar {
    min-height: 56px;
    background: var(--canvas);
    border-bottom: 1px solid var(--hairline);
    padding: 8px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    position: sticky;
    top: 0;
    z-index: 20;
  }
  .brand-cluster { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .brand-title { font-size: 15.5px; font-weight: 600; letter-spacing: -0.015em; }
  .topbar-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }

  .main {
    max-width: 1080px;
    width: 100%;
    margin: 0 auto;
    padding: 22px 20px 48px;
  }

  .contact-banner {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 14px 18px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }
  .contact-note {
    font-size: 13px;
    color: var(--body);
    line-height: 1.55;
    flex: 1 1 280px;
  }
  .contact-qq-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .qq-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 11px;
    border-radius: var(--r-pill);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    font-size: 12.5px;
    color: var(--ink);
  }
  .qq-pill strong { font-weight: 600; }

  .meta-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 14px;
    font-size: 12px;
    color: var(--muted);
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }
  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .legend-dot-occ {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--seat-occupied);
    display: inline-block;
  }
  .legend-dot-empty {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 1.5px dashed var(--primary);
    background: var(--primary-soft);
    color: var(--primary);
    font-size: 9px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }

  .tiers-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }
  @media (max-width: 960px) {
    .tiers-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 640px) {
    .tiers-grid { grid-template-columns: 1fr; }
  }

  .tier-card {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    transition: border-color 0.16s ease, box-shadow 0.16s ease;
  }
  .tier-card:hover {
    border-color: var(--hairline-strong);
  }
  .tier-card.is-full {
    opacity: 0.88;
  }
  .tier-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .tier-title-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .tier-badges {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }
  .tier-badge {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 9px;
    border-radius: var(--r-sm);
    background: var(--ink);
    color: var(--canvas);
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  .tier-label {
    font-size: 14.5px;
    font-weight: 600;
    color: var(--ink);
    word-break: break-word;
  }
  .tier-price {
    font-size: 12.5px;
    color: var(--body);
  }
  .status-pill {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border-radius: var(--r-pill);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .status-pill.open {
    color: var(--good);
    background: var(--good-bg);
  }
  .status-pill.full {
    color: var(--muted);
    background: var(--surface-strong);
  }

  .seats-stage {
    padding: 16px 12px;
    border-radius: var(--r-md);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline-soft);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .seats-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .seat {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .seat-occupied {
    background: var(--seat-occupied);
    box-shadow: 0 0 0 3px var(--seat-occupied-ring);
    position: relative;
  }
  .seat-occupied::after {
    content: '';
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--primary);
    opacity: 0.88;
  }
  .seat-empty {
    background: var(--primary-soft);
    border: 2px dashed var(--primary);
    color: var(--primary);
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.15s ease, background-color 0.15s ease, border-style 0.15s ease, box-shadow 0.15s ease;
  }
  .seat-empty:hover {
    transform: translateY(-3px);
    background: color-mix(in srgb, var(--primary) 16%, var(--surface-card));
    border-style: solid;
    box-shadow: 0 4px 12px rgba(245, 78, 0, 0.22);
  }
  .seat-empty:active {
    transform: translateY(-1px);
  }
  .seats-caption {
    font-size: 12px;
    color: var(--muted);
    text-align: center;
  }
  .tier-cta {
    width: 100%;
    margin-top: auto;
  }

  .empty-state {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 48px 20px;
    text-align: center;
    color: var(--muted);
    font-size: 13.5px;
  }

  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(20, 20, 18, 0.56);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
    z-index: 60;
  }
  .modal {
    width: 100%;
    max-width: 480px;
    max-height: 90vh;
    overflow-y: auto;
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 22px 24px;
  }
  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }
  .modal-title { font-size: 16px; font-weight: 600; }
  .tier-summary-box {
    padding: 10px 12px;
    border-radius: var(--r-sm);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    font-size: 13px;
    font-weight: 500;
    color: var(--ink);
    margin-bottom: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .qq-big-box {
    padding: 14px;
    border-radius: var(--r-md);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .qq-big-val {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--ink);
  }
  .greeting-box {
    padding: 12px;
    border-radius: var(--r-md);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    font-size: 13px;
    color: var(--body);
    line-height: 1.55;
    margin-bottom: 10px;
    word-break: break-word;
  }
  .modal-actions-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 12px;
  }
  .modal-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
    padding-top: 12px;
    border-top: 1px solid var(--hairline-soft);
  }

  .toast {
    position: fixed;
    bottom: 20px;
    right: 20px;
    padding: 9px 14px;
    border-radius: var(--r-sm);
    background: var(--ink);
    color: var(--canvas);
    font-size: 12.5px;
    z-index: 90;
    max-width: 360px;
    word-break: break-word;
  }
  .toast.error { background: var(--danger); color: #fff; }
`;

function buildSeatsScript() {
  return `(function () {
  'use strict';

  const state = {
    theme: localStorage.getItem('agf_seats_theme') || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
    enabled: false,
    authenticated: false,
    overview: null,
    loading: false,
    toastTimer: null,
  };

  function escHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme === 'dark' ? 'dark' : 'light');
    localStorage.setItem('agf_seats_theme', state.theme);
    const label = state.theme === 'dark' ? '浅色' : '深色';
    const b1 = document.getElementById('gate-theme-btn');
    const b2 = document.getElementById('btn-seats-theme');
    if (b1) b1.textContent = label;
    if (b2) b2.textContent = label;
  }

  function showToast(msg, isError) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = String(msg || '');
    el.className = 'toast' + (isError ? ' error' : '');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.className = 'toast hidden';
    }, 2800);
  }

  async function copyText(text, successMsg) {
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg || '已复制');
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast(successMsg || '已复制');
        return true;
      } catch {
        showToast('复制失败，请手动复制', true);
        return false;
      } finally {
        ta.remove();
      }
    }
  }

  async function api(path, opts) {
    const options = opts || {};
    const headers = Object.assign(
      { 'X-Requested-With': 'agy-family' },
      options.body !== undefined ? { 'Content-Type': 'application/json' } : {},
      options.headers || {},
    );
    const res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      const err = new Error(data.error || ('请求失败 (' + res.status + ')'));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function formatTime(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      const pad = function (n) { return String(n).padStart(2, '0'); };
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    } catch {
      return '';
    }
  }

  function showGate(enabled) {
    state.enabled = Boolean(enabled);
    state.authenticated = false;
    state.overview = null;
    closeModal();
    document.getElementById('seats-app').classList.add('hidden');
    document.getElementById('seats-gate').classList.remove('hidden');
    document.title = state.enabled ? '空位查询' : '暂未开放';

    const titleEl = document.getElementById('gate-title');
    const subEl = document.getElementById('gate-sub');
    const formEl = document.getElementById('seats-login-form');
    const closedEl = document.getElementById('seats-closed-box');
    const errEl = document.getElementById('seats-login-err');
    errEl.classList.add('hidden');

    if (state.enabled) {
      titleEl.textContent = '输入访问口令';
      subEl.textContent = '请输入访问口令查看当前实时空位信息。';
      formEl.classList.remove('hidden');
      closedEl.classList.add('hidden');
    } else {
      titleEl.textContent = '暂未开放';
      subEl.textContent = '空位查询页当前未开放访问。';
      formEl.classList.add('hidden');
      closedEl.classList.remove('hidden');
    }
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  }

  function openContactModal(tierIdx) {
    const ov = state.overview;
    if (!ov || !Array.isArray(ov.tiers)) return;
    const tier = ov.tiers[tierIdx];
    if (!tier) return;

    const isOpen = tier.status === 'open';
    const statusText = isOpen ? ('剩 ' + tier.availableSeats + ' 位') : '暂满 · 可预约';
    const greeting = isOpen
      ? ('老板你好，我想上 ' + tier.tierName + '（' + tier.label + '），美区 Gmail 已准备好')
      : ('老板你好，我想预约 ' + tier.tierName + '（' + tier.label + '）的空位，美区 Gmail 已准备好');

    const qqHtml = ov.contactQq
      ? '<div class="field"><label>车主 QQ 联系方式</label>' +
          '<div class="qq-big-box">' +
            '<span class="qq-big-val mono">' + escHtml(ov.contactQq) + '</span>' +
            '<button type="button" class="btn btn-primary btn-sm" id="m-copy-qq">一键复制 QQ</button>' +
          '</div></div>'
      : '';

    const guideHtml = ov.hasGuidePdf
      ? '<a class="btn btn-sm" href="/api/seats/guide.pdf" target="_blank" rel="noopener">阅读《上车手册 PDF》</a>'
      : '';

    const root = document.getElementById('modal-root');
    root.innerHTML =
      '<div class="modal-backdrop" id="modal-backdrop">' +
        '<div class="modal" role="dialog" aria-modal="true">' +
          '<div class="modal-head">' +
            '<div class="modal-title">' + (isOpen ? '联系车主上车' : '联系车主预约空位') + '</div>' +
            '<button type="button" class="btn btn-xs" id="m-close">关闭</button>' +
          '</div>' +
          '<div class="tier-summary-box">' +
            '<span>' + escHtml(tier.tierName) + ' · ' + escHtml(tier.label) + (tier.price ? ' · ' + escHtml(tier.price) : '') + '</span>' +
            '<span class="status-pill ' + (isOpen ? 'open' : 'full') + '">' + escHtml(statusText) + '</span>' +
          '</div>' +
          qqHtml +
          '<div class="field"><label>快捷联系话术</label>' +
            '<div class="greeting-box">' + escHtml(greeting) + '</div>' +
            '<div class="modal-actions-row">' +
              '<button type="button" class="btn btn-sm" id="m-copy-greeting">一键复制话术</button>' +
              guideHtml +
            '</div>' +
          '</div>' +
          (ov.contactNote
            ? '<p style="font-size:12px;color:var(--muted);line-height:1.5;margin-top:6px">' + escHtml(ov.contactNote) + '</p>'
            : '') +
          '<div class="modal-foot">' +
            '<button type="button" class="btn btn-primary btn-sm" id="m-done">知道了</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('modal-backdrop').addEventListener('click', function (e) {
      if (e.target && e.target.id === 'modal-backdrop') closeModal();
    });
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-done').onclick = closeModal;
    const copyQqBtn = document.getElementById('m-copy-qq');
    if (copyQqBtn) {
      copyQqBtn.onclick = function () { copyText(ov.contactQq, '已复制 QQ 号'); };
    }
    document.getElementById('m-copy-greeting').onclick = function () {
      copyText(greeting, '已复制联系话术');
    };
  }

  function renderLobby() {
    const ov = state.overview;
    if (!ov) return;

    const title = ov.title || 'Antigravity 家庭组 · 空位查询';
    document.title = title;
    document.getElementById('seats-title').textContent = title;

    const guideBtn = document.getElementById('btn-seats-guide');
    if (ov.hasGuidePdf) {
      guideBtn.classList.remove('hidden');
    } else {
      guideBtn.classList.add('hidden');
    }

    const banner = document.getElementById('contact-banner');
    if (ov.contactNote || ov.contactQq) {
      banner.innerHTML =
        (ov.contactNote ? '<div class="contact-note">' + escHtml(ov.contactNote) + '</div>' : '<div class="contact-note"></div>') +
        (ov.contactQq
          ? '<div class="contact-qq-bar">' +
              '<span class="qq-pill">车主 QQ <strong class="mono">' + escHtml(ov.contactQq) + '</strong></span>' +
              '<button type="button" class="btn btn-primary btn-sm" id="btn-copy-qq">一键复制 QQ</button>' +
            '</div>'
          : '');
      banner.classList.remove('hidden');
      const copyBtn = document.getElementById('btn-copy-qq');
      if (copyBtn) {
        copyBtn.onclick = function () { copyText(ov.contactQq, '已复制 QQ 号'); };
      }
    } else {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    }

    const updatedEl = document.getElementById('seats-updated');
    updatedEl.textContent = ov.generatedAt ? ('实时同步 · 更新于 ' + formatTime(ov.generatedAt)) : '实时同步';

    const tiers = Array.isArray(ov.tiers) ? ov.tiers : [];
    const grid = document.getElementById('tiers-grid');
    const emptyEl = document.getElementById('tiers-empty');

    if (tiers.length === 0) {
      grid.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    grid.innerHTML = tiers.map(function (tier, idx) {
      const isOpen = tier.status === 'open';
      const total = Math.max(1, Number(tier.totalSeats) || 0);
      const occupied = Math.min(total, Math.max(0, Number(tier.occupiedSeats) || 0));
      const available = Math.max(0, total - occupied);

      const seatsHtml = [];
      for (let i = 0; i < occupied; i++) {
        seatsHtml.push('<span class="seat seat-occupied" role="img" aria-label="已占位" title="已占位"></span>');
      }
      for (let i = 0; i < available; i++) {
        seatsHtml.push(
          '<button type="button" class="seat seat-empty" data-open-tier="' + idx + '" aria-label="' +
            escHtml(tier.tierName) + '空位，点击联系上车" title="点击联系上车">空</button>'
        );
      }

      const statusBadge = isOpen
        ? '<span class="status-pill open">剩 ' + escHtml(available) + ' 位</span>'
        : '<span class="status-pill full">暂满 · 可预约</span>';

      const caption = isOpen
        ? ('已占 ' + occupied + ' / ' + total + ' 位 · 点击「空」联系上车')
        : (occupied + ' / ' + total + ' 位已满 · 可联系车主预约');

      return '<article class="tier-card' + (isOpen ? '' : ' is-full') + '">' +
        '<div class="tier-head">' +
          '<div class="tier-title-group">' +
            '<div class="tier-badges">' +
              '<span class="tier-badge">' + escHtml(tier.tierName) + '</span>' +
              '<span class="tier-label">' + escHtml(tier.label) + '</span>' +
            '</div>' +
            (tier.price ? '<div class="tier-price">' + escHtml(tier.price) + '</div>' : '') +
          '</div>' +
          statusBadge +
        '</div>' +
        '<div class="seats-stage">' +
          '<div class="seats-row">' + seatsHtml.join('') + '</div>' +
          '<div class="seats-caption">' + escHtml(caption) + '</div>' +
        '</div>' +
        '<button type="button" class="btn ' + (isOpen ? 'btn-primary ' : '') + 'tier-cta" data-open-tier="' + idx + '">' +
          (isOpen ? '联系上车' : '联系车主预约') +
        '</button>' +
      '</article>';
    }).join('');
  }

  async function refreshOverview() {
    if (state.loading) return;
    state.loading = true;
    try {
      state.overview = await api('/api/seats/overview');
      state.authenticated = true;
      document.getElementById('seats-gate').classList.add('hidden');
      document.getElementById('seats-app').classList.remove('hidden');
      renderLobby();
    } catch (err) {
      if (err.status === 401) {
        try {
          const me = await api('/api/seats/auth/me');
          showGate(Boolean(me && me.enabled));
        } catch {
          showGate(false);
        }
      } else {
        showToast(err.message || '加载失败', true);
      }
    } finally {
      state.loading = false;
    }
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
  }

  function bindEvents() {
    document.getElementById('gate-theme-btn').onclick = toggleTheme;
    document.getElementById('btn-seats-theme').onclick = toggleTheme;
    document.getElementById('btn-seats-refresh').onclick = refreshOverview;
    document.getElementById('btn-seats-logout').onclick = async function () {
      try { await api('/api/seats/auth/logout', { method: 'POST', body: {} }); } catch {}
      try {
        const me = await api('/api/seats/auth/me');
        showGate(Boolean(me && me.enabled));
      } catch {
        showGate(true);
      }
    };

    document.getElementById('seats-login-form').onsubmit = async function (e) {
      e.preventDefault();
      const errEl = document.getElementById('seats-login-err');
      const btn = document.getElementById('seats-login-submit');
      const input = document.getElementById('seats-passcode');
      errEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = '验证中...';
      try {
        await api('/api/seats/auth/login', { method: 'POST', body: { passcode: input.value.trim() } });
        input.value = '';
        await refreshOverview();
      } catch (err) {
        errEl.textContent = err.message || '验证失败';
        errEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '进入查看';
      }
    };

    document.getElementById('tiers-grid').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-open-tier]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-open-tier'));
      if (Number.isInteger(idx) && idx >= 0) {
        openContactModal(idx);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
  }

  async function boot() {
    applyTheme();
    bindEvents();
    try {
      const me = await api('/api/seats/auth/me');
      if (me && me.enabled && me.authenticated) {
        await refreshOverview();
        return;
      }
      showGate(Boolean(me && me.enabled));
    } catch {
      showGate(false);
    }
  }

  boot();
})();`;
}

export function renderSeatsHtml({ serverVersion = SERVER_VERSION } = {}) {
  void serverVersion;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>空位查询</title>
<link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}" />
<link rel="shortcut icon" type="image/svg+xml" href="/favicon.svg" />
<meta name="theme-color" content="#f7f7f4" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#171612" media="(prefers-color-scheme: dark)" />
<style>
${SEATS_STYLES}
</style>
</head>
<body>
<div id="seats-gate" class="gate-wrap">
  <div class="gate-utils">
    <button type="button" class="btn btn-sm" id="gate-theme-btn">深色</button>
  </div>
  <div class="gate-card">
    <div class="gate-head">
      <span class="brand-mark" aria-hidden="true">${FAVICON_SVG}</span>
      <h1 class="gate-title" id="gate-title">输入访问口令</h1>
    </div>
    <p class="gate-sub" id="gate-sub">正在检查页面状态...</p>
    <div id="seats-login-err" class="alert-banner hidden"></div>
    <form id="seats-login-form" class="hidden">
      <div class="field">
        <label for="seats-passcode">访问口令</label>
        <input type="password" class="input mono" id="seats-passcode" autocomplete="current-password" placeholder="请输入访问口令" required />
      </div>
      <button type="submit" class="btn btn-primary" id="seats-login-submit" style="width:100%">进入查看</button>
    </form>
    <div id="seats-closed-box" class="closed-box hidden">当前空位查询页暂未开放，请联系车主获取最新空位信息。</div>
  </div>
</div>

<div id="seats-app" class="hidden">
  <header class="topbar">
    <div class="brand-cluster">
      <span class="brand-mark" aria-hidden="true">${FAVICON_SVG}</span>
      <span class="brand-title" id="seats-title">空位查询</span>
    </div>
    <div class="topbar-actions">
      <button type="button" class="btn btn-sm" id="btn-seats-refresh">刷新</button>
      <a class="btn btn-sm hidden" id="btn-seats-guide" href="/api/seats/guide.pdf" target="_blank" rel="noopener">《上车手册 PDF》</a>
      <button type="button" class="btn btn-sm" id="btn-seats-theme">深色</button>
      <button type="button" class="btn btn-sm btn-ghost" id="btn-seats-logout">退出</button>
    </div>
  </header>

  <main class="main">
    <section id="contact-banner" class="contact-banner hidden"></section>
    <div class="meta-bar">
      <div class="legend">
        <span class="legend-item"><span class="legend-dot-occ" aria-hidden="true"></span><span>已占位</span></span>
        <span class="legend-item"><span class="legend-dot-empty" aria-hidden="true">空</span><span>可选空位</span></span>
      </div>
      <span id="seats-updated" class="mono"></span>
    </div>
    <section class="tiers-grid" id="tiers-grid"></section>
    <section class="empty-state hidden" id="tiers-empty">当前暂无上架空位，请联系车主咨询排期。</section>
  </main>
</div>

<div id="modal-root"></div>
<div id="toast" class="toast hidden"></div>

<script>
${buildSeatsScript()}
</script>
</body>
</html>`;
}
