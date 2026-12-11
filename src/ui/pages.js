import { addDays, dateKeyInTimeZone, formatClock, formatDate, formatDuration, formatMinutesAsClock, durationMinutes, isLate, sleepDateForBedtime, sleepRange } from "../domain/sleep.js";
import { getDashboardAnalytics, getPeriodAnalytics } from "../services/analytics.js";
import { getRuleSuggestions } from "../services/advice.js";
import { emptyState, escapeHtml, icon, moodClass, renderLogCard } from "./components.js";

const NAV_ITEMS = [
  { id: "home", label: "首頁", icon: "home" },
  { id: "records", label: "紀錄", icon: "records" },
  { id: "stats", label: "統計", icon: "stats" },
  { id: "plans", label: "方案", icon: "spark" },
];

export function renderLoginPage() {
  return `<main class="login-page">
    <div class="login-top"><a class="brand-lockup" href="#login" aria-label="熬啥首頁"><span class="brand-mark">${icon("moon")}</span><span><strong>熬啥</strong><small>SLEEP, WITH INTENTION</small></span></a><span class="demo-label">睡眠紀錄</span></div>
    <section class="login-content">
      <div class="login-intro"><p class="eyebrow">SLEEP, WITH INTENTION</p><h1>把每一個夜晚，<br />變成更懂自己的開始。</h1><p class="login-lead">記下睡眠、看見節奏，再試一個適合自己的小改變。</p>
        <div class="login-points"><div>${icon("check")}<span>30 秒完成起床回饋</span></div><div>${icon("stats")}<span>看見每週熬夜與原因</span></div><div>${icon("spark")}<span>用自己的紀錄找到下一步</span></div></div>
        <div class="login-orbit" aria-hidden="true"><span class="orbit-dot dot-one"></span><span class="orbit-dot dot-two"></span><span class="orbit-moon">${icon("moon")}</span><span class="orbit-caption">記錄 · 分析 · 調整</span></div>
      </div>
      <div class="login-card"><div class="login-card-top"><span class="login-avatar">${icon("user")}</span><span class="status-pill status-demo">Google 帳號登入</span></div><p class="eyebrow">WELCOME TO 熬啥</p><h2>今晚，從一個小步驟開始。</h2><p class="muted-copy">使用 Google 帳號安全登入。睡眠紀錄目前保存在這個瀏覽器。</p><button class="button button-primary login-button google-login-button" type="button" data-action="google-login"><span class="google-mark" aria-hidden="true">G</span><span>使用 Google 帳號登入</span>${icon("arrow")}</button><div class="login-divider"><span></span><small>或</small><span></span></div><button class="button button-outline login-button" type="button" data-action="demo-login">進入示範帳號 ${icon("arrow")}</button><div class="login-note">${icon("check")}<span>示範帳號提供預載紀錄；Google 帳號可使用自己的本機紀錄。</span></div><p class="privacy-note">紀錄與建議僅供作息調整參考，不能取代醫療診斷。</p></div>
    </section>
    <footer class="login-footer"><span>熬啥 · 大學生睡眠紀錄與熬夜分析</span><span>Google 登入由 Firebase Authentication 提供</span></footer>
  </main>`;
}

export function renderShell(state, route, content) {
  const profile = state.profile;
  const isGoogleAccount = profile.authProvider === "google";
  const avatar = profile.photoURL
    ? `<img src="${escapeHtml(profile.photoURL)}" alt="" referrerpolicy="no-referrer" />`
    : escapeHtml(profile.displayName.slice(0, 1));
  const meta = pageMeta(route);
  const today = new Intl.DateTimeFormat("zh-TW", { month: "long", day: "numeric", weekday: "long", timeZone: profile.timezone }).format(new Date());
  return `<div class="app-shell theme-${escapeHtml(profile.theme)}">
    <aside class="sidebar">
      <a class="brand-lockup" href="#home" data-route="home" aria-label="熬啥首頁"><span class="brand-mark">${icon("moon")}</span><span><strong>熬啥</strong><small>SLEEP, WITH INTENTION</small></span></a>
      <div class="sidebar-section-label">MENU</div><nav class="primary-nav" aria-label="主要導覽">${NAV_ITEMS.map((item) => navLink(item, route, false)).join("")}</nav>
      <div class="sidebar-bottom"><div class="sidebar-tip"><span class="tip-kicker">A GENTLE REMINDER</span><p>改變作息不用一次做到完美。先看見，再挑一件小事開始。</p>${icon("spark")}</div><button class="nav-link ${route === "settings" ? "active" : ""}" data-route="settings">${icon("settings")}<span>設定</span></button><button class="account-row" data-action="account-menu"><span class="account-avatar">${avatar}</span><span class="account-copy"><strong>${escapeHtml(profile.displayName)}</strong><small>${isGoogleAccount ? "Google 帳號" : "示範帳號"}</small></span>${icon("dots")}</button></div>
    </aside>
    <div class="mobile-topbar"><a class="brand-lockup" href="#home" data-route="home"><span class="brand-mark">${icon("moon")}</span><span><strong>熬啥</strong><small>SLEEP, WITH INTENTION</small></span></a><button class="icon-button" data-route="settings" aria-label="設定">${icon("settings")}</button></div>
    <main class="main-area"><header class="page-header"><div><p class="eyebrow">${escapeHtml(meta.kicker)}</p><h1>${escapeHtml(meta.title)}</h1><p class="page-subtitle">${escapeHtml(meta.subtitle)}</p></div><div class="header-actions"><div class="date-chip">${icon("clock")}<span>${escapeHtml(today)}</span></div><span class="status-pill status-demo">${isGoogleAccount ? "GOOGLE" : "DEMO"}</span><button class="avatar-button" data-route="settings" aria-label="開啟設定">${avatar}</button></div></header>${content}<footer class="app-footer"><span>熬啥 <span class="footer-dot">·</span> 睡眠紀錄與熬夜分析</span><span>個人紀錄與生活調整參考，非醫療診斷。</span></footer></main>
    <nav class="mobile-nav" aria-label="主要導覽">${NAV_ITEMS.map((item) => navLink(item, route, true)).join("")}</nav>
  </div>`;
}

export function renderPage(state, route, ui = {}) {
  const analytics = getDashboardAnalytics(state);
  if (route === "records") return renderRecordsPage(state);
  if (route === "stats") return renderStatsPage(state, Number(ui.statsDays ?? 7));
  if (route === "plans") return renderPlansPage(state, analytics);
  if (route === "settings") return renderSettingsPage(state);
  return renderHomePage(state, analytics);
}

export function renderHomePage(state, analytics = getDashboardAnalytics(state)) {
  const { week, active, recent, range, today } = analytics;
  const maxHeight = Math.max(1, ...week.days.map((day) => day.averageMinutes ?? 0));
  const currentSleepDate = sleepDateForBedtime(new Date(), state.profile.timezone);
  const currentSleepLog = active ? null : state.logs.find((log) => log.sleepDate === currentSleepDate);
  const actionLabel = active ? "我起床了" : currentSleepLog ? "查看這筆紀錄" : "我要睡了";
  const action = active ? "wake-open" : currentSleepLog ? "edit-log" : "start-sleep";
  const actionCopy = active
    ? `上床時間 ${escapeHtml(formatClock(active.bedAt, state.profile.timezone))} · 起床後選擇精神狀況`
    : currentSleepLog
      ? "這個歸屬日已有紀錄，可查看或修改，不會重複新增。"
      : `目標上床 ${escapeHtml(state.profile.targetBedTime)} · 熬夜門檻 ${state.profile.lateThresholdMinutes} 分鐘`;
  return `<section class="home-intro"><div><p class="eyebrow">${escapeHtml(formatDate(today, { weekday: true }))} · 每一步都算數</p><h2>晚安，${escapeHtml(state.profile.displayName)}。</h2><p>照自己的節奏，慢慢找回合適的作息。</p></div><span class="soft-badge">${icon("spark")} 今天也為自己留一點時間</span></section>
    <section class="hero-grid">
      <article class="sleep-action-card ${active ? "is-active" : ""}"><div class="sleep-card-orbit" aria-hidden="true">${icon(active ? "sunrise" : "moon")}</div><div class="sleep-card-top"><span class="eyebrow">${active ? "YOUR SLEEP IS IN PROGRESS" : "TONIGHT · 今晚"}</span><span class="live-dot">${active ? "紀錄中" : currentSleepLog ? "已有紀錄" : "準備好休息時"}</span></div><h2>${active ? "早安，完成昨晚的紀錄。" : currentSleepLog ? "這個歸屬日已有紀錄。" : "輕輕記下一筆，"}<br />${active ? "感覺如何？" : currentSleepLog ? "可回看或調整內容。" : "就更靠近自己的節奏。"}</h2><p>${actionCopy}</p><button class="button button-sun" data-action="${action}"${currentSleepLog ? ` data-date="${escapeHtml(currentSleepLog.sleepDate)}"` : ""}>${actionLabel}${icon("arrow")}</button><span class="sleep-card-foot">${active ? "可稍後回來完成起床回饋" : currentSleepLog ? "每個歸屬日只保留一筆主要睡眠" : "只需一個動作 · 無需額外計算"}</span></article>
      <article class="week-overview card-panel"><div class="section-heading"><div><p class="eyebrow">THIS WEEK</p><h3>本週睡眠節奏</h3></div><button class="text-link" data-route="stats">看完整分析 ${icon("arrow")}</button></div><div class="week-bars" role="img" aria-label="本週每日平均在床時數柱狀圖">${week.days.map((day) => { const height = day.averageMinutes ? Math.max(12, Math.round((day.averageMinutes / maxHeight) * 100)) : 6; return `<div class="week-bar-column"><span class="bar-value">${day.averageMinutes ? (day.averageMinutes / 60).toFixed(1) : "—"}</span><div class="bar-track"><span class="bar-fill ${day.lateCount ? "bar-late" : ""} ${day.date === today ? "bar-today" : ""}" style="height:${height}%"></span></div><span class="bar-day">${day.label}</span></div>`; }).join("")}</div><div class="chart-legend"><span><i class="legend-dot legend-sleep"></i>平均在床時數</span><span><i class="legend-line"></i>接近目標</span></div><div class="week-footnote"><span>已完成 ${week.completeLogs} 晚</span><span>${week.lateNights} 晚熬夜</span></div></article>
    </section>
    <section class="metric-grid"><article class="metric-card"><span class="metric-icon mint">${icon("clock")}</span><div><span class="metric-label">平均在床時數</span><strong>${week.averageSleepMinutes ? `${(week.averageSleepMinutes / 60).toFixed(1)}<small> 小時</small>` : "—"}</strong><span class="metric-caption">本週 ${week.completeLogs} 筆完整紀錄</span></div></article><article class="metric-card"><span class="metric-icon peach">${icon("moon")}</span><div><span class="metric-label">本週熬夜</span><strong>${week.lateNights}<small> 晚</small></strong><span class="metric-caption">有上床紀錄的夜晚</span></div></article><article class="metric-card"><span class="metric-icon lavender">${icon("spark")}</span><div><span class="metric-label">作息區間</span><strong class="metric-range">${range.ready ? `${formatDuration(range.sleepMinutes[0])}–${formatDuration(range.sleepMinutes[1])}` : "累積紀錄中"}</strong><span class="metric-caption">${range.ready ? `來自 ${range.goodCount} 個精神好的日子` : `${range.completeCount} / 14 筆完整紀錄`}</span></div></article></section>
    <section class="lower-grid"><article class="card-panel recent-panel"><div class="section-heading"><div><p class="eyebrow">RECENT NOTES</p><h3>最近的睡眠紀錄</h3></div><button class="text-link" data-route="records">查看全部 ${icon("arrow")}</button></div>${recent ? renderLogCard(recent, state.profile, true) : emptyState("還沒有睡眠紀錄", "按下首頁按鈕，記下第一晚。")}</article><article class="card-panel gentle-panel"><div class="gentle-icon">${icon("spark")}</div><p class="eyebrow">A SMALL REFLECTION</p><h3>${range.ready ? "你的好狀態，有跡可循。" : "讓紀錄慢慢替你說話。"}</h3><p>${range.ready ? `最近 14 筆中，有 ${range.goodCount} 晚醒來感覺不錯。睡眠時數的中間範圍約為 ${formatDuration(range.sleepMinutes[0])} 至 ${formatDuration(range.sleepMinutes[1])}。` : `再完成 ${range.requiredComplete} 筆完整紀錄，並累積 ${range.requiredGood} 個精神好的早晨，就能看見自己的作息區間。`}</p><button class="button button-soft" data-route="stats">回顧我的節奏 ${icon("arrow")}</button><small>依個人記錄計算，僅供作息調整參考。</small></article></section>`;
}

export function renderRecordsPage(state) {
  const sorted = [...state.logs].sort((a, b) => b.sleepDate.localeCompare(a.sleepDate));
  const completeCount = sorted.filter((log) => durationMinutes(log) !== null).length;
  return `<section class="page-toolbar"><div><span class="toolbar-count">${completeCount} 筆完整紀錄</span><span class="toolbar-hint">每個歸屬日保留一筆主要睡眠</span></div><button class="button button-primary" data-action="new-log">${icon("plus")} 補登紀錄</button></section>
    <section class="records-list">${sorted.length ? sorted.map((log) => renderLogCard(log, state.profile)).join("") : emptyState("還沒有紀錄", "完成第一筆睡眠打卡後，就會出現在這裡。", `<button class="button button-primary" data-action="start-sleep">我要睡了</button>`)}</section>
    <p class="page-footnote">跨午夜的睡眠會依上床時間歸屬到前一晚；修改或刪除不會影響其他日期。</p>`;
}

export function renderStatsPage(state, days = 7) {
  const stats = getPeriodAnalytics(state, days);
  const barMax = Math.max(540, ...stats.bars.map((bar) => bar.value ?? 0));
  const range = stats.range;
  return `<section class="stats-toolbar"><div class="range-tabs" role="group" aria-label="統計期間">${[7, 14, 30].map((value) => `<button class="range-tab ${days === value ? "selected" : ""}" data-action="stats-range" data-days="${value}" aria-pressed="${days === value}">近 ${value} 天</button>`).join("")}</div><span class="period-label">${escapeHtml(formatDate(stats.start))} – ${escapeHtml(formatDate(stats.end))} · 每日更新</span></section>
    <section class="stats-metrics"><article class="stats-metric"><span>平均在床時數</span><strong>${stats.averageDuration ? `${(stats.averageDuration / 60).toFixed(1)}<small> 小時</small>` : "—"}</strong><small>${stats.complete.length} 筆完整紀錄</small></article><article class="stats-metric"><span>平均上床時間</span><strong>${escapeHtml(stats.averageBed ?? "—")}</strong><small>依中午切點平均</small></article><article class="stats-metric"><span>熬夜次數</span><strong>${stats.lateNights}<small> 晚</small></strong><small>${stats.logs.length} 晚有上床紀錄</small></article></section>
    <section class="card-panel stats-chart-panel"><div class="section-heading"><div><p class="eyebrow">SLEEP DURATION</p><h3>每日在床時數</h3></div><span class="chart-unit">小時</span></div><div class="daily-chart" role="img" aria-label="每日平均在床時數圖表">${stats.bars.map((bar) => { const height = bar.value ? Math.max(8, Math.round((bar.value / barMax) * 100)) : 3; return `<div class="daily-column"><span class="daily-value">${bar.value ? (bar.value / 60).toFixed(1) : ""}</span><div class="daily-track"><span class="daily-fill ${bar.late ? "bar-late" : ""}" style="height:${height}%"></span></div><span class="daily-label">${escapeHtml(bar.label)}</span></div>`; }).join("")}</div><div class="chart-foot"><span><i class="legend-dot legend-sleep"></i>每日完整紀錄平均</span><span>${stats.complete.length} 筆完整資料</span></div></section>
    <section class="insight-grid"><article class="range-card"><div class="range-card-head"><div><p class="eyebrow">YOUR PERSONAL RANGE</p><h3>適合你的睡眠區間</h3></div><span class="status-pill ${range.ready ? "status-ready" : "status-wait"}">${range.ready ? "資料充足" : "累積中"}</span></div>${range.ready ? `<div class="range-values"><div><span>在床時數</span><strong>${escapeHtml(formatDuration(range.sleepMinutes[0]))}<i>—</i>${escapeHtml(formatDuration(range.sleepMinutes[1]))}</strong></div><div><span>上床時間</span><strong>${escapeHtml(formatMinutesAsClock(range.bedMinutes[0]))}<i>—</i>${escapeHtml(formatMinutesAsClock(range.bedMinutes[1]))}</strong></div></div><p class="range-caption">來自最近 14 筆中的 ${range.goodCount} 個精神「好」日 · 中間 50% 範圍</p>` : `<div class="range-empty"><span class="range-empty-icon">${icon("moon")}</span><div><strong>再記錄幾個早晨，就能看見個人區間</strong><p>目前 ${range.completeCount} / 14 筆完整紀錄 · 還需 ${range.requiredComplete} 筆；好日還需 ${range.requiredGood} 筆</p></div></div>`}</article>
      <article class="causes-card"><div class="section-heading"><div><p class="eyebrow">WHY I STAY UP</p><h3>熬夜原因</h3></div><span class="muted-small">近 ${days} 天</span></div>${stats.causes.length ? `<div class="cause-list">${stats.causes.slice(0, 5).map((item, index) => { const max = stats.causes[0].count || 1; return `<div class="cause-row"><span class="cause-name">${escapeHtml(item.name)}</span><span class="cause-track"><i class="cause-fill cause-color-${index % 4}" style="width:${Math.max(8, Math.round((item.count / max) * 100))}%"></i></span><strong>${item.count}<small> 次</small></strong></div>`; }).join("")}</div>` : emptyState("尚無原因資料", "晚睡時選擇原因後，這裡會整理分布。")}</article></section>
    <section class="week-insight card-panel"><div class="section-heading"><div><p class="eyebrow">WEEKDAY PATTERN</p><h3>星期分布與回顧</h3></div><span class="muted-small">週一至週日 · 缺漏日不計入平均</span></div><div class="weekday-grid">${weekdayBreakdown(state, days).map((item) => `<div class="weekday-item"><span>${item.label}</span><strong>${item.average ? `${(item.average / 60).toFixed(1)}<small>h</small>` : "—"}</strong><small>${item.count} 晚 · ${item.late} 熬夜</small></div>`).join("")}</div></section>`;
}

export function renderPlansPage(state, analytics = getDashboardAnalytics(state)) {
  const suggestions = getRuleSuggestions(state.tags);
  const activeExperiment = state.experiments.find((experiment) => experiment.status === "active");
  const currentPlan = state.plans.find((plan) => plan.id === activeExperiment?.planId);
  const adviceCards = state.plans.length ? state.plans.map((plan) => savedPlanCard(plan, state.tags)).join("") : "";
  return `<section class="plan-intro"><div><p class="eyebrow">GENTLE EXPERIMENTS</p><h2>不必一次改變全部，<br />先試一件做得到的事。</h2><p>把建議變成小實驗，看看它是否適合你的生活。</p></div><button class="button button-primary" data-action="generate-ai" ${state.aiGenerating ? "disabled" : ""}>${icon(state.aiGenerating ? "clock" : "spark")} ${state.aiGenerating ? "正在整理紀錄…" : "產生個人化建議"} <span class="button-note">模擬 AI</span></button></section>
    ${activeExperiment ? renderActiveExperiment(activeExperiment, currentPlan, state) : `<section class="experiment-empty card-panel"><div class="experiment-empty-mark">${icon("spark")}</div><div><p class="eyebrow">ONE EXPERIMENT AT A TIME</p><h3>目前沒有進行中的實驗</h3><p>選一個你願意嘗試的方案，預設追蹤 7 天，再與實驗前比較。</p></div><span class="soft-badge">${state.experiments.filter((item) => item.status === "completed").length} 次已完成</span></section>`}
    <section class="suggestion-section"><div class="section-heading"><div><p class="eyebrow">BASED ON YOUR REASONS</p><h3>從常見原因開始</h3></div><span class="muted-small">固定建議 · 無外部 API</span></div><div class="suggestion-grid">${suggestions.map((item) => suggestionCard(item, state.plans, state.tags)).join("")}</div></section>
    ${adviceCards ? `<section class="saved-plans-section"><div class="section-heading"><div><p class="eyebrow">YOUR SAVED IDEAS</p><h3>已儲存的建議</h3></div><span class="muted-small">保存在本機示範資料</span></div><div class="saved-plan-grid">${adviceCards}</div></section>` : ""}
    ${state.experiments.some((item) => item.status !== "active") ? `<section class="experiment-history"><div class="section-heading"><div><p class="eyebrow">PAST EXPERIMENTS</p><h3>實驗紀錄</h3></div></div>${state.experiments.filter((item) => item.status !== "active").map((item) => renderExperimentHistory(item)).join("")}</section>` : ""}
    <p class="page-footnote">建議僅供作息調整參考，不能取代醫療診斷。若失眠長期持續，請諮詢醫療專業人員。</p>`;
}

export function renderSettingsPage(state) {
  const isGoogleAccount = state.profile.authProvider === "google";
  const profile = state.profile;
  return `<section class="settings-grid"><article class="card-panel settings-panel"><div class="section-heading"><div><p class="eyebrow">YOUR RHYTHM</p><h3>作息設定</h3></div>${icon("settings", "section-icon")}</div><form data-form="settings" class="settings-form"><label class="field-label">目標上床時間<span>系統依這個時間判斷是否熬夜</span><input name="targetBedTime" type="time" required value="${escapeHtml(profile.targetBedTime)}" /></label><label class="field-label">熬夜判定門檻<span>比目標晚超過這段時間才標記熬夜</span><div class="input-with-unit"><input name="lateThresholdMinutes" type="number" min="0" max="360" step="5" value="${Number(profile.lateThresholdMinutes)}" required /><span>分鐘</span></div></label><label class="field-label">時區<span>日期歸屬與週統計依此時區</span><select name="timezone">${[["Asia/Taipei", "台北（UTC+8）"], ["Asia/Tokyo", "東京（UTC+9）"], ["UTC", "UTC"], ["America/Los_Angeles", "洛杉磯"]].map(([value, label]) => `<option value="${value}" ${profile.timezone === value ? "selected" : ""}>${label}</option>`).join("")}</select></label><div class="settings-inline"><div><strong>介面主題</strong><span>深色為預設，也可切換淺色</span></div><button type="button" class="theme-switch ${profile.theme === "light" ? "is-light" : ""}" data-action="toggle-theme" aria-label="切換介面主題"><i></i><span>${profile.theme === "light" ? "淺色" : "深色"}</span></button></div><button class="button button-primary" type="submit">儲存設定 ${icon("check")}</button></form></article>
      <article class="card-panel tag-settings-panel"><div class="section-heading"><div><p class="eyebrow">REASON TAGS</p><h3>晚睡原因標籤</h3></div><button class="button button-outline button-small" data-action="add-tag">${icon("plus")} 新增</button></div><p class="settings-copy">標籤可自訂、改名或停用。既有紀錄保留當時的標籤名稱。</p><div class="tag-settings-list">${state.tags.map((tag) => `<div class="tag-setting-row ${tag.isActive ? "" : "is-disabled"}"><span class="tag-color-dot"></span><span class="tag-setting-name">${escapeHtml(tag.name)}${tag.isDefault ? `<small>預設</small>` : ""}</span><button class="icon-button" data-action="rename-tag" data-id="${escapeHtml(tag.id)}" aria-label="編輯 ${escapeHtml(tag.name)}">${icon("edit")}</button><button class="text-button ${tag.isActive ? "" : "is-enabled"}" data-action="toggle-tag" data-id="${escapeHtml(tag.id)}">${tag.isActive ? "停用" : "啟用"}</button></div>`).join("")}</div></article>
      <article class="card-panel account-settings-panel"><div class="section-heading"><div><p class="eyebrow">${isGoogleAccount ? "GOOGLE ACCOUNT" : "DEMO ACCOUNT"}</p><h3>帳號與資料</h3></div><span class="status-pill status-demo">${isGoogleAccount ? "Google 登入" : "本機示範"}</span></div><div class="account-detail"><span class="account-avatar large">${state.profile.photoURL ? `<img src="${escapeHtml(state.profile.photoURL)}" alt="" referrerpolicy="no-referrer" />` : escapeHtml(state.profile.displayName.slice(0, 1))}</span><div><strong>${escapeHtml(state.profile.displayName)}</strong><span>${escapeHtml(state.profile.email || "資料只保存在這個瀏覽器")}</span></div></div><div class="account-actions"><button class="button button-outline" data-action="reset-demo">重設本機資料</button><button class="button button-danger-quiet" data-action="sign-out">${isGoogleAccount ? "登出 Google 帳號" : "登出示範帳號"}</button></div><p class="settings-copy">Firebase Authentication 管理登入狀態；睡眠紀錄與設定仍保存在目前瀏覽器，尚未同步至雲端。</p></article>
    </section>`;
}

export function pageMeta(route) {
  return ({
    home: { kicker: "A LITTLE BETTER, AT YOUR PACE", title: "首頁", subtitle: "先照顧今晚，再慢慢認識自己的節奏。" },
    records: { kicker: "YOUR DAILY NOTES", title: "睡眠紀錄", subtitle: "每一筆記錄，都是看見習慣的線索。" },
    stats: { kicker: "SLEEP, UNDERSTOOD", title: "睡眠統計", subtitle: "用自己的紀錄，找到更適合的作息方向。" },
    plans: { kicker: "TRY, NOTICE, ADJUST", title: "建議與實驗", subtitle: "選一件做得到的事，看看它帶來什麼變化。" },
    settings: { kicker: "MAKE IT YOURS", title: "設定", subtitle: "調整目標、門檻與使用偏好。" },
  })[route] ?? { kicker: "SLEEP, WITH INTENTION", title: "首頁", subtitle: "" };
}

function navLink(item, route, mobile) {
  return `<button class="nav-link ${route === item.id ? "active" : ""} ${mobile ? "mobile-nav-link" : ""}" data-route="${item.id}" aria-current="${route === item.id ? "page" : "false"}">${icon(item.icon)}<span>${item.label}</span>${!mobile && route === item.id ? `<i class="nav-active-mark"></i>` : ""}</button>`;
}

function suggestionCard(item, savedPlans, tags) {
  const saved = savedPlans.some((plan) => plan.reasonTagIds?.includes(item.tagId) && plan.source === "rule");
  return `<article class="suggestion-card"><div class="suggestion-top"><span class="reason-chip">${escapeHtml(item.tagName)}</span><span class="suggestion-source">對照建議</span></div><p>${escapeHtml(item.content)}</p><div class="suggestion-actions"><button class="text-link" data-action="edit-suggestion" data-tag-id="${escapeHtml(item.tagId)}">編輯文字</button><button class="button button-outline button-small" data-action="save-rule-plan" data-tag-id="${escapeHtml(item.tagId)}" ${saved ? "disabled" : ""}>${saved ? `${icon("check")} 已儲存` : `${icon("plus")} 儲存方案`}</button><button class="button button-soft button-small" data-action="start-suggestion-experiment" data-tag-id="${escapeHtml(item.tagId)}">開始實驗</button></div></article>`;
}

function savedPlanCard(plan, tags) {
  const label = (plan.reasonTagIds ?? []).map((id) => tags.find((tag) => tag.id === id)?.name).filter(Boolean).join("、");
  return `<article class="saved-plan-card"><div class="saved-plan-top"><span class="status-pill ${plan.source === "ai" ? "status-ai" : "status-ready"}">${plan.source === "ai" ? "模擬 AI" : plan.source === "custom" ? "自訂" : "對照建議"}</span><div class="record-actions"><button class="icon-button" data-action="edit-plan" data-id="${escapeHtml(plan.id)}" aria-label="編輯方案">${icon("edit")}</button><button class="icon-button danger-quiet" data-action="delete-plan" data-id="${escapeHtml(plan.id)}" aria-label="刪除方案">${icon("trash")}</button></div></div><h4>${escapeHtml(plan.title)}</h4><p>${escapeHtml(plan.content)}</p>${label ? `<span class="reason-chip">${escapeHtml(label)}</span>` : ""}<div class="saved-plan-actions"><button class="button button-outline button-small" data-action="start-plan-experiment" data-id="${escapeHtml(plan.id)}">以此方案開始實驗</button></div></article>`;
}

function renderActiveExperiment(experiment, plan, state) {
  const today = dateKeyInTimeZone(new Date(), state.profile.timezone);
  const start = new Date(`${experiment.startDate}T00:00:00Z`);
  const todayDate = new Date(`${today}T00:00:00Z`);
  const elapsed = Math.max(0, Math.min(experiment.durationDays, Math.floor((todayDate - start) / 86400000) + 1));
  const completionDate = addDays(experiment.startDate, experiment.durationDays);
  const canFinish = today >= completionDate;
  const daysRemaining = Math.max(0, Math.ceil((new Date(`${completionDate}T00:00:00Z`) - todayDate) / 86400000));
  const percent = Math.round((elapsed / experiment.durationDays) * 100);
  return `<section class="active-experiment card-panel"><div class="active-exp-top"><span class="status-pill status-active"><i></i> 進行中</span><span class="muted-small">${experiment.durationDays} 天實驗</span></div><div class="active-exp-body"><div><p class="eyebrow">ONE SMALL CHANGE</p><h3>${escapeHtml(experiment.title)}</h3><p>${escapeHtml(plan?.content ?? "依照選定方案進行作息調整。")}</p></div><div class="progress-ring" style="--progress:${percent}%"><div><strong>${elapsed}<small>/${experiment.durationDays}</small></strong><span>天</span></div></div></div><div class="experiment-progress"><div><span>實驗進度</span><strong>${percent}%</strong></div><div class="progress-track"><i style="width:${percent}%"></i></div></div><div class="active-exp-actions"><button class="button button-primary" data-action="finish-experiment" data-id="${escapeHtml(experiment.id)}" ${canFinish ? "" : "disabled"}>${canFinish ? "結束並查看比較" : `還需 ${daysRemaining} 天完成`} ${icon(canFinish ? "arrow" : "clock")}</button><button class="button button-outline" data-action="cancel-experiment" data-id="${escapeHtml(experiment.id)}">取消實驗</button></div><p class="experiment-caption">開始 ${escapeHtml(formatDate(experiment.startDate))} · 將與實驗前 ${experiment.durationDays} 天比較</p></section>`;
}

function renderExperimentHistory(experiment) {
  const report = experiment.report;
  const title = experiment.status === "completed" ? "已完成" : "已取消";
  const rows = report?.enough ? report.indicators.map((item) => { const unit = item.id === "targetDeviation" ? " 分鐘" : ""; return `<div class="comparison-row"><span>${escapeHtml(item.label)}</span><strong>${item.before}${unit} → ${item.after}${unit}</strong><small class="result-${item.status}">${({ better: "改善", worse: "退步", same: "持平" })[item.status]}</small></div>`; }).join("") : `<p class="muted-small">資料不足，未完成前後比較。</p>`;
  return `<article class="history-card"><div class="history-head"><strong>${escapeHtml(experiment.title)}</strong><span class="status-pill ${experiment.status === "completed" ? "status-ready" : "status-wait"}">${title}</span></div><p>${experiment.durationDays} 天 · ${escapeHtml(formatDate(experiment.startDate))}</p>${rows}${report?.enough ? `<div class="experiment-verdict ${report.improved ? "verdict-better" : ""}">${report.improved ? "至少一項指標改善" : "尚未觀察到改善"}${report.worsened ? "，另有指標退步，請一併查看" : ""}</div>` : ""}</article>`;
}

function weekdayBreakdown(state, days) {
  const today = dateKeyInTimeZone(new Date(), state.profile.timezone);
  const start = addDays(today, 1 - days);
  const cutoff = addDays(today, 1);
  const period = state.logs.filter((log) => log.sleepDate >= start && log.sleepDate < cutoff && durationMinutes(log) !== null);
  return ["一", "二", "三", "四", "五", "六", "日"].map((label, dayIndex) => {
    const rows = period.filter((log) => (new Date(`${log.sleepDate}T12:00:00Z`).getUTCDay() + 6) % 7 === dayIndex);
    const average = rows.length ? Math.round(rows.reduce((sum, log) => sum + durationMinutes(log), 0) / rows.length) : null;
    return { label, average, count: rows.length, late: rows.filter((log) => isLate(log, state.profile.timezone)).length };
  });
}
