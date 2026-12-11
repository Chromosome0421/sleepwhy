import { addDays, DEFAULT_TAGS, dateKeyInTimeZone, dateTimeInTimeZone, sleepDateForBedtime } from "../domain/sleep.js";

export const STORAGE_KEY = "a-what-demo-state-v1";

const DEFAULT_PROFILE = {
  displayName: "Google 使用者",
  targetBedTime: "23:30",
  lateThresholdMinutes: 60,
  timezone: "Asia/Taipei",
  theme: "dark",
  signedIn: false,
};

export function createMockRepository(storage = getBrowserStorage(), options = {}) {
  let memoryValue = null;
  let activeStorageKey = STORAGE_KEY;
  let activeUid = null;
  let cloudUnsubscribe = null;
  let signInPromise = null;
  const listeners = new Set();
  const safeStorage = storage ?? {
    getItem: () => memoryValue,
    setItem: (_key, value) => { memoryValue = value; },
    removeItem: () => { memoryValue = null; },
  };
  const delay = options.delay ?? 30;

  const read = () => {
    try {
      const raw = safeStorage.getItem(activeStorageKey);
      return raw ? JSON.parse(raw) : createInitialState(options.now ?? new Date());
    } catch {
      return createInitialState(options.now ?? new Date());
    }
  };
  const write = async (state, syncCloud = true) => {
    safeStorage.setItem(activeStorageKey, JSON.stringify(state));
    if (syncCloud && activeUid && options.saveAccount) await options.saveAccount(activeUid, state);
    return state;
  };
  const wait = () => new Promise((resolve) => setTimeout(resolve, delay));

  return {
    async getState() {
      await wait();
      let state = read();
      if (!state.logs || !state.tags) state = createInitialState(options.now ?? new Date());
      await write(state, false);
      return structuredClone(state);
    },
    async signInGoogle(user) {
      await wait();
      if (activeUid === user.uid && signInPromise) return structuredClone(await signInPromise);
      cloudUnsubscribe?.();
      cloudUnsubscribe = null;
      activeUid = user.uid;
      activeStorageKey = `${STORAGE_KEY}:google:${user.uid}`;
      signInPromise = (async () => {
        let localState;
        try {
          const raw = safeStorage.getItem(activeStorageKey);
          localState = raw ? JSON.parse(raw) : createEmptyAccountState(options.now ?? new Date());
        } catch {
          localState = createEmptyAccountState(options.now ?? new Date());
        }
        if (!localState.logs || !localState.tags) localState = createEmptyAccountState(options.now ?? new Date());
        const cloudState = options.loadAccount ? await options.loadAccount(user.uid) : null;
        const migrationKey = `${STORAGE_KEY}:firestore-migrated:${user.uid}`;
        const alreadyMigrated = safeStorage.getItem(migrationKey) === "1";
        const state = cloudState
          ? (alreadyMigrated ? cloudState : mergeAccountStates(cloudState, localState))
          : localState;
        state.profile.signedIn = true;
        state.profile.authProvider = "google";
        state.profile.firebaseUid = user.uid;
        state.profile.email = user.email ?? "";
        state.profile.photoURL = user.photoURL ?? "";
        state.profile.displayName = user.displayName || user.email || "Google 使用者";
        await write(state);
        if (options.loadAccount) safeStorage.setItem(migrationKey, "1");
        if (options.subscribeAccount) {
          cloudUnsubscribe = options.subscribeAccount(user.uid, (latestState) => {
            if (activeUid !== user.uid || !latestState) return;
            safeStorage.setItem(activeStorageKey, JSON.stringify(latestState));
            for (const listener of listeners) listener(structuredClone(latestState));
          }, (error) => {
            if (activeUid === user.uid) {
              for (const listener of listeners) listener(null, error);
            }
          });
        }
        return state;
      })();
      try {
        return structuredClone(await signInPromise);
      } finally {
        signInPromise = null;
      }
    },
    async signOut() {
      await wait();
      cloudUnsubscribe?.();
      cloudUnsubscribe = null;
      activeUid = null;
      const state = read();
      state.profile.signedIn = false;
      delete state.profile.authProvider;
      delete state.profile.firebaseUid;
      delete state.profile.email;
      delete state.profile.photoURL;
      await write(state, false);
      activeStorageKey = STORAGE_KEY;
      return structuredClone(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async updateProfile(patch) {
      await wait();
      const state = read();
      const allowed = ["displayName", "targetBedTime", "lateThresholdMinutes", "timezone", "theme"];
      for (const key of allowed) {
        if (patch[key] !== undefined) state.profile[key] = patch[key];
      }
      await write(state);
      return structuredClone(state.profile);
    },
    async startSleep(bedAt = new Date().toISOString()) {
      await wait();
      const state = read();
      const pending = state.logs.find((log) => !log.wakeAt);
      if (pending) throw new Error("你有一筆尚未完成的睡眠紀錄，請先完成起床回饋。");
      const sleepDate = sleepDateForBedtime(bedAt, state.profile.timezone);
      const existing = state.logs.find((log) => log.sleepDate === sleepDate);
      if (existing) {
        const error = new Error("這個歸屬日已有紀錄，請編輯既有資料。");
        error.code = "DUPLICATE_SLEEP_DATE";
        error.sleepDate = sleepDate;
        throw error;
      }
      const log = {
        sleepDate,
        bedAt,
        wakeAt: null,
        mood: null,
        reasonTagIds: [],
        reasonNamesSnapshot: [],
        targetBedTimeSnapshot: state.profile.targetBedTime,
        lateThresholdMinutesSnapshot: Number(state.profile.lateThresholdMinutes),
        isBackfilled: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.logs.push(log);
      await write(state);
      return structuredClone(log);
    },
    async completeSleep({ sleepDate, wakeAt = new Date().toISOString(), mood, reasonTagIds = [] }) {
      await wait();
      const state = read();
      const log = state.logs.find((item) => item.sleepDate === sleepDate);
      if (!log || log.wakeAt) throw new Error("找不到待完成的睡眠紀錄。");
      const minutes = (new Date(wakeAt) - new Date(log.bedAt)) / 60000;
      if (Math.round(minutes) <= 0 || minutes > 1440) throw new Error("起床時間需晚於上床時間，且在床時間至少 1 分鐘、不可超過 24 小時。");
      if (!["good", "normal", "poor"].includes(mood)) throw new Error("請選擇起床精神狀況。");
      const activeTags = state.tags.filter((tag) => tag.isActive);
      const selected = [...new Set(reasonTagIds)].filter((id) => activeTags.some((tag) => tag.id === id));
      log.wakeAt = wakeAt;
      log.mood = mood;
      log.reasonTagIds = selected;
      log.reasonNamesSnapshot = selected.map((id) => activeTags.find((tag) => tag.id === id)?.name).filter(Boolean);
      log.updatedAt = new Date().toISOString();
      await write(state);
      return structuredClone(log);
    },
    async saveSleepLog(input, previousDate = null) {
      await wait();
      const state = read();
      const bedAt = dateTimeInTimeZone(input.bedDate, input.bedTime, state.profile.timezone);
      const sleepDate = sleepDateForBedtime(bedAt, state.profile.timezone);
      const wakeAt = input.wakeDate && input.wakeTime ? dateTimeInTimeZone(input.wakeDate, input.wakeTime, state.profile.timezone) : null;
      if (wakeAt) {
        const duration = (new Date(wakeAt) - new Date(bedAt)) / 60000;
        if (Math.round(duration) <= 0 || duration > 1440) throw new Error("起床時間需晚於上床時間，且在床時間至少 1 分鐘、不可超過 24 小時。");
      }
      if (wakeAt && !["good", "normal", "poor"].includes(input.mood)) throw new Error("請選擇起床精神狀況。");
      const collision = state.logs.find((log) => log.sleepDate === sleepDate && log.sleepDate !== previousDate);
      if (collision) throw new Error("這個歸屬日已有紀錄，請編輯既有紀錄。");
      const prior = state.logs.find((log) => log.sleepDate === previousDate);
      const selectedTags = state.tags.filter((tag) => tag.isActive && input.reasonTagIds.includes(tag.id));
      const inactiveSelected = (prior?.reasonTagIds ?? []).filter((id) => input.reasonTagIds.includes(id) && !state.tags.some((tag) => tag.id === id && tag.isActive));
      const deletedPrior = (prior?.reasonTagIds ?? []).filter((id) => !state.tags.some((tag) => tag.id === id) && !input.reasonTagIds.includes(id));
      const retainedTagIds = [...new Set([...inactiveSelected, ...deletedPrior])];
      const nextReasonTagIds = [...selectedTags.map((tag) => tag.id), ...retainedTagIds];
      const sameReasonSelection = prior && sameValues(prior.reasonTagIds ?? [], nextReasonTagIds);
      const retainedNames = retainedTagIds.map((id) => {
        const oldIndex = prior.reasonTagIds.indexOf(id);
        return prior.reasonNamesSnapshot?.[oldIndex] ?? state.tags.find((tag) => tag.id === id)?.name;
      }).filter(Boolean);
      const existingAtDate = state.logs.find((log) => log.sleepDate === sleepDate);
      const log = {
        ...(prior ?? existingAtDate ?? {}),
        sleepDate,
        bedAt,
        wakeAt,
        mood: wakeAt ? input.mood : null,
        reasonTagIds: wakeAt ? nextReasonTagIds : [],
        reasonNamesSnapshot: wakeAt ? (sameReasonSelection ? prior.reasonNamesSnapshot : [...selectedTags.map((tag) => tag.name), ...retainedNames]) : [],
        targetBedTimeSnapshot: input.targetBedTimeSnapshot ?? prior?.targetBedTimeSnapshot ?? state.profile.targetBedTime,
        lateThresholdMinutesSnapshot: Number(input.lateThresholdMinutesSnapshot ?? prior?.lateThresholdMinutesSnapshot ?? state.profile.lateThresholdMinutes),
        isBackfilled: input.isBackfilled ?? prior?.isBackfilled ?? true,
        createdAt: prior?.createdAt ?? existingAtDate?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.logs = state.logs.filter((item) => item.sleepDate !== previousDate && item.sleepDate !== sleepDate);
      state.logs.push(log);
      state.logs.sort((a, b) => a.sleepDate.localeCompare(b.sleepDate));
      await write(state);
      return structuredClone(log);
    },
    async deleteSleepLog(sleepDate) {
      await wait();
      const state = read();
      state.logs = state.logs.filter((log) => log.sleepDate !== sleepDate);
      await write(state);
      return structuredClone(state);
    },
    async savePlan(plan) {
      await wait();
      const state = read();
      const prior = state.plans.find((candidate) => candidate.id === plan.id);
      const reasonTagIds = plan.reasonTagIds ?? [];
      const reasonNamesSnapshot = reasonTagIds.map((id, index) => (
        state.tags.find((tag) => tag.id === id)?.name ?? plan.reasonNamesSnapshot?.[index] ?? prior?.reasonNamesSnapshot?.[index]
      )).filter(Boolean);
      const item = { ...plan, reasonNamesSnapshot, id: plan.id ?? makeId("plan"), updatedAt: new Date().toISOString(), createdAt: plan.createdAt ?? new Date().toISOString() };
      const index = state.plans.findIndex((candidate) => candidate.id === item.id);
      if (index >= 0) state.plans[index] = item;
      else state.plans.unshift(item);
      await write(state);
      return structuredClone(item);
    },
    async deletePlan(id) {
      await wait();
      const state = read();
      state.plans = state.plans.filter((plan) => plan.id !== id);
      await write(state);
      return structuredClone(state);
    },
    async addTag(name) {
      await wait();
      const trimmed = name.trim();
      if (!trimmed) throw new Error("請輸入標籤名稱。");
      const state = read();
      if (state.tags.some((tag) => tag.isActive && tag.name.toLowerCase() === trimmed.toLowerCase())) throw new Error("已有相同名稱的標籤。");
      state.tags.push({ id: makeId("tag"), name: trimmed, isDefault: false, isActive: true });
      await write(state);
      return structuredClone(state);
    },
    async updateTag(id, patch) {
      await wait();
      const state = read();
      const tag = state.tags.find((item) => item.id === id);
      if (!tag) throw new Error("找不到標籤。");
      if (patch.name !== undefined) {
        const name = patch.name.trim();
        if (!name) throw new Error("標籤名稱不能空白。");
        if (state.tags.some((item) => item.id !== id && item.isActive && item.name.toLowerCase() === name.toLowerCase())) throw new Error("已有相同名稱的標籤。");
        tag.name = name;
      }
      if (patch.isActive !== undefined) tag.isActive = Boolean(patch.isActive);
      await write(state);
      return structuredClone(state);
    },
    async deleteTag(id) {
      await wait();
      const state = read();
      const tag = state.tags.find((item) => item.id === id);
      if (!tag) throw new Error("找不到標籤。");
      state.deletedTagIds ??= [];
      if (!state.deletedTagIds.includes(id)) state.deletedTagIds.push(id);
      for (const plan of state.plans) {
        const tagIds = plan.reasonTagIds ?? [];
        if (!tagIds.includes(id)) continue;
        plan.reasonNamesSnapshot = tagIds.map((tagId, index) => (
          state.tags.find((item) => item.id === tagId)?.name ?? plan.reasonNamesSnapshot?.[index]
        )).filter(Boolean);
      }
      state.tags = state.tags.filter((item) => item.id !== id);
      await write(state);
      return structuredClone(state);
    },
    async startExperiment({ planId, title, startDate, durationDays }) {
      await wait();
      const state = read();
      if (state.experiments.some((item) => item.status === "active")) throw new Error("一次只能進行一個方案實驗。");
      const days = Number(durationDays);
      if (!Number.isInteger(days) || days < 1 || days > 60) throw new Error("實驗天數需介於 1 至 60 天。");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || addDays(startDate, 0) !== startDate || startDate > dateKeyInTimeZone(new Date(), state.profile.timezone)) throw new Error("實驗開始日必須是今天或之前的有效日期。");
      const experiment = { id: makeId("experiment"), planId, title, startDate, durationDays: days, status: "active", createdAt: new Date().toISOString() };
      state.experiments.unshift(experiment);
      await write(state);
      return structuredClone(experiment);
    },
    async finishExperiment(id, status, report = null) {
      await wait();
      const state = read();
      const experiment = state.experiments.find((item) => item.id === id);
      if (!experiment || experiment.status !== "active") throw new Error("找不到進行中的實驗。");
      if (status === "completed" && dateKeyInTimeZone(new Date(), state.profile.timezone) < addDays(experiment.startDate, experiment.durationDays)) throw new Error("實驗期間尚未結束，完成設定天數後才能查看比較。");
      experiment.status = status;
      experiment.report = report;
      experiment.finishedAt = new Date().toISOString();
      await write(state);
      return structuredClone(experiment);
    },
    async resetAccountData() {
      await wait();
      const profile = read().profile;
      safeStorage.removeItem(activeStorageKey);
      if (profile.authProvider === "google") {
        const state = createEmptyAccountState(options.now ?? new Date());
        state.profile = { ...state.profile, signedIn: true, authProvider: "google", firebaseUid: profile.firebaseUid, email: profile.email, photoURL: profile.photoURL, displayName: profile.displayName };
        return structuredClone(await write(state));
      }
      return this.getState();
    },
  };
}

export function createInitialState(now = new Date()) {
  const profile = { ...DEFAULT_PROFILE, signedIn: false };
  const today = dateKeyInTimeZone(now, profile.timezone);
  const logs = [];
  const moods = ["good", "normal", "good", "poor", "good", "normal", "good", "good", "poor", "normal", "good", "good", "normal", "good"];
  for (let index = 20; index >= 1; index -= 1) {
    const sleepDate = addDays(today, -index);
    const dayIndex = index % 7;
    const bedHour = [23, 0, 1, 23, 0, 2, 23][dayIndex];
    const bedMinute = [12, 42, 18, 32, 5, 10, 22][dayIndex];
    const bedDate = bedHour < 12 ? addDays(sleepDate, 1) : sleepDate;
    const wakeHour = [7, 7, 8, 6, 8, 9, 7][dayIndex];
    const wakeMinute = [5, 25, 0, 50, 10, 0, 35][dayIndex];
    const wakeDate = wakeHour <= bedHour ? addDays(bedDate, 1) : bedDate;
    const isPastLate = [1, 2, 5].includes(dayIndex);
    const tag = isPastLate ? DEFAULT_TAGS[(index + 1) % DEFAULT_TAGS.length] : null;
    logs.push({
      sleepDate,
      bedAt: dateTimeInTimeZone(bedDate, `${String(bedHour).padStart(2, "0")}:${String(bedMinute).padStart(2, "0")}`, profile.timezone),
      wakeAt: dateTimeInTimeZone(wakeDate, `${String(wakeHour).padStart(2, "0")}:${String(wakeMinute).padStart(2, "0")}`, profile.timezone),
      mood: moods[(20 - index) % moods.length],
      reasonTagIds: tag ? [tag.id] : [],
      reasonNamesSnapshot: tag ? [tag.name] : [],
      targetBedTimeSnapshot: profile.targetBedTime,
      lateThresholdMinutesSnapshot: profile.lateThresholdMinutes,
      isBackfilled: true,
      createdAt: new Date(now.getTime() - index * 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - index * 86400000).toISOString(),
    });
  }
  return {
    profile,
    tags: DEFAULT_TAGS.map((tag) => ({ ...tag, isDefault: true, isActive: true })),
    logs,
    plans: [],
    experiments: [],
    schemaVersion: 1,
  };
}

function createEmptyAccountState(now = new Date()) {
  const state = createInitialState(now);
  state.logs = [];
  state.plans = [];
  state.experiments = [];
  return state;
}

function getBrowserStorage() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function makeId(prefix) {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

function sameValues(left, right) {
  return left.length === right.length && [...left].sort().every((value, index) => value === [...right].sort()[index]);
}

function mergeAccountStates(cloudState, localState) {
  const mergeRecords = (remoteItems = [], localItems = [], keyFor = (item) => item.id, timestampFor = (item) => item.updatedAt ?? item.finishedAt ?? item.createdAt ?? "") => {
    const records = new Map(remoteItems.map((item) => [keyFor(item), item]));
    for (const item of localItems) {
      const key = keyFor(item);
      const remoteItem = records.get(key);
      if (!remoteItem || timestampFor(item) >= timestampFor(remoteItem)) records.set(key, item);
    }
    return [...records.values()];
  };
  const deletedTagIds = [...new Set([...(cloudState.deletedTagIds ?? []), ...(localState.deletedTagIds ?? [])])];
  const deletedTagIdSet = new Set(deletedTagIds);
  return {
    ...cloudState,
    ...localState,
    profile: { ...cloudState.profile, ...localState.profile },
    logs: mergeRecords(cloudState.logs, localState.logs, (item) => item.sleepDate).sort((a, b) => a.sleepDate.localeCompare(b.sleepDate)),
    deletedTagIds,
    tags: mergeRecords(cloudState.tags, localState.tags).filter((tag) => !deletedTagIdSet.has(tag.id)),
    plans: mergeRecords(cloudState.plans, localState.plans),
    experiments: mergeRecords(cloudState.experiments, localState.experiments),
  };
}
