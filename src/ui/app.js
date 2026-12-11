import { dateKeyInTimeZone, dateTimeInTimeZone, durationMinutes, formatClock, formatDate, formatDuration, isLate, lateMinutes, localInputValue, sleepDateForBedtime, sleepRange, weekStats, experimentMetrics } from "../domain/sleep.js";
import { createFirebaseRepository } from "../data/firebase-repository.js";
import { firebaseAuthErrorMessage, observeGoogleAuth, signInWithGoogle, signOutGoogle } from "../services/firebase-auth.js";
import { firestoreErrorMessage } from "../services/firestore.js";
import { generateMockAdvice, getRuleSuggestionForTag } from "../services/advice.js";
import { renderLoginPage, renderPage, renderShell } from "./pages.js";
import { escapeHtml, icon } from "./components.js";

const repository = createFirebaseRepository();
const appRoot = document.querySelector("#app");
const modalRoot = document.querySelector("#modal-root");
const toastRoot = document.querySelector("#toast-root");

const ui = { statsDays: 7 };
let state = await repository.getState();
let route = readRoute();
let toastTimer;
let modalSubmit = null;

function readRoute() {
  const routeFromHash = window.location.hash.replace(/^#\/?/, "");
  return ["home", "records", "stats", "plans", "settings"].includes(routeFromHash) ? routeFromHash : "login";
}

function render() {
  if (!state.profile.signedIn) route = "login";
  else if (route === "login") route = "home";
  document.body.dataset.theme = state.profile.theme;
  if (!state.profile.signedIn) {
    appRoot.innerHTML = renderLoginPage();
    return;
  }
  appRoot.innerHTML = renderShell(state, route, renderPage(state, route, ui));
}

async function refresh() {
  state = await repository.getState();
  render();
}

function navigate(nextRoute) {
  if (!state.profile.signedIn && nextRoute !== "login") return;
  route = nextRoute;
  const hash = nextRoute === "login" ? "#login" : `#${nextRoute}`;
  if (window.location.hash !== hash) window.location.hash = hash;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openModal({ title, body, submitLabel = "儲存", onSubmit = null, tone = "" }) {
  modalSubmit = onSubmit;
  const formOpen = Boolean(submitLabel);
  modalRoot.innerHTML = `<dialog class="app-dialog" open aria-labelledby="dialog-title"><div class="dialog-scrim" data-action="close-modal"></div><section class="dialog-panel ${tone}" role="dialog" aria-modal="true"><div class="dialog-heading"><div><p class="eyebrow">${state.profile.signedIn ? "SLEEP, WITH INTENTION" : "熬啥"}</p><h2 id="dialog-title">${escapeHtml(title)}</h2></div><button class="icon-button" type="button" data-action="close-modal" aria-label="關閉">${icon("close")}</button></div>${formOpen ? `<form data-form="modal" class="dialog-form">${body}<div class="dialog-actions"><button class="button button-outline" type="button" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${escapeHtml(submitLabel)} ${icon("arrow")}</button></div></form>` : `<div class="dialog-body">${body}</div>`}</section></dialog>`;
  modalRoot.querySelector("dialog")?.focus();
  modalRoot.querySelector("input,button,select")?.focus();
}

function closeModal() {
  modalRoot.innerHTML = "";
  modalSubmit = null;
}

function showToast(message, kind = "success") {
  clearTimeout(toastTimer);
  toastRoot.innerHTML = `<div class="toast toast-${kind}">${icon(kind === "error" ? "close" : "check")}<span>${escapeHtml(message)}</span></div>`;
  toastTimer = setTimeout(() => { toastRoot.innerHTML = ""; }, 3200);
}

repository.subscribe((nextState, error) => {
  if (error) {
    showToast(firestoreErrorMessage(error), "error");
    return;
  }
  if (!nextState) return;
  state = nextState;
  render();
});

function openWakeDialog(log) {
  const now = new Date();
  const bed = new Date(log.bedAt);
  const simulatedNow = now.getTime() - bed.getTime() >= 60 * 1000 ? now : new Date(bed.getTime() + 8 * 60 * 60 * 1000);
  const late = isLate(log, state.profile.timezone);
  const activeTags = state.tags.filter((tag) => tag.isActive);
  openModal({
    title: "起床回饋",
    submitLabel: "完成今天紀錄",
    body: `<div class="wake-summary"><div class="wake-summary-icon">${icon("sunrise")}</div><div><span>上床時間</span><strong>${escapeHtml(formatClock(log.bedAt, state.profile.timezone))}</strong></div><div><span>晚睡狀態</span><strong class="${late ? "text-late" : "text-good"}">${late ? `晚了 ${Math.max(0, lateMinutes(log, state.profile.timezone) - Number(log.lateThresholdMinutesSnapshot))} 分鐘` : "接近目標"}</strong></div></div><fieldset class="choice-fieldset"><legend>現在的你，感覺如何？<small>選最接近今天早晨的狀態</small></legend><div class="mood-choices">${[["good", "好", "精神不錯", "☀"], ["normal", "普通", "還可以", "◐"], ["poor", "差", "有點累", "☁"]].map(([value, label, sub, glyph]) => `<label class="mood-option ${value === "good" ? "" : ""}"><input type="radio" name="mood" value="${value}" required /><span class="mood-option-card"><b>${glyph}</b><strong>${label}</strong><small>${sub}</small></span></label>`).join("")}</div></fieldset>${late ? `<fieldset class="choice-fieldset reason-fieldset"><legend>昨晚熬夜的原因 <small>可複選，也可以略過</small></legend><div class="tag-choices">${activeTags.map((tag) => `<label class="choice-chip"><input type="checkbox" name="reasonTagIds" value="${escapeHtml(tag.id)}" /><span>${escapeHtml(tag.name)}</span></label>`).join("")}</div></fieldset>` : `<p class="gentle-inline">${icon("check")} 謝謝你完成紀錄，持續記下來就能看見自己的節奏。</p>`}<div class="time-note">${icon("clock")} 預設起床時間：${escapeHtml(formatClock(simulatedNow, state.profile.timezone))}（可在稍後的紀錄編輯中調整）</div><input type="hidden" name="sleepDate" value="${escapeHtml(log.sleepDate)}" /><input type="hidden" name="wakeAt" value="${escapeHtml(simulatedNow.toISOString())}" />`,
    onSubmit: async (formData) => {
      await repository.completeSleep({ sleepDate: formData.get("sleepDate"), wakeAt: formData.get("wakeAt"), mood: formData.get("mood"), reasonTagIds: formData.getAll("reasonTagIds") });
      closeModal();
      await refresh();
      showToast("起床回饋已記下，謝謝你照顧自己。");
    },
  });
}

function openLogEditor(log = null) {
  const profile = state.profile;
  const today = dateKeyInTimeZone(new Date(), profile.timezone);
  const bedValue = log?.bedAt ? localInputValue(log.bedAt, profile.timezone) : `${today}T23:30`;
  const wakeValue = log?.wakeAt ? localInputValue(log.wakeAt, profile.timezone) : "";
  const [bedDate, bedTime] = bedValue.split("T");
  const [wakeDate, wakeTime] = wakeValue ? wakeValue.split("T") : ["", ""];
  const selected = new Set(log?.reasonTagIds ?? []);
  const deletedTags = [...selected]
    .filter((id) => !state.tags.some((tag) => tag.id === id))
    .map((id) => {
      const index = log.reasonTagIds.indexOf(id);
      return { id, name: log.reasonNamesSnapshot?.[index] ?? "已刪除原因", isActive: false, isDeleted: true };
    });
  const tags = [...state.tags.filter((tag) => tag.isActive || selected.has(tag.id)), ...deletedTags];
  const title = log ? "編輯睡眠紀錄" : "補登睡眠紀錄";
  openModal({
    title,
    submitLabel: log ? "儲存修改" : "新增紀錄",
  body: `<p class="modal-intro">記錄上床與起床時間，系統會自動處理跨午夜與歸屬日期。</p><div class="form-grid"><label class="field-label">上床日期<input name="bedDate" type="date" value="${escapeHtml(bedDate)}" required /></label><label class="field-label">上床時間<input name="bedTime" type="time" value="${escapeHtml(bedTime)}" required /></label><label class="field-label">起床日期<span>尚未起床可留空</span><input name="wakeDate" type="date" value="${escapeHtml(wakeDate)}" /></label><label class="field-label">起床時間<input name="wakeTime" type="time" value="${escapeHtml(wakeTime)}" /></label></div><fieldset class="choice-fieldset"><legend>起床精神狀況</legend><div class="inline-mood-choices">${[["good", "好"], ["normal", "普通"], ["poor", "差"]].map(([value, label]) => `<label><input type="radio" name="mood" value="${value}" ${log?.mood === value ? "checked" : ""} /><span>${label}</span></label>`).join("")}</div></fieldset><fieldset class="choice-fieldset"><legend>晚睡原因 <small>可複選</small></legend><div class="tag-choices">${tags.map((tag) => `<label class="choice-chip"><input type="checkbox" name="reasonTagIds" value="${escapeHtml(tag.id)}" ${selected.has(tag.id) ? "checked" : ""} ${tag.isDeleted ? "disabled" : ""} /><span>${escapeHtml(tag.name)}${tag.isDeleted ? " · 已刪除，保留於紀錄" : tag.isActive ? "" : " · 已停用"}</span></label>`).join("")}</div></fieldset><input type="hidden" name="targetBedTimeSnapshot" value="${escapeHtml(log?.targetBedTimeSnapshot ?? profile.targetBedTime)}" /><input type="hidden" name="lateThresholdMinutesSnapshot" value="${Number(log?.lateThresholdMinutesSnapshot ?? profile.lateThresholdMinutes)}" /><input type="hidden" name="isBackfilled" value="${log ? String(Boolean(log.isBackfilled)) : "true"}" />`,
    onSubmit: async (formData) => {
      const wakeDateValue = formData.get("wakeDate");
      const wakeTimeValue = formData.get("wakeTime");
      if (Boolean(wakeDateValue) !== Boolean(wakeTimeValue)) throw new Error("請同時填寫起床日期與時間，或兩者都留空。");
      if (wakeTimeValue && !formData.get("mood")) throw new Error("完成的睡眠紀錄需要選擇起床精神狀況。");
      await repository.saveSleepLog({
        bedDate: formData.get("bedDate"),
        bedTime: formData.get("bedTime"),
        wakeDate: wakeDateValue,
        wakeTime: wakeTimeValue,
        mood: formData.get("mood"),
        reasonTagIds: formData.getAll("reasonTagIds"),
        targetBedTimeSnapshot: formData.get("targetBedTimeSnapshot"),
        lateThresholdMinutesSnapshot: Number(formData.get("lateThresholdMinutesSnapshot")),
        isBackfilled: true,
      }, log?.sleepDate ?? null);
      closeModal();
      await refresh();
      showToast(log ? "睡眠紀錄已更新。" : "補登紀錄已新增。");
    },
  });
}

function openPlanEditor(plan = null, suggestion = null) {
  const planData = plan ?? suggestion;
  const title = plan ? "編輯改善方案" : "編輯改善建議";
  openModal({
    title,
    submitLabel: plan ? "儲存修改" : "儲存為方案",
    body: `<label class="field-label">方案名稱<input name="title" maxlength="60" value="${escapeHtml(planData?.title ?? `${planData?.tagName ?? "作息"}調整`)}" required /></label><label class="field-label">行動內容<textarea name="content" rows="4" maxlength="600" required>${escapeHtml(planData?.content ?? "")}</textarea><span>可把建議改成自己願意嘗試的做法。</span></label><input type="hidden" name="source" value="${escapeHtml(planData?.source ?? "custom")}" /><input type="hidden" name="reasonTagIds" value="${escapeHtml((planData?.reasonTagIds ?? (planData?.tagId ? [planData.tagId] : [])).join(","))}" /><input type="hidden" name="id" value="${escapeHtml(plan?.id ?? "")}" />`,
    onSubmit: async (formData) => {
      const tagIds = String(formData.get("reasonTagIds") ?? "").split(",").filter(Boolean);
      await repository.savePlan({ id: formData.get("id") || undefined, title: formData.get("title").trim(), content: formData.get("content").trim(), source: formData.get("source"), reasonTagIds: tagIds });
      closeModal();
      await refresh();
      showToast("改善方案已儲存。");
    },
  });
}

function openExperimentDialog(plan) {
  const today = dateKeyInTimeZone(new Date(), state.profile.timezone);
  openModal({
    title: "開始方案實驗",
    submitLabel: "開始 7 天實驗",
    body: `<div class="selected-plan-preview"><span class="eyebrow">準備試試看</span><strong>${escapeHtml(plan.title)}</strong><p>${escapeHtml(plan.content)}</p></div><label class="field-label">實驗開始日<input type="date" name="startDate" value="${today}" required /></label><label class="field-label">實驗天數<input type="number" name="durationDays" value="7" min="1" max="60" required /><span>預設 7 天，可自訂 1 至 60 天</span></label><input type="hidden" name="planId" value="${escapeHtml(plan.id)}" /><input type="hidden" name="title" value="${escapeHtml(plan.title)}" />`,
    onSubmit: async (formData) => {
      await repository.startExperiment({ planId: formData.get("planId"), title: formData.get("title"), startDate: formData.get("startDate"), durationDays: Number(formData.get("durationDays")) });
      closeModal();
      await refresh();
      showToast("實驗開始了。完成後可查看三項指標變化。");
    },
  });
}

document.addEventListener("click", async (event) => {
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    event.preventDefault();
    navigate(routeButton.dataset.route);
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const { action } = actionButton.dataset;
  try {
    switch (action) {
      case "google-login": {
        actionButton.disabled = true;
        const result = await signInWithGoogle();
        state = await repository.signInGoogle(result.user);
        route = "home";
        window.location.hash = "#home";
        render();
        showToast(`歡迎回來，${state.profile.displayName}。`);
        break;
      }
      case "sign-out": {
        await signOutGoogle();
        showToast("已登出 Google 帳號。");
        break;
      }
      case "account-menu":
        navigate("settings");
        break;
      case "start-sleep": {
        try {
          const log = await repository.startSleep(new Date().toISOString());
          await refresh();
          showToast(`上床時間 ${formatClock(log.bedAt, state.profile.timezone)} 已記下。`);
        } catch (error) {
          if (error.code !== "DUPLICATE_SLEEP_DATE") throw error;
          state = await repository.getState();
          render();
          const existing = state.logs.find((log) => log.sleepDate === error.sleepDate);
          if (!existing) throw error;
          openLogEditor(existing);
          showToast("這個歸屬日已有紀錄，已為你開啟編輯。");
        }
        break;
      }
      case "wake-open": {
        const pending = state.logs.find((log) => !log.wakeAt);
        if (pending) openWakeDialog(pending);
        break;
      }
      case "new-log":
        openLogEditor();
        break;
      case "edit-log": {
        const log = state.logs.find((item) => item.sleepDate === actionButton.dataset.date);
        if (log) openLogEditor(log);
        break;
      }
      case "delete-log":
        openModal({ title: "刪除這筆紀錄？", submitLabel: "確認刪除", tone: "dialog-danger", body: `<p class="modal-intro">${escapeHtml(actionButton.dataset.date)} 的睡眠紀錄將從帳號雲端資料中移除，所有已登入裝置都會同步。這個動作無法復原。</p>`, onSubmit: async () => { await repository.deleteSleepLog(actionButton.dataset.date); closeModal(); await refresh(); showToast("睡眠紀錄已刪除。"); } });
        break;
      case "stats-range":
        ui.statsDays = Number(actionButton.dataset.days);
        render();
        break;
      case "toggle-theme":
        state = await repository.updateProfile({ theme: state.profile.theme === "dark" ? "light" : "dark" });
        await refresh();
        break;
      case "save-rule-plan": {
        const tag = state.tags.find((item) => item.id === actionButton.dataset.tagId);
        const suggestion = getRuleSuggestionForTag(tag);
        await repository.savePlan({ title: `${tag.name}調整`, content: suggestion.content, source: "rule", reasonTagIds: [tag.id] });
        await refresh();
        showToast("建議已儲存為方案。");
        break;
      }
      case "edit-suggestion": {
        const tag = state.tags.find((item) => item.id === actionButton.dataset.tagId);
        const suggestion = getRuleSuggestionForTag(tag);
        openPlanEditor(null, { ...suggestion, tagName: tag.name, title: `${tag.name}調整`, reasonTagIds: [tag.id] });
        break;
      }
      case "generate-ai":
        state.aiGenerating = true;
        render();
        try {
          const analytics = (await import("../services/analytics.js")).getDashboardAnalytics(state);
          const suggestion = await generateMockAdvice({ stats: analytics.week, tags: state.tags, logs: state.logs });
          await repository.savePlan(suggestion);
          state = await repository.getState();
          state.aiGenerating = false;
          render();
          showToast("模擬 AI 建議已產生並儲存。尚未呼叫外部服務。");
        } catch (error) {
          state.aiGenerating = false;
          render();
          throw error;
        }
        break;
      case "edit-plan": {
        const plan = state.plans.find((item) => item.id === actionButton.dataset.id);
        if (plan) openPlanEditor(plan);
        break;
      }
      case "delete-plan":
        openModal({ title: "刪除已儲存方案？", submitLabel: "刪除方案", body: `<p class="modal-intro">刪除後不影響既有實驗紀錄。</p>`, onSubmit: async () => { await repository.deletePlan(actionButton.dataset.id); closeModal(); await refresh(); showToast("方案已刪除。"); } });
        break;
      case "start-plan-experiment": {
        const plan = state.plans.find((item) => item.id === actionButton.dataset.id);
        if (plan) openExperimentDialog(plan);
        break;
      }
      case "start-suggestion-experiment": {
        if (state.experiments.some((item) => item.status === "active")) throw new Error("一次只能進行一個方案實驗，請先完成或取消目前的實驗。");
        const tag = state.tags.find((item) => item.id === actionButton.dataset.tagId);
        const rule = getRuleSuggestionForTag(tag);
        const plan = await repository.savePlan({ title: `${tag.name}調整`, content: rule.content, source: "rule", reasonTagIds: [tag.id] });
        state = await repository.getState();
        openExperimentDialog(plan);
        break;
      }
      case "finish-experiment": {
        const experiment = state.experiments.find((item) => item.id === actionButton.dataset.id);
        if (!experiment) break;
        const report = experimentMetrics(state.logs, experiment.startDate, experiment.durationDays, state.profile.timezone);
        await repository.finishExperiment(experiment.id, "completed", report);
        await refresh();
        showToast(report.enough ? (report.improved ? "至少一項實驗指標有改善。" : "比較已完成，請查看各項指標。") : "資料不足，已保留實驗結果狀態。");
        break;
      }
      case "cancel-experiment":
        await repository.finishExperiment(actionButton.dataset.id, "cancelled");
        await refresh();
        showToast("實驗已取消，紀錄仍保留。");
        break;
      case "add-tag":
        openModal({ title: "新增晚睡原因", submitLabel: "新增標籤", body: `<label class="field-label">標籤名稱<input name="name" maxlength="24" placeholder="例如：通勤太晚" required /></label>`, onSubmit: async (formData) => { await repository.addTag(formData.get("name")); closeModal(); await refresh(); showToast("標籤已新增。"); } });
        break;
      case "rename-tag": {
        const tag = state.tags.find((item) => item.id === actionButton.dataset.id);
        openModal({ title: "編輯原因標籤", submitLabel: "儲存名稱", body: `<label class="field-label">標籤名稱<input name="name" maxlength="24" value="${escapeHtml(tag?.name ?? "")}" required /></label>`, onSubmit: async (formData) => { await repository.updateTag(tag.id, { name: formData.get("name") }); closeModal(); await refresh(); showToast("標籤已更新；舊紀錄保留原名稱。"); } });
        break;
      }
      case "delete-tag": {
        const tag = state.tags.find((item) => item.id === actionButton.dataset.id);
        openModal({
          title: "刪除晚睡原因？",
          submitLabel: "刪除標籤",
          tone: "dialog-danger",
          body: `<p class="modal-intro">「${escapeHtml(tag.name)}」將從設定和新紀錄選項中移除。既有睡眠紀錄與已儲存方案會保留當時的原因名稱。</p>`,
          onSubmit: async () => {
            await repository.deleteTag(tag.id);
            closeModal();
            await refresh();
            showToast("標籤已刪除；既有紀錄保留原因名稱。");
          },
        });
        break;
      }
      case "reset-account-data":
        openModal({ title: "重設帳號資料？", submitLabel: "清除並重設", tone: "dialog-danger", body: `<p class="modal-intro">此帳號的睡眠紀錄、方案與設定會從 Firestore 和目前瀏覽器中清除，所有已登入裝置都會同步。Google 帳號仍保持登入。</p>`, onSubmit: async () => { state = await repository.resetAccountData(); closeModal(); route = "home"; window.location.hash = "#home"; render(); showToast("帳號資料已重設。"); } });
        break;
      case "close-modal":
        closeModal();
        break;
      default:
        break;
    }
  } catch (error) {
    const googleButton = appRoot.querySelector('[data-action="google-login"]');
    if (googleButton) googleButton.disabled = false;
    showToast(error?.code?.startsWith("auth/") ? firebaseAuthErrorMessage(error) : (error.message || "操作未完成，請再試一次。"), "error");
  }
});

document.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const type = form.dataset.form;
  const data = new FormData(form);
  try {
    if (type === "settings") {
      const threshold = Number(data.get("lateThresholdMinutes"));
      if (!Number.isInteger(threshold) || threshold < 0 || threshold > 360) throw new Error("熬夜門檻需介於 0 至 360 分鐘。");
      await repository.updateProfile({ targetBedTime: data.get("targetBedTime"), lateThresholdMinutes: threshold, timezone: data.get("timezone") });
      await refresh();
      showToast("作息設定已儲存；新設定不會改寫過去紀錄。");
      return;
    }
    if (type === "modal" && modalSubmit) {
      const submitButton = form.querySelector('[type="submit"]');
      submitButton.disabled = true;
      await modalSubmit(data);
    }
  } catch (error) {
    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = false;
    showToast(error.message || "資料無法儲存，請檢查後重試。", "error");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalRoot.innerHTML) closeModal();
});

window.addEventListener("hashchange", () => {
  route = readRoute();
  render();
});

if (state.profile.authProvider === "google") state.profile.signedIn = false;
else if (state.profile.signedIn) state = await repository.signOut();
render();
observeGoogleAuth(async (user) => {
  try {
    if (user) {
      state = await repository.signInGoogle(user);
      if (route === "login") route = "home";
    } else if (state.profile.authProvider === "google") {
      state = await repository.signOut();
      route = "login";
    }
    render();
  } catch (error) {
    showToast(error.message || "無法讀取登入狀態，請重新整理頁面。", "error");
  }
});
