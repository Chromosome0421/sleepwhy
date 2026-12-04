import { formatDate, formatDuration, formatClock, durationMinutes, isLate } from "../domain/sleep.js";

const ICONS = {
  moon: '<path d="M20.3 14.2A8.6 8.6 0 0 1 9.8 3.7 8.7 8.7 0 1 0 20.3 14.2Z"/><path d="M16 3v4M14 5h4"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  records: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  stats: '<path d="M4 19V5M4 19h17"/><rect x="7" y="12" width="3" height="5" rx="1"/><rect x="13" y="8" width="3" height="9" rx="1"/><rect x="19" y="4" width="2" height="13" rx="1"/>',
  spark: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 15 1 2.5 2 1-2 1L19 22l-1-2.5-2-1 2-1 1-2.5Z"/>',
  settings: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 15 .1.1 1.3 1-1.3 2.3-1.6-.6a8 8 0 0 1-1.6.9l-.3 1.7h-2.7l-.3-1.7a8 8 0 0 1-1.6-.9l-1.6.6-1.3-2.3 1.3-1a8 8 0 0 1 0-1.9l-1.3-1 1.3-2.3 1.6.6a8 8 0 0 1 1.6-.9l.3-1.7h2.7l.3 1.7a8 8 0 0 1 1.6.9l1.6-.6 1.3 2.3-1.3 1a8 8 0 0 1-.1 1.9Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m4 16.5-.8 4.3 4.3-.8L19.7 7.8a2.1 2.1 0 0 0-3-3L4 16.5Z"/><path d="m14.7 6.8 2.9 2.9"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sunrise: '<path d="M3 18h18M5 15a7 7 0 0 1 14 0M12 2v4M4.9 7l2.1 2M19.1 7l-2.1 2M3 22h18"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
};

export function icon(name, className = "") {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ICONS.spark}</svg>`;
}

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export function moodLabel(mood) {
  return ({ good: "好", normal: "普通", poor: "差" })[mood] ?? "未填";
}

export function moodClass(mood) {
  return ({ good: "mood-good", normal: "mood-normal", poor: "mood-poor" })[mood] ?? "mood-empty";
}

export function renderLogCard(log, profile, compact = false) {
  const late = isLate(log, profile.timezone);
  const timeRange = `${formatClock(log.bedAt, profile.timezone)}–${formatClock(log.wakeAt, profile.timezone)}`;
  return `<article class="record-card ${compact ? "record-card-compact" : ""}">
    <div class="record-date-mark ${late ? "is-late" : ""}">${late ? icon("moon") : icon("sunrise")}</div>
    <div class="record-main">
      <div class="record-heading"><strong>${escapeHtml(formatDate(log.sleepDate, { weekday: true }))}</strong><span class="record-state">${log.wakeAt ? "已完成" : "待完成"}</span></div>
      <div class="record-times">${escapeHtml(timeRange)}</div>
      ${compact ? "" : `<div class="record-tags">${(log.reasonNamesSnapshot ?? []).map((tag) => `<span class="tag-pill">${escapeHtml(tag)}</span>`).join("")}</div>`}
    </div>
    <div class="record-meta"><strong>${formatDuration(durationMinutes(log))}</strong><span class="status-pill ${late ? "status-late" : "status-on-time"}">${late ? "熬夜" : "接近目標"}</span></div>
    ${compact ? "" : `<div class="record-mood ${moodClass(log.mood)}">${escapeHtml(moodLabel(log.mood))}</div>
      <div class="record-actions"><button class="icon-button" type="button" data-action="edit-log" data-date="${escapeHtml(log.sleepDate)}" aria-label="編輯 ${escapeHtml(log.sleepDate)} 紀錄">${icon("edit")}</button><button class="icon-button danger-quiet" type="button" data-action="delete-log" data-date="${escapeHtml(log.sleepDate)}" aria-label="刪除 ${escapeHtml(log.sleepDate)} 紀錄">${icon("trash")}</button></div>`}
  </article>`;
}

export function emptyState(title, description, action = "") {
  return `<div class="empty-state"><div class="empty-icon">${icon("moon")}</div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(description)}</p>${action}</div>`;
}

export function dateLabel(dateKey, timeZone) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", weekday: "short", timeZone }).format(date);
}
