import { SERVER_VERSION } from '../../../server-core/src/http-utils.mjs';
import { FAVICON_SVG } from '../../../server-core/src/ui.mjs';

const FAVICON_DATA_URI = 'data:image/svg+xml,' + encodeURIComponent(FAVICON_SVG);

const FLEET_STYLES = `  :root {
    --primary: #f54e00;
    --primary-active: #d04200;
    --primary-soft: rgba(245, 78, 0, 0.11);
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
    --warn: #b7791f;
    --warn-bg: rgba(192, 133, 50, 0.14);
    --danger: #cf2d56;
    --danger-bg: rgba(207, 45, 86, 0.11);
    --r-xs: 4px;
    --r-sm: 6px;
    --r-md: 8px;
    --r-lg: 12px;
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
    --hover: rgba(255, 255, 255, 0.05);
    --good: #34b385;
    --good-bg: rgba(52, 179, 133, 0.16);
    --warn: #e09f3e;
    --warn-bg: rgba(224, 159, 62, 0.18);
    --danger: #f05277;
    --danger-bg: rgba(240, 82, 119, 0.16);
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { min-height: 100%; }
  html { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  body {
    background: var(--canvas);
    color: var(--ink);
    font-family: var(--font-sans);
    font-size: 13.5px;
    line-height: 1.45;
  }
  button, input, select, textarea { font: inherit; color: inherit; }
  button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
    outline: 1.5px solid var(--primary);
    outline-offset: 1px;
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
    height: 32px;
    padding: 0 12px;
    border-radius: var(--r-sm);
    border: 1px solid var(--hairline);
    background: var(--surface-card);
    color: var(--ink);
    font-size: 12.5px;
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
  }
  .btn:hover:not(:disabled) {
    background: var(--hover);
    border-color: var(--hairline-strong);
  }
  .btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .btn-sm { height: 27px; padding: 0 9px; font-size: 12px; }
  .btn-xs { height: 24px; padding: 0 7px; font-size: 11.5px; }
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
  .btn-danger {
    color: var(--danger);
    border-color: color-mix(in srgb, var(--danger) 35%, var(--hairline));
    background: var(--danger-bg);
  }
  .btn-danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--danger) 20%, var(--surface-card));
    border-color: var(--danger);
  }
  .btn-ghost {
    background: transparent;
    border-color: transparent;
  }
  .btn-ghost:hover:not(:disabled) {
    background: var(--hover);
    border-color: var(--hairline);
  }

  .login-wrap {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px;
    position: relative;
  }
  .login-utils {
    position: absolute;
    top: 16px;
    right: 18px;
    display: flex;
    gap: 6px;
  }
  .login-card {
    width: 100%;
    max-width: 400px;
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 28px 26px;
  }
  .login-head {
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
  .login-title { font-size: 16px; font-weight: 600; letter-spacing: -0.015em; }
  .login-sub { font-size: 12.5px; color: var(--body); margin-bottom: 18px; line-height: 1.55; }
  .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
  .field label { font-size: 12px; font-weight: 500; color: var(--body); }
  .input, .select {
    width: 100%;
    height: 36px;
    padding: 0 11px;
    border-radius: var(--r-sm);
    border: 1px solid var(--hairline);
    background: var(--canvas-soft);
    color: var(--ink);
    font-size: 13px;
  }
  .input:focus, .select:focus {
    border-color: var(--primary);
    background: var(--surface-card);
    outline: none;
  }
  .field-hint { font-size: 11.5px; color: var(--muted); line-height: 1.45; }
  .alert-banner {
    padding: 9px 11px;
    border-radius: var(--r-sm);
    font-size: 12.5px;
    margin-bottom: 12px;
    border: 1px solid color-mix(in srgb, var(--danger) 35%, var(--hairline));
    background: var(--danger-bg);
    color: var(--danger);
  }
  .alert-banner.ok {
    border-color: color-mix(in srgb, var(--good) 35%, var(--hairline));
    background: var(--good-bg);
    color: var(--good);
  }

  .topbar {
    min-height: 54px;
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
  .brand-title { font-size: 15px; font-weight: 600; letter-spacing: -0.015em; }
  .ver-badge {
    display: inline-flex;
    align-items: center;
    height: 21px;
    padding: 0 8px;
    border-radius: var(--r-pill);
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--muted);
  }
  .topbar-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }

  .main {
    max-width: 1380px;
    width: 100%;
    margin: 0 auto;
    padding: 18px 20px 42px;
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }
  @media (max-width: 900px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 520px) { .kpi-grid { grid-template-columns: 1fr; } }
  .kpi-card {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-md);
    padding: 14px 16px;
  }
  .kpi-label { font-size: 12px; color: var(--muted); margin-bottom: 6px; }
  .kpi-val { font-size: 24px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.15; }
  .kpi-sub { font-size: 11.5px; color: var(--muted); margin-top: 4px; }
  .kpi-val.warn { color: var(--warn); }
  .kpi-val.danger { color: var(--danger); }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .search-input {
    width: 280px;
    max-width: 100%;
    height: 33px;
    padding: 0 11px;
    border-radius: var(--r-sm);
    border: 1px solid var(--hairline);
    background: var(--surface-card);
    font-size: 12.5px;
  }
  .pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pill {
    height: 29px;
    padding: 0 10px;
    border-radius: var(--r-pill);
    border: 1px solid var(--hairline);
    background: var(--surface-card);
    color: var(--body);
    font-size: 12px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .pill:hover { border-color: var(--hairline-strong); color: var(--ink); }
  .pill.active {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--canvas);
  }
  .pill-cnt { font-family: var(--font-mono); font-size: 11px; opacity: 0.78; }

  .table-card {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-md);
    overflow: hidden;
  }
  .table-scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; min-width: 960px; }
  th {
    text-align: left;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--muted);
    background: var(--canvas-soft);
    border-bottom: 1px solid var(--hairline);
    padding: 9px 12px;
    white-space: nowrap;
  }
  td {
    padding: 11px 12px;
    border-bottom: 1px solid var(--hairline-soft);
    vertical-align: middle;
  }
  tbody tr:last-child td { border-bottom: none; }
  tbody tr:hover { background: var(--hover); }
  tbody tr.is-disabled { opacity: 0.65; }

  .car-cell { display: flex; flex-direction: column; gap: 3px; min-width: 180px; }
  .car-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--good);
  }
  .status-dot.disabled { background: var(--muted); }
  .car-name { font-weight: 500; color: var(--ink); }
  .car-note { font-size: 11.5px; color: var(--muted); }
  .tag {
    display: inline-flex;
    align-items: center;
    height: 19px;
    padding: 0 6px;
    border-radius: var(--r-xs);
    font-size: 10.5px;
    font-weight: 500;
    border: 1px solid var(--hairline);
    background: var(--canvas-soft);
    color: var(--body);
  }
  .tag.public { color: var(--good); background: var(--good-bg); border-color: transparent; }
  .tag.lobby { color: var(--primary); background: var(--primary-soft); border-color: transparent; }
  .tag.muted { color: var(--muted); background: var(--canvas-soft); border-color: var(--hairline-soft); }
  .tag.warn { color: var(--warn); background: var(--warn-bg); border-color: transparent; }
  .tag.danger { color: var(--danger); background: var(--danger-bg); border-color: transparent; }
  .section-heading {
    font-size: 13px;
    font-weight: 600;
    color: var(--ink);
    margin-bottom: 10px;
  }
  .textarea {
    width: 100%;
    min-height: 68px;
    padding: 8px 11px;
    border-radius: var(--r-sm);
    border: 1px solid var(--hairline);
    background: var(--canvas-soft);
    color: var(--ink);
    font-size: 13px;
    resize: vertical;
  }
  .textarea:focus {
    border-color: var(--primary);
    background: var(--surface-card);
    outline: none;
  }

  .url-cell { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .slug-code {
    font-family: var(--font-mono);
    font-size: 12px;
    padding: 2px 6px;
    border-radius: var(--r-xs);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline-soft);
    color: var(--body);
  }

  .quota-cell { min-width: 108px; }
  .quota-top { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; }
  .bar-track {
    height: 6px;
    border-radius: 99px;
    background: var(--surface-strong);
    overflow: hidden;
  }
  .bar-fill { height: 100%; border-radius: 99px; background: var(--good); }
  .bar-fill.warn { background: var(--warn); }
  .bar-fill.danger { background: var(--danger); }

  .actions-cell { display: flex; align-items: center; gap: 5px; white-space: nowrap; }
  .empty-state {
    padding: 44px 20px;
    text-align: center;
    color: var(--muted);
    font-size: 13px;
  }

  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(20, 20, 18, 0.52);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
    z-index: 60;
  }
  .modal {
    width: 100%;
    max-width: 540px;
    max-height: 90vh;
    overflow-y: auto;
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--r-lg);
    padding: 20px 22px;
  }
  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
    gap: 10px;
  }
  .modal-title { font-size: 15.5px; font-weight: 600; }
  .modal-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
    padding-top: 12px;
    border-top: 1px solid var(--hairline-soft);
  }
  .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (max-width: 520px) { .row-2 { grid-template-columns: 1fr; } }
  .tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 14px;
    padding: 3px;
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    border-radius: var(--r-sm);
  }
  .tab-btn {
    flex: 1;
    height: 30px;
    border: none;
    border-radius: var(--r-xs);
    background: transparent;
    color: var(--body);
    font-size: 12.5px;
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
  }
  .tab-btn.active {
    background: var(--surface-card);
    color: var(--ink);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  }
  .code-box {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--r-sm);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    font-family: var(--font-mono);
    font-size: 12px;
    word-break: break-all;
  }
  .batch-result-pre {
    max-height: 220px;
    overflow: auto;
    padding: 10px;
    border-radius: var(--r-sm);
    background: var(--canvas-soft);
    border: 1px solid var(--hairline);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
    white-space: pre;
  }
  .check-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    color: var(--body);
    margin: 10px 0;
    cursor: pointer;
  }
  .divider {
    height: 1px;
    background: var(--hairline-soft);
    margin: 14px 0;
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
    max-width: 380px;
    word-break: break-word;
  }
  .toast.error { background: var(--danger); color: #fff; }
`;

function buildFleetScript(cleanVer) {
  return `(function () {
  'use strict';

  const I18N = {
    zh: {
      consoleTitle: 'Antigravity 车队中控台',
      loginSub: '请输入 Fleet 管理员密钥以管理多车队家庭组看板。',
      fleetKeyLabel: 'Fleet 管理员密钥 (AGY_FLEET_ADMIN_KEY)',
      fleetKeyPlaceholder: '输入管理员密钥',
      unlock: '解锁进入',
      unlocking: '验证中...',
      refresh: '刷新',
      seatsPreview: '看位页 /seats',
      settings: '全局设置',
      newCar: '新建车队',
      logout: '退出',
      themeLight: '浅色',
      themeDark: '深色',
      kpiCars: '车队总数',
      kpiCarsSub: '运行中 / 总计',
      kpiSeats: '总席位占用',
      kpiSeatsSub: '活跃成员 / 车队总容量',
      kpiLowQuota: '低额度车队',
      kpiLowQuotaSub: 'Gemini 或 Claude 周额 <= 20%',
      kpiAlerts: '有告警车队',
      kpiAlertsSub: '存在风控异常或锁定成员',
      searchPlaceholder: '搜索车队名称、路径标识或备注...',
      filterAll: '全部',
      filterActive: '运行中',
      filterLow: '低额度',
      filterAlert: '有告警',
      filterDisabled: '已停用',
      colCar: '车队',
      colUrl: '独立地址',
      colSeats: '席位',
      colGemini: 'Gemini 周额',
      colClaude: 'Claude 周额',
      colAlerts: '告警',
      colLastSync: '最近同步',
      colActions: '操作',
      copy: '复制',
      copied: '已复制',
      openAdmin: '进入管理',
      credsCli: '凭据/CLI',
      edit: '编辑',
      del: '删除',
      noCars: '暂无匹配的车队。点击右上角「新建车队」开始发车。',
      modeCli: 'CLI 登录',
      modePublic: '公开',
      statusActive: '运行中',
      statusDisabled: '已停用',
      lockedTag: '锁定',
      neverSynced: '—',
      justNow: '刚刚',
      minsAgo: ' 分钟前',
      hoursAgo: ' 小时前',
      daysAgo: ' 天前',
      createTitle: '新建车队',
      tabSingle: '单个创建',
      tabBatch: '批量创建 (1-50)',
      carTitleLabel: '车队名称',
      carTitlePlaceholder: '例如：美区 Ultra 车队 #1',
      customSlugLabel: '自定义路径标识（可选）',
      customSlugPlaceholder: '留空自动生成 14 位高熵随机路径',
      customSlugHint: '仅支持 4-49 位小写字母、数字和连字符，推荐使用随机高熵路径防止枚举。',
      prefixLabel: '车队名称前缀',
      prefixPlaceholder: '例如：Ultra 车队 #',
      startIndexLabel: '起始编号',
      countLabel: '创建数量 (1-50)',
      accessModeLabel: '默认访问模式',
      accessCliOpt: '仅限 CLI 免密登录 (cli-only，推荐)',
      accessPublicOpt: '公开看板 (public)',
      viewKeyLabel: '查看密码 (可选，仅公开模式生效)',
      noteLabel: '备注 (可选)',
      webhookInheritHint: '新车队将自动继承全局默认 Webhook 地址。',
      cancel: '取消',
      createBtn: '立即创建',
      creating: '创建中...',
      createdOk: '车队已创建',
      batchCreatedOk: '批量创建完成',
      copyAllBatch: '复制全部凭据',
      close: '关闭',
      credsTitle: '车队凭据与 CLI 接入',
      fullUrlLabel: '独立看板 URL',
      adminKeyLabel: '车队独立 Admin Key',
      cliCmdLabel: '车主 CLI 绑定命令（官方 agy-family）',
      editTitle: '编辑车队',
      statusLabel: '状态',
      save: '保存更改',
      saving: '保存中...',
      rotateKeyTitle: '轮换独立 Admin Key',
      rotateKeyHint: '轮换后旧 Admin Key 和该车队现有管理员会话将立即失效。',
      rotateKeyBtn: '轮换 Admin Key',
      rotateConfirmBtn: '再次点击确认轮换',
      rotatedOk: 'Admin Key 已轮换，请立即复制新密钥。',
      deleteTitle: '删除车队',
      deleteWarn: '此操作将从 Fleet 中永久移除该车队。请输入精确路径标识以确认：',
      confirmSlugLabel: '确认路径标识',
      purgeDataLabel: '同时删除该车队的 SQLite 数据库文件（含 WAL）',
      deleteBtn: '确认删除',
      deleting: '删除中...',
      settingsTitle: 'Fleet 全局设置',
      fleetTitleLabel: '控制台标题',
      defaultWebhookLabel: '默认告警 Webhook URL (飞书 / 钉钉 / Telegram / Discord)',
      defaultWebhookHint: '仅支持 https:// 地址，自动拦截内网与元数据地址。',
      defaultModeLabel: '新建车队默认访问模式',
      applyAllWebhookLabel: '保存时同步更新所有运行中车队的 Webhook 地址',
      lobbySectionTitle: '前台看位页（/seats）设置',
      lobbyEnabledCarLabel: '在前台 /seats 展示该车队空位',
      lobbyTierLabel: '车型规格（不含车头）',
      lobbyLabelField: '前台标签（如 美区 Ultra）',
      lobbyLabelPlaceholder: '例如：美区 Ultra',
      lobbyPriceField: '价格 / 备注（可选）',
      lobbyPricePlaceholder: '例如：¥88/月',
      lobbyBadgePrefix: '前台: ',
      lobbyUnlisted: '未上架',
      seatsEnabledLabel: '启用 /seats 看位页',
      seatsPasscodeLabel: '看位页访问口令',
      seatsPasscodePlaceholder: '留空则前台关闭，设置后访客需输入口令',
      seatsPasscodeHint: '留空则前台关闭，修改后旧访客需重输口令。',
      seatsTitleLabel: '看位页标题',
      seatsContactQqLabel: '车主 QQ 联系方式',
      seatsContactQqPlaceholder: '例如：123456789',
      seatsContactNoteLabel: '上车联系提示',
      seatsRulesHint: '前台 /seats 仅统计非主号成员（role != manager），每个规格（2/3/4/5人车）始终只展示 1 台快满的空位车，满员自动顺延下一台。',
      savedOk: '设置已保存',
      openBlocked: '浏览器拦截了新标签页，已复制一次性管理链接。',
      reqFailed: '请求失败',
      slugMismatch: '输入的路径标识不匹配',
    },
    en: {
      consoleTitle: 'Antigravity Fleet Console',
      loginSub: 'Enter the Fleet Admin Key to manage isolated family group boards.',
      fleetKeyLabel: 'Fleet Admin Key (AGY_FLEET_ADMIN_KEY)',
      fleetKeyPlaceholder: 'Enter fleet admin key',
      unlock: 'Unlock',
      unlocking: 'Verifying...',
      refresh: 'Refresh',
      seatsPreview: 'Seats /seats',
      settings: 'Global Settings',
      newCar: 'New Car',
      logout: 'Logout',
      themeLight: 'Light',
      themeDark: 'Dark',
      kpiCars: 'Total Cars',
      kpiCarsSub: 'Active / Total',
      kpiSeats: 'Total Seats',
      kpiSeatsSub: 'Active Members / Capacity',
      kpiLowQuota: 'Low Quota Cars',
      kpiLowQuotaSub: 'Gemini or Claude weekly <= 20%',
      kpiAlerts: 'Alert Cars',
      kpiAlertsSub: 'Integrity events or locked seats',
      searchPlaceholder: 'Search by title, slug, or note...',
      filterAll: 'All',
      filterActive: 'Active',
      filterLow: 'Low Quota',
      filterAlert: 'Alerts',
      filterDisabled: 'Disabled',
      colCar: 'Car',
      colUrl: 'Isolated URL',
      colSeats: 'Seats',
      colGemini: 'Gemini Wk',
      colClaude: 'Claude Wk',
      colAlerts: 'Alerts',
      colLastSync: 'Last Sync',
      colActions: 'Actions',
      copy: 'Copy',
      copied: 'Copied',
      openAdmin: 'Open Admin',
      credsCli: 'Creds/CLI',
      edit: 'Edit',
      del: 'Delete',
      noCars: 'No matching cars yet. Click "New Car" to provision one.',
      modeCli: 'CLI-Only',
      modePublic: 'Public',
      statusActive: 'Active',
      statusDisabled: 'Disabled',
      lockedTag: 'Locked',
      neverSynced: '—',
      justNow: 'just now',
      minsAgo: 'm ago',
      hoursAgo: 'h ago',
      daysAgo: 'd ago',
      createTitle: 'New Car',
      tabSingle: 'Single Car',
      tabBatch: 'Batch Create (1-50)',
      carTitleLabel: 'Car Title',
      carTitlePlaceholder: 'e.g. Ultra Car #1',
      customSlugLabel: 'Custom Slug (optional)',
      customSlugPlaceholder: 'Leave blank for 14-char high-entropy slug',
      customSlugHint: '4-49 lowercase letters, digits, and hyphens. Random opaque slugs are recommended.',
      prefixLabel: 'Title Prefix',
      prefixPlaceholder: 'e.g. Ultra Car #',
      startIndexLabel: 'Start Index',
      countLabel: 'Count (1-50)',
      accessModeLabel: 'Access Mode',
      accessCliOpt: 'CLI-Only Auth (recommended)',
      accessPublicOpt: 'Public Board',
      viewKeyLabel: 'View Key (optional, public mode only)',
      noteLabel: 'Note (optional)',
      webhookInheritHint: 'New cars automatically inherit the Fleet default Webhook URL.',
      cancel: 'Cancel',
      createBtn: 'Create',
      creating: 'Creating...',
      createdOk: 'Car created',
      batchCreatedOk: 'Batch creation complete',
      copyAllBatch: 'Copy All Credentials',
      close: 'Close',
      credsTitle: 'Car Credentials & CLI Link',
      fullUrlLabel: 'Isolated Board URL',
      adminKeyLabel: 'Independent Car Admin Key',
      cliCmdLabel: 'Host CLI Link Command (official agy-family)',
      editTitle: 'Edit Car',
      statusLabel: 'Status',
      save: 'Save Changes',
      saving: 'Saving...',
      rotateKeyTitle: 'Rotate Independent Admin Key',
      rotateKeyHint: 'Immediately invalidates the previous Admin Key and active admin sessions for this car.',
      rotateKeyBtn: 'Rotate Admin Key',
      rotateConfirmBtn: 'Click again to confirm',
      rotatedOk: 'Admin Key rotated. Copy the new key now.',
      deleteTitle: 'Delete Car',
      deleteWarn: 'This permanently removes the car from the Fleet. Type the exact slug to confirm:',
      confirmSlugLabel: 'Confirm Slug',
      purgeDataLabel: 'Also delete this car SQLite database files (.db / -wal / -shm)',
      deleteBtn: 'Confirm Delete',
      deleting: 'Deleting...',
      settingsTitle: 'Global Fleet Settings',
      fleetTitleLabel: 'Console Title',
      defaultWebhookLabel: 'Default Webhook URL (Feishu / DingTalk / Telegram / Discord)',
      defaultWebhookHint: 'HTTPS only; private/local/metadata addresses are rejected.',
      defaultModeLabel: 'Default Access Mode for New Cars',
      applyAllWebhookLabel: 'Also apply default Webhook URL to all active cars',
      lobbySectionTitle: 'Public Seats Lobby (/seats)',
      lobbyEnabledCarLabel: 'List this car on /seats rider lobby',
      lobbyTierLabel: 'Seat Tier (excluding manager)',
      lobbyLabelField: 'Lobby Label (e.g. US Ultra)',
      lobbyLabelPlaceholder: 'e.g. 美区 Ultra',
      lobbyPriceField: 'Price / Note (optional)',
      lobbyPricePlaceholder: 'e.g. ¥88/mo',
      lobbyBadgePrefix: 'Lobby: ',
      lobbyUnlisted: 'Unlisted',
      seatsEnabledLabel: 'Enable /seats rider lobby',
      seatsPasscodeLabel: 'Seats Passcode',
      seatsPasscodePlaceholder: 'Leave blank to keep /seats closed',
      seatsPasscodeHint: 'Blank keeps /seats closed; changing invalidates existing /seats sessions.',
      seatsTitleLabel: 'Seats Page Title',
      seatsContactQqLabel: 'Host QQ Contact',
      seatsContactQqPlaceholder: 'e.g. 123456789',
      seatsContactNoteLabel: 'Contact Note',
      seatsRulesHint: '/seats counts only non-manager riders (role != manager) and displays at most 1 nearly-full car per tier (2/3/4/5), rolling over automatically when full.',
      savedOk: 'Settings saved',
      openBlocked: 'Popup blocked. One-time admin enter URL copied to clipboard.',
      reqFailed: 'Request failed',
      slugMismatch: 'Confirmation slug does not match',
    },
  };

  const state = {
    lang: localStorage.getItem('agf_lang') === 'en' ? 'en' : 'zh',
    theme: localStorage.getItem('agf_theme') || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
    authenticated: false,
    overview: null,
    filter: 'all',
    search: '',
    loading: false,
    toastTimer: null,
  };

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
  }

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
    localStorage.setItem('agf_theme', state.theme);
  }

  function showToast(msg, isError) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = String(msg || '');
    el.className = 'toast' + (isError ? ' error' : '');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.className = 'toast hidden';
    }, 3200);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t('copied'));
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
        showToast(t('copied'));
        return true;
      } catch {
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
      const err = new Error(data.error || (t('reqFailed') + ' (' + res.status + ')'));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function formatRelTime(ts) {
    if (!ts) return t('neverSynced');
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return t('justNow');
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return mins + t('minsAgo');
    const hrs = Math.floor(mins / 60);
    if (hrs < 48) return hrs + t('hoursAgo');
    return Math.floor(hrs / 24) + t('daysAgo');
  }

  function isCarLowQuota(car) {
    const s = car.summary || {};
    return car.status === 'active' && (
      (s.geminiWeeklyPct !== null && s.geminiWeeklyPct !== undefined && s.geminiWeeklyPct <= 20) ||
      (s.thirdPartyWeeklyPct !== null && s.thirdPartyWeeklyPct !== undefined && s.thirdPartyWeeklyPct <= 20)
    );
  }

  function isCarAlert(car) {
    const s = car.summary || {};
    return car.status === 'active' && ((s.recentIntegrityCount || 0) > 0 || (s.lockedMemberCount || 0) > 0);
  }

  function renderQuotaBar(pct) {
    if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
      return '<div class="quota-cell"><span class="mono" style="color:var(--muted)">—</span></div>';
    }
    const v = Math.max(0, Math.min(100, Number(pct)));
    const cls = v <= 20 ? 'danger' : v <= 50 ? 'warn' : '';
    return '<div class="quota-cell">' +
      '<div class="quota-top"><span class="num">' + escHtml(v.toFixed(v % 1 === 0 ? 0 : 1)) + '%</span></div>' +
      '<div class="bar-track"><div class="bar-fill ' + cls + '" style="width:' + v + '%"></div></div>' +
      '</div>';
  }

  function renderLoginText() {
    document.getElementById('login-title').textContent = t('consoleTitle');
    document.getElementById('login-sub').textContent = t('loginSub');
    document.getElementById('login-key-label').textContent = t('fleetKeyLabel');
    document.getElementById('login-key-input').placeholder = t('fleetKeyPlaceholder');
    document.getElementById('login-submit').textContent = t('unlock');
    const themeLabel = state.theme === 'dark' ? t('themeLight') : t('themeDark');
    const langLabel = state.lang === 'zh' ? 'EN' : '中文';
    document.getElementById('login-theme-btn').textContent = themeLabel;
    document.getElementById('login-lang-btn').textContent = langLabel;
  }

  function renderDashboard() {
    const ov = state.overview;
    if (!ov) return;
    const settings = ov.settings || {};
    const kpis = ov.kpis || {};
    const cars = Array.isArray(ov.cars) ? ov.cars : [];

    document.title = settings.fleetTitle || t('consoleTitle');
    document.getElementById('fleet-title').textContent = settings.fleetTitle || t('consoleTitle');
    document.getElementById('btn-seats-preview').textContent = t('seatsPreview');
    document.getElementById('btn-refresh').textContent = t('refresh');
    document.getElementById('btn-theme').textContent = state.theme === 'dark' ? t('themeLight') : t('themeDark');
    document.getElementById('btn-lang').textContent = state.lang === 'zh' ? 'EN' : '中文';
    document.getElementById('btn-settings').textContent = t('settings');
    document.getElementById('btn-new-car').textContent = '+ ' + t('newCar');
    document.getElementById('btn-logout').textContent = t('logout');

    document.getElementById('kpi-grid').innerHTML =
      '<div class="kpi-card">' +
        '<div class="kpi-label">' + escHtml(t('kpiCars')) + '</div>' +
        '<div class="kpi-val num">' + escHtml(kpis.activeCars ?? 0) + ' <span style="font-size:15px;color:var(--muted)">/ ' + escHtml(kpis.totalCars ?? 0) + '</span></div>' +
        '<div class="kpi-sub">' + escHtml(t('kpiCarsSub')) + '</div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-label">' + escHtml(t('kpiSeats')) + '</div>' +
        '<div class="kpi-val num">' + escHtml(kpis.totalSeatsUsed ?? 0) + ' <span style="font-size:15px;color:var(--muted)">/ ' + escHtml(kpis.totalSeatsCapacity ?? 0) + '</span></div>' +
        '<div class="kpi-sub">' + escHtml(t('kpiSeatsSub')) + '</div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-label">' + escHtml(t('kpiLowQuota')) + '</div>' +
        '<div class="kpi-val num ' + ((kpis.lowQuotaCars || 0) > 0 ? 'warn' : '') + '">' + escHtml(kpis.lowQuotaCars ?? 0) + '</div>' +
        '<div class="kpi-sub">' + escHtml(t('kpiLowQuotaSub')) + '</div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-label">' + escHtml(t('kpiAlerts')) + '</div>' +
        '<div class="kpi-val num ' + ((kpis.alertCars || 0) > 0 ? 'danger' : '') + '">' + escHtml(kpis.alertCars ?? 0) + '</div>' +
        '<div class="kpi-sub">' + escHtml(t('kpiAlertsSub')) + '</div>' +
      '</div>';

    const searchInput = document.getElementById('search-input');
    searchInput.placeholder = t('searchPlaceholder');
    if (searchInput.value !== state.search) searchInput.value = state.search;

    const counts = {
      all: cars.length,
      active: cars.filter(function (c) { return c.status === 'active'; }).length,
      low: cars.filter(isCarLowQuota).length,
      alert: cars.filter(isCarAlert).length,
      disabled: cars.filter(function (c) { return c.status !== 'active'; }).length,
    };
    const filterDefs = [
      ['all', t('filterAll')],
      ['active', t('filterActive')],
      ['low', t('filterLow')],
      ['alert', t('filterAlert')],
      ['disabled', t('filterDisabled')],
    ];
    document.getElementById('filter-pills').innerHTML = filterDefs.map(function (item) {
      const key = item[0];
      const label = item[1];
      return '<button type="button" class="pill' + (state.filter === key ? ' active' : '') + '" data-filter="' + key + '">' +
        escHtml(label) + '<span class="pill-cnt">' + counts[key] + '</span></button>';
    }).join('');

    const q = state.search.trim().toLowerCase();
    const filtered = cars.filter(function (car) {
      if (state.filter === 'active' && car.status !== 'active') return false;
      if (state.filter === 'low' && !isCarLowQuota(car)) return false;
      if (state.filter === 'alert' && !isCarAlert(car)) return false;
      if (state.filter === 'disabled' && car.status === 'active') return false;
      if (q) {
        const hay = ((car.title || '') + ' ' + (car.slug || '') + ' ' + (car.note || '') + ' ' + (car.lobbyLabel || '') + ' ' + (car.lobbyTier ? car.lobbyTier + '人车' : '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const headHtml =
      '<tr>' +
        '<th>' + escHtml(t('colCar')) + '</th>' +
        '<th>' + escHtml(t('colUrl')) + '</th>' +
        '<th>' + escHtml(t('colSeats')) + '</th>' +
        '<th>' + escHtml(t('colGemini')) + '</th>' +
        '<th>' + escHtml(t('colClaude')) + '</th>' +
        '<th>' + escHtml(t('colAlerts')) + '</th>' +
        '<th>' + escHtml(t('colLastSync')) + '</th>' +
        '<th>' + escHtml(t('colActions')) + '</th>' +
      '</tr>';
    document.getElementById('cars-thead').innerHTML = headHtml;

    const tbody = document.getElementById('cars-tbody');
    const emptyEl = document.getElementById('cars-empty');
    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyEl.textContent = t('noCars');
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    tbody.innerHTML = filtered.map(function (car) {
      const s = car.summary || {};
      const active = car.status === 'active';
      const alertTotal = (s.recentIntegrityCount || 0) + (s.lockedMemberCount || 0);
      const effectiveMode = s.boardAccessMode || car.accessMode;
      const modeTag = effectiveMode === 'public'
        ? '<span class="tag public">' + escHtml(t('modePublic')) + '</span>'
        : '<span class="tag">' + escHtml(t('modeCli')) + '</span>';
      const lobbyTag = car.lobbyEnabled
        ? '<span class="tag lobby">' + escHtml(t('lobbyBadgePrefix') + (car.lobbyTier || 4) + '人车' + (car.lobbyLabel ? ' · ' + car.lobbyLabel : '')) + '</span>'
        : '<span class="tag muted">' + escHtml(t('lobbyUnlisted')) + '</span>';
      const lockBadge = (s.lockedMemberCount || 0) > 0
        ? ' <span class="tag danger">' + escHtml(t('lockedTag')) + ' ' + escHtml(s.lockedMemberCount) + '</span>'
        : '';
      const alertCell = alertTotal > 0
        ? '<span class="tag danger num">' + escHtml(alertTotal) + '</span>'
        : '<span class="num" style="color:var(--muted)">0</span>';
      return '<tr class="' + (active ? '' : 'is-disabled') + '">' +
        '<td><div class="car-cell">' +
          '<div class="car-title-row">' +
            '<span class="status-dot ' + (active ? '' : 'disabled') + '"></span>' +
            '<span class="car-name">' + escHtml(car.title) + '</span>' +
            modeTag +
            lobbyTag +
          '</div>' +
          (car.note ? '<div class="car-note">' + escHtml(car.note) + '</div>' : '') +
        '</div></td>' +
        '<td><div class="url-cell">' +
          '<span class="slug-code">' + escHtml(car.path) + '</span>' +
          '<button type="button" class="btn btn-xs" data-action="copy-url" data-slug="' + escHtml(car.slug) + '">' + escHtml(t('copy')) + '</button>' +
        '</div></td>' +
        '<td class="num" style="white-space:nowrap">' + escHtml(s.activeMemberCount ?? 0) + ' / ' + escHtml(s.maxMembers ?? 6) + lockBadge + '</td>' +
        '<td>' + renderQuotaBar(s.geminiWeeklyPct) + '</td>' +
        '<td>' + renderQuotaBar(s.thirdPartyWeeklyPct) + '</td>' +
        '<td>' + alertCell + '</td>' +
        '<td class="num" style="white-space:nowrap;color:var(--body)">' + escHtml(formatRelTime(s.lastSeenAt)) + '</td>' +
        '<td><div class="actions-cell">' +
          '<button type="button" class="btn btn-sm btn-primary" data-action="open" data-slug="' + escHtml(car.slug) + '"' + (active ? '' : ' disabled') + '>' + escHtml(t('openAdmin')) + '</button>' +
          '<button type="button" class="btn btn-sm" data-action="creds" data-slug="' + escHtml(car.slug) + '">' + escHtml(t('credsCli')) + '</button>' +
          '<button type="button" class="btn btn-sm" data-action="edit" data-slug="' + escHtml(car.slug) + '">' + escHtml(t('edit')) + '</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-action="delete" data-slug="' + escHtml(car.slug) + '">' + escHtml(t('del')) + '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  function showModal(html) {
    const root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" id="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    document.getElementById('modal-backdrop').addEventListener('click', function (e) {
      if (e.target && e.target.id === 'modal-backdrop') closeModal();
    });
  }

  function closeModal() {
    document.getElementById('modal-root').innerHTML = '';
  }

  function findCar(slug) {
    const list = (state.overview && state.overview.cars) || [];
    return list.find(function (c) { return c.slug === slug; }) || null;
  }

  async function refreshOverview() {
    if (state.loading) return;
    state.loading = true;
    try {
      state.overview = await api('/api/fleet/overview');
      renderDashboard();
    } catch (err) {
      if (err.status === 401) {
        enterLoggedOut();
      } else {
        showToast(err.message || t('reqFailed'), true);
      }
    } finally {
      state.loading = false;
    }
  }

  function enterLoggedIn() {
    state.authenticated = true;
    document.getElementById('login-gate').classList.add('hidden');
    document.getElementById('fleet-app').classList.remove('hidden');
    refreshOverview();
  }

  function enterLoggedOut() {
    state.authenticated = false;
    state.overview = null;
    closeModal();
    document.getElementById('fleet-app').classList.add('hidden');
    document.getElementById('login-gate').classList.remove('hidden');
    document.title = t('consoleTitle');
    renderLoginText();
  }

  async function openCarAdmin(slug) {
    const win = window.open('', '_blank');
    if (win) {
      try { win.opener = null; } catch {}
    }
    try {
      const res = await api('/api/fleet/cars/' + encodeURIComponent(slug) + '/open', { method: 'POST', body: {} });
      if (win) {
        win.location.replace(res.enterUrl);
      } else {
        await copyText(res.enterUrl);
        showToast(t('openBlocked'));
      }
    } catch (err) {
      if (win) {
        try { win.close(); } catch {}
      }
      showToast(err.message || t('reqFailed'), true);
    }
  }

  async function openCredentialsModal(slug) {
    try {
      const c = await api('/api/fleet/cars/' + encodeURIComponent(slug) + '/credentials');
      showModal(
        '<div class="modal-head"><div class="modal-title">' + escHtml(t('credsTitle')) + ' — ' + escHtml(c.title) + '</div>' +
          '<button type="button" class="btn btn-xs" id="m-close">' + escHtml(t('close')) + '</button></div>' +
        '<div class="field"><label>' + escHtml(t('fullUrlLabel')) + '</label>' +
          '<div class="code-box"><span>' + escHtml(c.url) + '</span><button type="button" class="btn btn-xs" data-copy-val="' + escHtml(c.url) + '">' + escHtml(t('copy')) + '</button></div></div>' +
        '<div class="field"><label>' + escHtml(t('adminKeyLabel')) + '</label>' +
          '<div class="code-box"><span>' + escHtml(c.adminKey) + '</span><button type="button" class="btn btn-xs" data-copy-val="' + escHtml(c.adminKey) + '">' + escHtml(t('copy')) + '</button></div></div>' +
        (c.viewKey
          ? '<div class="field"><label>' + escHtml(t('viewKeyLabel')) + '</label><div class="code-box"><span>' + escHtml(c.viewKey) + '</span><button type="button" class="btn btn-xs" data-copy-val="' + escHtml(c.viewKey) + '">' + escHtml(t('copy')) + '</button></div></div>'
          : '') +
        '<div class="field"><label>' + escHtml(t('cliCmdLabel')) + '</label>' +
          '<div class="code-box"><span>' + escHtml(c.hostLinkCmd) + '</span><button type="button" class="btn btn-xs" data-copy-val="' + escHtml(c.hostLinkCmd) + '">' + escHtml(t('copy')) + '</button></div></div>' +
        '<div class="modal-foot"><button type="button" class="btn btn-primary" id="m-done">' + escHtml(t('close')) + '</button></div>'
      );
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('m-done').onclick = closeModal;
      document.getElementById('modal-root').querySelectorAll('[data-copy-val]').forEach(function (btn) {
        btn.addEventListener('click', function () { copyText(btn.getAttribute('data-copy-val') || ''); });
      });
    } catch (err) {
      showToast(err.message || t('reqFailed'), true);
    }
  }

  function openCreateModal() {
    const defMode = (state.overview && state.overview.settings && state.overview.settings.defaultBoardAccessMode) || 'cli-only';
    let mode = 'single';

    function renderForm() {
      const modeOpts =
        '<option value="cli-only"' + (defMode === 'cli-only' ? ' selected' : '') + '>' + escHtml(t('accessCliOpt')) + '</option>' +
        '<option value="public"' + (defMode === 'public' ? ' selected' : '') + '>' + escHtml(t('accessPublicOpt')) + '</option>';

      const singleFields =
        '<div class="field"><label>' + escHtml(t('carTitleLabel')) + '</label>' +
          '<input class="input" id="c-title" required maxlength="80" placeholder="' + escHtml(t('carTitlePlaceholder')) + '" /></div>' +
        '<div class="field"><label>' + escHtml(t('customSlugLabel')) + '</label>' +
          '<input class="input mono" id="c-slug" maxlength="49" placeholder="' + escHtml(t('customSlugPlaceholder')) + '" />' +
          '<div class="field-hint">' + escHtml(t('customSlugHint')) + '</div></div>';

      const batchFields =
        '<div class="field"><label>' + escHtml(t('prefixLabel')) + '</label>' +
          '<input class="input" id="c-prefix" required maxlength="64" value="' + escHtml(state.lang === 'zh' ? 'Antigravity 家庭组 #' : 'Antigravity Family #') + '" placeholder="' + escHtml(t('prefixPlaceholder')) + '" /></div>' +
        '<div class="row-2">' +
          '<div class="field"><label>' + escHtml(t('startIndexLabel')) + '</label><input class="input num" id="c-start" type="number" min="1" max="99999" value="1" required /></div>' +
          '<div class="field"><label>' + escHtml(t('countLabel')) + '</label><input class="input num" id="c-count" type="number" min="1" max="50" value="5" required /></div>' +
        '</div>';

      showModal(
        '<div class="modal-head"><div class="modal-title">' + escHtml(t('createTitle')) + '</div>' +
          '<button type="button" class="btn btn-xs" id="m-close">' + escHtml(t('close')) + '</button></div>' +
        '<div class="tabs">' +
          '<button type="button" class="tab-btn' + (mode === 'single' ? ' active' : '') + '" id="tab-single">' + escHtml(t('tabSingle')) + '</button>' +
          '<button type="button" class="tab-btn' + (mode === 'batch' ? ' active' : '') + '" id="tab-batch">' + escHtml(t('tabBatch')) + '</button>' +
        '</div>' +
        '<div id="c-err" class="alert-banner hidden"></div>' +
        '<form id="c-form">' +
          (mode === 'single' ? singleFields : batchFields) +
          '<div class="row-2">' +
            '<div class="field"><label>' + escHtml(t('accessModeLabel')) + '</label><select class="select" id="c-access">' + modeOpts + '</select></div>' +
            '<div class="field"><label>' + escHtml(t('viewKeyLabel')) + '</label><input class="input mono" id="c-viewkey" maxlength="128" /></div>' +
          '</div>' +
          '<div class="field"><label>' + escHtml(t('noteLabel')) + '</label><input class="input" id="c-note" maxlength="240" /></div>' +
          '<div class="divider"></div>' +
          '<label class="check-row"><input type="checkbox" id="c-lobby-enabled" /><span>' + escHtml(t('lobbyEnabledCarLabel')) + '</span></label>' +
          '<div class="row-2">' +
            '<div class="field"><label>' + escHtml(t('lobbyTierLabel')) + '</label><select class="select" id="c-lobby-tier">' +
              '<option value="2">2人车</option>' +
              '<option value="3">3人车</option>' +
              '<option value="4" selected>4人车</option>' +
              '<option value="5">5人车</option>' +
            '</select></div>' +
            '<div class="field"><label>' + escHtml(t('lobbyLabelField')) + '</label><input class="input" id="c-lobby-label" maxlength="40" placeholder="' + escHtml(t('lobbyLabelPlaceholder')) + '" /></div>' +
          '</div>' +
          '<div class="field"><label>' + escHtml(t('lobbyPriceField')) + '</label><input class="input" id="c-lobby-price" maxlength="60" placeholder="' + escHtml(t('lobbyPricePlaceholder')) + '" /></div>' +
          '<div class="field-hint">' + escHtml(t('seatsRulesHint')) + '</div>' +
          '<div class="field-hint" style="margin-top:4px">' + escHtml(t('webhookInheritHint')) + '</div>' +
          '<div class="modal-foot">' +
            '<button type="button" class="btn" id="m-cancel">' + escHtml(t('cancel')) + '</button>' +
            '<button type="submit" class="btn btn-primary" id="c-submit">' + escHtml(t('createBtn')) + '</button>' +
          '</div>' +
        '</form>'
      );

      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('m-cancel').onclick = closeModal;
      document.getElementById('tab-single').onclick = function () { mode = 'single'; renderForm(); };
      document.getElementById('tab-batch').onclick = function () { mode = 'batch'; renderForm(); };
      document.getElementById('c-form').onsubmit = async function (e) {
        e.preventDefault();
        const errEl = document.getElementById('c-err');
        const subBtn = document.getElementById('c-submit');
        errEl.classList.add('hidden');
        subBtn.disabled = true;
        subBtn.textContent = t('creating');
        try {
          const payload = {
            accessMode: document.getElementById('c-access').value,
            viewKey: document.getElementById('c-viewkey').value.trim(),
            note: document.getElementById('c-note').value.trim(),
            lobbyEnabled: document.getElementById('c-lobby-enabled').checked,
            lobbyTier: Number(document.getElementById('c-lobby-tier').value),
            lobbyLabel: document.getElementById('c-lobby-label').value.trim(),
            lobbyPrice: document.getElementById('c-lobby-price').value.trim(),
          };
          if (mode === 'single') {
            payload.title = document.getElementById('c-title').value.trim();
            const slugVal = document.getElementById('c-slug').value.trim();
            if (slugVal) payload.slug = slugVal;
          } else {
            payload.batch = true;
            payload.titlePrefix = document.getElementById('c-prefix').value.trim();
            payload.startIndex = Number(document.getElementById('c-start').value);
            payload.count = Number(document.getElementById('c-count').value);
          }
          const res = await api('/api/fleet/cars', { method: 'POST', body: payload });
          await refreshOverview();
          if (res.batch && Array.isArray(res.cars)) {
            const summaryText = res.cars.map(function (c) {
              return c.title + ' | ' + c.url + ' | ' + c.adminKey;
            }).join('\\n');
            showModal(
              '<div class="modal-head"><div class="modal-title">' + escHtml(t('batchCreatedOk')) + ' (' + escHtml(res.cars.length) + ')</div>' +
                '<button type="button" class="btn btn-xs" id="m-close">' + escHtml(t('close')) + '</button></div>' +
              '<pre class="batch-result-pre" id="batch-pre">' + escHtml(summaryText) + '</pre>' +
              '<div class="modal-foot">' +
                '<button type="button" class="btn" id="m-copy-batch">' + escHtml(t('copyAllBatch')) + '</button>' +
                '<button type="button" class="btn btn-primary" id="m-done">' + escHtml(t('close')) + '</button>' +
              '</div>'
            );
            document.getElementById('m-close').onclick = closeModal;
            document.getElementById('m-done').onclick = closeModal;
            document.getElementById('m-copy-batch').onclick = function () { copyText(summaryText); };
          } else if (res.car) {
            showToast(t('createdOk'));
            openCredentialsModal(res.car.slug);
          } else {
            closeModal();
          }
        } catch (err) {
          errEl.textContent = err.message || t('reqFailed');
          errEl.classList.remove('hidden');
          subBtn.disabled = false;
          subBtn.textContent = t('createBtn');
        }
      };
    }

    renderForm();
  }

  async function openEditModal(slug) {
    const car = findCar(slug);
    if (!car) return;
    let currentViewKey = '';
    try {
      const creds = await api('/api/fleet/cars/' + encodeURIComponent(slug) + '/credentials');
      currentViewKey = creds.viewKey || '';
    } catch {}

    showModal(
      '<div class="modal-head"><div class="modal-title">' + escHtml(t('editTitle')) + ' — <span class="mono">' + escHtml(car.slug) + '</span></div>' +
        '<button type="button" class="btn btn-xs" id="m-close">' + escHtml(t('close')) + '</button></div>' +
      '<div id="e-msg" class="alert-banner hidden"></div>' +
      '<form id="e-form">' +
        '<div class="field"><label>' + escHtml(t('carTitleLabel')) + '</label>' +
          '<input class="input" id="e-title" required maxlength="80" value="' + escHtml(car.title) + '" /></div>' +
        '<div class="field"><label>' + escHtml(t('noteLabel')) + '</label>' +
          '<input class="input" id="e-note" maxlength="240" value="' + escHtml(car.note || '') + '" /></div>' +
        '<div class="row-2">' +
          '<div class="field"><label>' + escHtml(t('accessModeLabel')) + '</label><select class="select" id="e-access">' +
            '<option value="cli-only"' + (car.accessMode !== 'public' ? ' selected' : '') + '>' + escHtml(t('accessCliOpt')) + '</option>' +
            '<option value="public"' + (car.accessMode === 'public' ? ' selected' : '') + '>' + escHtml(t('accessPublicOpt')) + '</option>' +
          '</select></div>' +
          '<div class="field"><label>' + escHtml(t('statusLabel')) + '</label><select class="select" id="e-status">' +
            '<option value="active"' + (car.status === 'active' ? ' selected' : '') + '>' + escHtml(t('statusActive')) + '</option>' +
            '<option value="disabled"' + (car.status !== 'active' ? ' selected' : '') + '>' + escHtml(t('statusDisabled')) + '</option>' +
          '</select></div>' +
        '</div>' +
        '<div class="field"><label>' + escHtml(t('viewKeyLabel')) + '</label>' +
          '<input class="input mono" id="e-viewkey" maxlength="128" value="' + escHtml(currentViewKey) + '" /></div>' +
        '<div class="divider"></div>' +
        '<label class="check-row"><input type="checkbox" id="e-lobby-enabled"' + (car.lobbyEnabled ? ' checked' : '') + ' /><span>' + escHtml(t('lobbyEnabledCarLabel')) + '</span></label>' +
        '<div class="row-2">' +
          '<div class="field"><label>' + escHtml(t('lobbyTierLabel')) + '</label><select class="select" id="e-lobby-tier">' +
            '<option value="2"' + (Number(car.lobbyTier) === 2 ? ' selected' : '') + '>2人车</option>' +
            '<option value="3"' + (Number(car.lobbyTier) === 3 ? ' selected' : '') + '>3人车</option>' +
            '<option value="4"' + (!car.lobbyTier || Number(car.lobbyTier) === 4 ? ' selected' : '') + '>4人车</option>' +
            '<option value="5"' + (Number(car.lobbyTier) === 5 ? ' selected' : '') + '>5人车</option>' +
          '</select></div>' +
          '<div class="field"><label>' + escHtml(t('lobbyLabelField')) + '</label><input class="input" id="e-lobby-label" maxlength="40" placeholder="' + escHtml(t('lobbyLabelPlaceholder')) + '" value="' + escHtml(car.lobbyLabel || '') + '" /></div>' +
        '</div>' +
        '<div class="field"><label>' + escHtml(t('lobbyPriceField')) + '</label><input class="input" id="e-lobby-price" maxlength="60" placeholder="' + escHtml(t('lobbyPricePlaceholder')) + '" value="' + escHtml(car.lobbyPrice || '') + '" /></div>' +
        '<div class="field-hint">' + escHtml(t('seatsRulesHint')) + '</div>' +
        '<div class="divider"></div>' +
        '<div class="field"><label>' + escHtml(t('rotateKeyTitle')) + '</label>' +
          '<div class="field-hint">' + escHtml(t('rotateKeyHint')) + '</div>' +
          '<div style="margin-top:6px"><button type="button" class="btn btn-sm btn-danger" id="e-rotate">' + escHtml(t('rotateKeyBtn')) + '</button></div>' +
          '<div id="e-new-key" class="hidden" style="margin-top:8px"></div>' +
        '</div>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn" id="m-cancel">' + escHtml(t('cancel')) + '</button>' +
          '<button type="submit" class="btn btn-primary" id="e-submit">' + escHtml(t('save')) + '</button>' +
        '</div>' +
      '</form>'
    );

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    let rotateArmed = false;
    let rotateTimer = null;
    const rotateBtn = document.getElementById('e-rotate');
    rotateBtn.onclick = async function () {
      if (!rotateArmed) {
        rotateArmed = true;
        rotateBtn.textContent = t('rotateConfirmBtn');
        clearTimeout(rotateTimer);
        rotateTimer = setTimeout(function () {
          rotateArmed = false;
          if (document.getElementById('e-rotate')) rotateBtn.textContent = t('rotateKeyBtn');
        }, 6000);
        return;
      }
      clearTimeout(rotateTimer);
      rotateArmed = false;
      rotateBtn.disabled = true;
      const msgEl = document.getElementById('e-msg');
      msgEl.classList.add('hidden');
      try {
        const res = await api('/api/fleet/cars/' + encodeURIComponent(slug), {
          method: 'PATCH',
          body: { rotateAdminKey: true },
        });
        const box = document.getElementById('e-new-key');
        box.innerHTML = '<div class="code-box"><span>' + escHtml(res.adminKey || '') + '</span><button type="button" class="btn btn-xs" id="e-copy-newkey">' + escHtml(t('copy')) + '</button></div>';
        box.classList.remove('hidden');
        document.getElementById('e-copy-newkey').onclick = function () { copyText(res.adminKey || ''); };
        showToast(t('rotatedOk'));
      } catch (err) {
        msgEl.textContent = err.message || t('reqFailed');
        msgEl.className = 'alert-banner';
      } finally {
        rotateBtn.disabled = false;
        rotateBtn.textContent = t('rotateKeyBtn');
      }
    };

    document.getElementById('e-form').onsubmit = async function (e) {
      e.preventDefault();
      const msgEl = document.getElementById('e-msg');
      const subBtn = document.getElementById('e-submit');
      msgEl.classList.add('hidden');
      subBtn.disabled = true;
      subBtn.textContent = t('saving');
      try {
        await api('/api/fleet/cars/' + encodeURIComponent(slug), {
          method: 'PATCH',
          body: {
            title: document.getElementById('e-title').value.trim(),
            note: document.getElementById('e-note').value.trim(),
            accessMode: document.getElementById('e-access').value,
            status: document.getElementById('e-status').value,
            viewKey: document.getElementById('e-viewkey').value.trim(),
            lobbyEnabled: document.getElementById('e-lobby-enabled').checked,
            lobbyTier: Number(document.getElementById('e-lobby-tier').value),
            lobbyLabel: document.getElementById('e-lobby-label').value.trim(),
            lobbyPrice: document.getElementById('e-lobby-price').value.trim(),
          },
        });
        closeModal();
        showToast(t('savedOk'));
        await refreshOverview();
      } catch (err) {
        msgEl.textContent = err.message || t('reqFailed');
        msgEl.className = 'alert-banner';
        subBtn.disabled = false;
        subBtn.textContent = t('save');
      }
    };
  }

  function openDeleteModal(slug) {
    const car = findCar(slug);
    if (!car) return;
    showModal(
      '<div class="modal-head"><div class="modal-title">' + escHtml(t('deleteTitle')) + ' — ' + escHtml(car.title) + '</div>' +
        '<button type="button" class="btn btn-xs" id="m-close">' + escHtml(t('close')) + '</button></div>' +
      '<div id="d-err" class="alert-banner hidden"></div>' +
      '<p style="font-size:12.5px;color:var(--body);margin-bottom:10px;line-height:1.5">' + escHtml(t('deleteWarn')) + '</p>' +
      '<div class="code-box" style="margin-bottom:12px"><span>' + escHtml(car.slug) + '</span></div>' +
      '<form id="d-form">' +
        '<div class="field"><label>' + escHtml(t('confirmSlugLabel')) + '</label>' +
          '<input class="input mono" id="d-slug" required autocomplete="off" placeholder="' + escHtml(car.slug) + '" /></div>' +
        '<label class="check-row"><input type="checkbox" id="d-purge" checked /><span>' + escHtml(t('purgeDataLabel')) + '</span></label>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn" id="m-cancel">' + escHtml(t('cancel')) + '</button>' +
          '<button type="submit" class="btn btn-danger" id="d-submit">' + escHtml(t('deleteBtn')) + '</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('d-form').onsubmit = async function (e) {
      e.preventDefault();
      const errEl = document.getElementById('d-err');
      const typed = document.getElementById('d-slug').value.trim();
      if (typed !== car.slug) {
        errEl.textContent = t('slugMismatch');
        errEl.classList.remove('hidden');
        return;
      }
      const subBtn = document.getElementById('d-submit');
      subBtn.disabled = true;
      subBtn.textContent = t('deleting');
      try {
        await api('/api/fleet/cars/' + encodeURIComponent(car.slug), {
          method: 'DELETE',
          body: { confirmSlug: typed, purgeData: document.getElementById('d-purge').checked },
        });
        closeModal();
        await refreshOverview();
      } catch (err) {
        errEl.textContent = err.message || t('reqFailed');
        errEl.classList.remove('hidden');
        subBtn.disabled = false;
        subBtn.textContent = t('deleteBtn');
      }
    };
  }

  function openSettingsModal() {
    const s = (state.overview && state.overview.settings) || {};
    showModal(
      '<div class="modal-head"><div class="modal-title">' + escHtml(t('settingsTitle')) + '</div>' +
        '<button type="button" class="btn btn-xs" id="m-close">' + escHtml(t('close')) + '</button></div>' +
      '<div id="s-err" class="alert-banner hidden"></div>' +
      '<form id="s-form">' +
        '<div class="field"><label>' + escHtml(t('fleetTitleLabel')) + '</label>' +
          '<input class="input" id="s-title" required maxlength="80" value="' + escHtml(s.fleetTitle || '') + '" /></div>' +
        '<div class="field"><label>' + escHtml(t('defaultWebhookLabel')) + '</label>' +
          '<input class="input mono" id="s-webhook" type="url" placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..." value="' + escHtml(s.defaultWebhookUrl || '') + '" />' +
          '<div class="field-hint">' + escHtml(t('defaultWebhookHint')) + '</div></div>' +
        '<div class="field"><label>' + escHtml(t('defaultModeLabel')) + '</label><select class="select" id="s-mode">' +
          '<option value="cli-only"' + (s.defaultBoardAccessMode !== 'public' ? ' selected' : '') + '>' + escHtml(t('accessCliOpt')) + '</option>' +
          '<option value="public"' + (s.defaultBoardAccessMode === 'public' ? ' selected' : '') + '>' + escHtml(t('accessPublicOpt')) + '</option>' +
        '</select></div>' +
        '<label class="check-row"><input type="checkbox" id="s-apply-all" /><span>' + escHtml(t('applyAllWebhookLabel')) + '</span></label>' +
        '<div class="divider"></div>' +
        '<div class="section-heading">' + escHtml(t('lobbySectionTitle')) + '</div>' +
        '<label class="check-row"><input type="checkbox" id="s-seats-enabled"' + (s.seatsEnabled !== false ? ' checked' : '') + ' /><span>' + escHtml(t('seatsEnabledLabel')) + '</span></label>' +
        '<div class="field"><label>' + escHtml(t('seatsPasscodeLabel')) + '</label>' +
          '<input class="input mono" id="s-seats-passcode" maxlength="64" placeholder="' + escHtml(t('seatsPasscodePlaceholder')) + '" value="' + escHtml(s.seatsPasscode || '') + '" />' +
          '<div class="field-hint">' + escHtml(t('seatsPasscodeHint')) + '</div></div>' +
        '<div class="row-2">' +
          '<div class="field"><label>' + escHtml(t('seatsTitleLabel')) + '</label>' +
            '<input class="input" id="s-seats-title" required maxlength="80" value="' + escHtml(s.seatsTitle || '') + '" /></div>' +
          '<div class="field"><label>' + escHtml(t('seatsContactQqLabel')) + '</label>' +
            '<input class="input mono" id="s-seats-qq" maxlength="40" placeholder="' + escHtml(t('seatsContactQqPlaceholder')) + '" value="' + escHtml(s.seatsContactQq || '') + '" /></div>' +
        '</div>' +
        '<div class="field"><label>' + escHtml(t('seatsContactNoteLabel')) + '</label>' +
          '<textarea class="textarea" id="s-seats-note" maxlength="240">' + escHtml(s.seatsContactNote || '') + '</textarea>' +
          '<div class="field-hint">' + escHtml(t('seatsRulesHint')) + '</div></div>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn" id="m-cancel">' + escHtml(t('cancel')) + '</button>' +
          '<button type="submit" class="btn btn-primary" id="s-submit">' + escHtml(t('save')) + '</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('s-form').onsubmit = async function (e) {
      e.preventDefault();
      const errEl = document.getElementById('s-err');
      const subBtn = document.getElementById('s-submit');
      errEl.classList.add('hidden');
      subBtn.disabled = true;
      subBtn.textContent = t('saving');
      try {
        await api('/api/fleet/settings', {
          method: 'PATCH',
          body: {
            fleetTitle: document.getElementById('s-title').value.trim(),
            defaultWebhookUrl: document.getElementById('s-webhook').value.trim(),
            defaultBoardAccessMode: document.getElementById('s-mode').value,
            applyWebhookToAll: document.getElementById('s-apply-all').checked,
            seatsEnabled: document.getElementById('s-seats-enabled').checked,
            seatsPasscode: document.getElementById('s-seats-passcode').value.trim(),
            seatsTitle: document.getElementById('s-seats-title').value.trim(),
            seatsContactQq: document.getElementById('s-seats-qq').value.trim(),
            seatsContactNote: document.getElementById('s-seats-note').value.trim(),
          },
        });
        closeModal();
        showToast(t('savedOk'));
        await refreshOverview();
      } catch (err) {
        errEl.textContent = err.message || t('reqFailed');
        errEl.classList.remove('hidden');
        subBtn.disabled = false;
        subBtn.textContent = t('save');
      }
    };
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    if (state.authenticated) renderDashboard();
    else renderLoginText();
  }

  function toggleLang() {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    localStorage.setItem('agf_lang', state.lang);
    if (state.authenticated) renderDashboard();
    else renderLoginText();
  }

  function bindEvents() {
    document.getElementById('login-theme-btn').onclick = toggleTheme;
    document.getElementById('login-lang-btn').onclick = toggleLang;
    document.getElementById('btn-theme').onclick = toggleTheme;
    document.getElementById('btn-lang').onclick = toggleLang;
    document.getElementById('btn-refresh').onclick = refreshOverview;
    document.getElementById('btn-settings').onclick = openSettingsModal;
    document.getElementById('btn-new-car').onclick = openCreateModal;
    document.getElementById('btn-logout').onclick = async function () {
      try { await api('/api/fleet/auth/logout', { method: 'POST', body: {} }); } catch {}
      enterLoggedOut();
    };

    document.getElementById('login-form').onsubmit = async function (e) {
      e.preventDefault();
      const errEl = document.getElementById('login-err');
      const btn = document.getElementById('login-submit');
      const input = document.getElementById('login-key-input');
      errEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = t('unlocking');
      try {
        await api('/api/fleet/auth/login', { method: 'POST', body: { key: input.value.trim() } });
        input.value = '';
        enterLoggedIn();
      } catch (err) {
        errEl.textContent = err.message || t('reqFailed');
        errEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = t('unlock');
      }
    };

    document.getElementById('search-input').addEventListener('input', function (e) {
      state.search = e.target.value || '';
      renderDashboard();
    });

    document.getElementById('filter-pills').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      state.filter = btn.getAttribute('data-filter') || 'all';
      renderDashboard();
    });

    document.getElementById('cars-tbody').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const slug = btn.getAttribute('data-slug') || '';
      if (!slug) return;
      if (action === 'copy-url') {
        const car = findCar(slug);
        if (car) copyText(car.url);
      } else if (action === 'open') {
        openCarAdmin(slug);
      } else if (action === 'creds') {
        openCredentialsModal(slug);
      } else if (action === 'edit') {
        openEditModal(slug);
      } else if (action === 'delete') {
        openDeleteModal(slug);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
  }

  async function boot() {
    applyTheme();
    renderLoginText();
    bindEvents();
    document.getElementById('ver-badge').textContent = 'v' + ${JSON.stringify(cleanVer)};
    try {
      const me = await api('/api/fleet/auth/me');
      if (me && me.authenticated) {
        enterLoggedIn();
        return;
      }
    } catch {}
    enterLoggedOut();
  }

  boot();
})();`;
}

export function renderFleetHtml({ serverVersion = SERVER_VERSION } = {}) {
  const cleanVer = String(serverVersion || SERVER_VERSION)
    .replace(/^v/i, '')
    .replace(/[^A-Za-z0-9._-]/g, '');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Antigravity Fleet Console</title>
<link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}" />
<link rel="shortcut icon" type="image/svg+xml" href="/favicon.svg" />
<meta name="theme-color" content="#f7f7f4" media="(prefers-color-scheme: light)" />
<meta name="theme-color" content="#171612" media="(prefers-color-scheme: dark)" />
<style>
${FLEET_STYLES}
</style>
</head>
<body>
<div id="login-gate" class="login-wrap">
  <div class="login-utils">
    <button type="button" class="btn btn-sm" id="login-theme-btn">Dark</button>
    <button type="button" class="btn btn-sm" id="login-lang-btn">EN</button>
  </div>
  <div class="login-card">
    <div class="login-head">
      <span class="brand-mark" aria-hidden="true">${FAVICON_SVG}</span>
      <h1 class="login-title" id="login-title">Antigravity Fleet Console</h1>
    </div>
    <p class="login-sub" id="login-sub">Enter the Fleet Admin Key to unlock the Fleet Control Console.</p>
    <div id="login-err" class="alert-banner hidden"></div>
    <form id="login-form">
      <div class="field">
        <label for="login-key-input" id="login-key-label">Fleet Admin Key</label>
        <input type="password" class="input mono" id="login-key-input" autocomplete="current-password" required />
      </div>
      <button type="submit" class="btn btn-primary" id="login-submit" style="width:100%">Unlock</button>
    </form>
  </div>
</div>

<div id="fleet-app" class="hidden">
  <header class="topbar">
    <div class="brand-cluster">
      <span class="brand-mark" aria-hidden="true">${FAVICON_SVG}</span>
      <span class="brand-title" id="fleet-title">Antigravity Fleet Console</span>
      <span class="ver-badge" id="ver-badge">v${cleanVer}</span>
    </div>
    <div class="topbar-actions">
      <a href="/seats" target="_blank" rel="noopener" class="btn btn-sm" id="btn-seats-preview">Seats /seats</a>
      <button type="button" class="btn btn-sm" id="btn-refresh">Refresh</button>
      <button type="button" class="btn btn-sm" id="btn-theme">Dark</button>
      <button type="button" class="btn btn-sm" id="btn-lang">EN</button>
      <button type="button" class="btn btn-sm" id="btn-settings">Global Settings</button>
      <button type="button" class="btn btn-sm btn-primary" id="btn-new-car">+ New Car</button>
      <button type="button" class="btn btn-sm btn-ghost" id="btn-logout">Logout</button>
    </div>
  </header>

  <main class="main">
    <section class="kpi-grid" id="kpi-grid"></section>
    <section class="toolbar">
      <input type="search" class="search-input" id="search-input" />
      <div class="pills" id="filter-pills"></div>
    </section>
    <section class="table-card">
      <div class="table-scroll">
        <table>
          <thead id="cars-thead"></thead>
          <tbody id="cars-tbody"></tbody>
        </table>
      </div>
      <div id="cars-empty" class="empty-state hidden"></div>
    </section>
  </main>
</div>

<div id="modal-root"></div>
<div id="toast" class="toast hidden"></div>

<script>
${buildFleetScript(cleanVer)}
</script>
</body>
</html>`;
}
