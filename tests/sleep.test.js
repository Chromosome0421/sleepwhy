import test from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  averageClockTime,
  dateKeyInTimeZone,
  dateTimeInTimeZone,
  durationMinutes,
  experimentMetrics,
  isLate,
  sleepDateForBedtime,
  sleepRange,
  weekStats,
} from "../src/domain/sleep.js";
import { createMockRepository, createInitialState } from "../src/data/mock-repository.js";

test("uses noon as the sleep-date boundary, including early morning records", () => {
  const early = dateTimeInTimeZone("2026-12-05", "01:10", "Asia/Taipei");
  const noon = dateTimeInTimeZone("2026-12-05", "12:00", "Asia/Taipei");
  assert.equal(sleepDateForBedtime(early), "2026-12-04");
  assert.equal(sleepDateForBedtime(noon), "2026-12-05");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("calculates overnight duration and rejects invalid or overlong records", () => {
  const log = {
    bedAt: dateTimeInTimeZone("2026-12-04", "23:00", "Asia/Taipei"),
    wakeAt: dateTimeInTimeZone("2026-12-05", "07:00", "Asia/Taipei"),
  };
  assert.equal(durationMinutes(log), 480);
  assert.equal(durationMinutes({ bedAt: log.bedAt, wakeAt: log.bedAt }), null);
  assert.equal(durationMinutes({ bedAt: log.bedAt, wakeAt: new Date(new Date(log.bedAt).getTime() + 25 * 60 * 60 * 1000).toISOString() }), null);
});

test("averages clock times across midnight using the noon reference", () => {
  assert.equal(averageClockTime(["23:00", "01:00"]), "00:00");
  assert.equal(averageClockTime([]), null);
});

test("compares bedtime against the target snapshot and treats the exact threshold as on time", () => {
  const exact = { bedAt: dateTimeInTimeZone("2026-12-05", "00:30"), targetBedTimeSnapshot: "23:30", lateThresholdMinutesSnapshot: 60 };
  const oneMinuteLate = { ...exact, bedAt: dateTimeInTimeZone("2026-12-05", "00:31") };
  assert.equal(isLate(exact), false);
  assert.equal(isLate(oneMinuteLate), true);
});

test("weekly summaries exclude missing wake times from sleep-duration averages", () => {
  const complete = { sleepDate: "2026-12-01", bedAt: dateTimeInTimeZone("2026-12-01", "23:00"), wakeAt: dateTimeInTimeZone("2026-12-02", "07:00"), targetBedTimeSnapshot: "23:30", lateThresholdMinutesSnapshot: 60 };
  const incomplete = { sleepDate: "2026-12-02", bedAt: dateTimeInTimeZone("2026-12-02", "00:45"), wakeAt: null, targetBedTimeSnapshot: "23:30", lateThresholdMinutesSnapshot: 60 };
  const summary = weekStats([complete, incomplete], "2026-12-03");
  assert.equal(summary.completeLogs, 1);
  assert.equal(summary.averageSleepMinutes, 480);
  assert.equal(summary.lateNights, 1);
});

test("sleep range waits for 14 complete records and five good mornings", () => {
  const state = createInitialState(new Date("2026-12-04T12:00:00Z"));
  const insufficient = sleepRange(state.logs.slice(0, 13));
  assert.equal(insufficient.ready, false);
  const adequate = sleepRange(state.logs.slice(-14));
  assert.equal(adequate.ready, true);
  assert.ok(adequate.goodCount >= 5);
  assert.ok(adequate.sleepMinutes[0] <= adequate.sleepMinutes[1]);
});

test("experiment comparison labels each indicator and flags worsening measures", () => {
  const startDate = "2026-12-08";
  const logs = [];
  for (let index = 0; index < 7; index += 1) {
    const beforeDate = addDays(startDate, index - 7);
    const afterDate = addDays(startDate, index);
    const beforeBedDate = addDays(beforeDate, 1);
    const afterBedDate = afterDate;
    logs.push({ sleepDate: beforeDate, bedAt: dateTimeInTimeZone(beforeBedDate, "00:31"), wakeAt: dateTimeInTimeZone(beforeBedDate, "08:00"), mood: "good", targetBedTimeSnapshot: "23:30", lateThresholdMinutesSnapshot: 60 });
    logs.push({ sleepDate: afterDate, bedAt: dateTimeInTimeZone(afterBedDate, "23:30"), wakeAt: dateTimeInTimeZone(addDays(afterBedDate, 1), "08:00"), mood: "normal", targetBedTimeSnapshot: "23:30", lateThresholdMinutesSnapshot: 60 });
  }
  const report = experimentMetrics(logs, startDate, 7);
  assert.equal(report.enough, true);
  assert.equal(report.indicators[0].status, "better");
  assert.equal(report.indicators[1].status, "worse");
  assert.equal(report.improved, true);
  assert.equal(report.worsened, true);
});

test("mock repository persists profile, enforces one pending log, and keeps target snapshots", async () => {
  let stored = null;
  const storage = {
    getItem: () => stored,
    setItem: (_key, value) => { stored = value; },
    removeItem: () => { stored = null; },
  };
  const repo = createMockRepository(storage, { now: new Date("2026-12-04T12:00:00Z"), delay: 0 });
  let state = await repo.getState();
  assert.equal(state.logs.length, 20);
  await repo.updateProfile({ targetBedTime: "22:30" });
  const pending = await repo.startSleep(dateTimeInTimeZone("2026-12-04", "23:00"));
  assert.equal(pending.targetBedTimeSnapshot, "22:30");
  await assert.rejects(() => repo.startSleep(dateTimeInTimeZone("2026-12-05", "23:00")), /尚未完成/);
  await repo.completeSleep({ sleepDate: pending.sleepDate, wakeAt: dateTimeInTimeZone("2026-12-05", "07:00"), mood: "good" });
  state = await repo.getState();
  assert.equal(state.logs.find((log) => log.sleepDate === "2026-12-04").targetBedTimeSnapshot, "22:30");
  assert.ok(stored);
});

test("mock repository rejects duplicate reasons and invalid wake timestamps", async () => {
  const repo = createMockRepository(null, { now: new Date("2026-12-04T12:00:00Z"), delay: 0 });
  const pending = await repo.startSleep(dateTimeInTimeZone("2026-12-04", "23:00"));
  await assert.rejects(() => repo.completeSleep({ sleepDate: pending.sleepDate, wakeAt: pending.bedAt, mood: "good" }), /起床時間需晚於/);
  await assert.rejects(() => repo.addTag("滑手機"), /相同名稱/);
});

test("mock repository identifies the existing sleep date when a bedtime check-in would duplicate it", async () => {
  const repo = createMockRepository(null, { now: new Date("2026-12-04T12:00:00Z"), delay: 0 });
  await assert.rejects(
    () => repo.startSleep(dateTimeInTimeZone("2026-12-04", "09:00")),
    (error) => error.code === "DUPLICATE_SLEEP_DATE" && error.sleepDate === "2026-12-03",
  );
});

test("mock repository prevents completed records that round down to zero minutes", async () => {
  const repo = createMockRepository(null, { delay: 0 });
  const today = dateKeyInTimeZone(new Date(), "Asia/Taipei");
  const bedAt = new Date(dateTimeInTimeZone(today, "20:00"));
  const pending = await repo.startSleep(bedAt.toISOString());
  const tooSoon = new Date(bedAt.getTime() + 10_000).toISOString();
  await assert.rejects(() => repo.completeSleep({ sleepDate: pending.sleepDate, wakeAt: tooSoon, mood: "good" }), /至少 1 分鐘/);
});

test("editing a log preserves its historical tag-name snapshot after rename or disable", async () => {
  const repo = createMockRepository(null, { delay: 0 });
  const today = dateKeyInTimeZone(new Date(), "Asia/Taipei");
  const tomorrow = addDays(today, 1);
  const input = {
    bedDate: today,
    bedTime: "23:00",
    wakeDate: tomorrow,
    wakeTime: "07:00",
    mood: "good",
    reasonTagIds: ["phone"],
    targetBedTimeSnapshot: "23:30",
    lateThresholdMinutesSnapshot: 60,
    isBackfilled: true,
  };
  await repo.saveSleepLog(input);
  await repo.updateTag("phone", { name: "手機使用" });
  await repo.updateTag("phone", { isActive: false });
  const edited = await repo.saveSleepLog(input, today);
  assert.deepEqual(edited.reasonTagIds, ["phone"]);
  assert.deepEqual(edited.reasonNamesSnapshot, ["滑手機"]);
});

test("mock repository does not allow ending an experiment before its planned duration", async () => {
  const repo = createMockRepository(null, { delay: 0 });
  const today = dateKeyInTimeZone(new Date(), "Asia/Taipei");
  const experiment = await repo.startExperiment({ planId: "p1", title: "測試方案", startDate: today, durationDays: 7 });
  await assert.rejects(() => repo.finishExperiment(experiment.id, "completed"), /尚未結束/);
  await repo.finishExperiment(experiment.id, "cancelled");
});

test("date keys use the selected time zone", () => {
  const value = dateTimeInTimeZone("2026-12-04", "23:30", "Asia/Taipei");
  assert.equal(dateKeyInTimeZone(value, "Asia/Taipei"), "2026-12-04");
  assert.equal(dateKeyInTimeZone(value, "UTC"), "2026-12-04");
});
