import { addDays, averageClockTime, dateKeyInTimeZone, durationMinutes, formatMinutesAsClock, isLate, sleepRange, weekStats } from "../domain/sleep.js";

export function getDashboardAnalytics(state, now = new Date()) {
  const today = dateKeyInTimeZone(now, state.profile.timezone);
  const week = weekStats(state.logs, today, state.profile.timezone);
  const range = sleepRange(state.logs, state.profile.timezone);
  const complete = [...state.logs].filter((log) => durationMinutes(log) !== null).sort((a, b) => b.sleepDate.localeCompare(a.sleepDate));
  const recent = complete[0];
  const active = state.logs.find((log) => !log.wakeAt);
  const latestStart = addDays(today, -6);
  const lastWeek = state.logs.filter((log) => log.sleepDate >= latestStart && log.sleepDate <= today && durationMinutes(log) !== null);
  const averageRecent = lastWeek.length ? Math.round(lastWeek.reduce((sum, log) => sum + durationMinutes(log), 0) / lastWeek.length) : null;
  return { today, week, range, recent, active, complete, lastWeek, averageRecent };
}

export function getPeriodAnalytics(state, days = 7, now = new Date()) {
  const today = dateKeyInTimeZone(now, state.profile.timezone);
  const start = addDays(today, 1 - days);
  const logs = state.logs.filter((log) => log.sleepDate >= start && log.sleepDate <= today && log.bedAt);
  const complete = logs.filter((log) => durationMinutes(log) !== null);
  const lateNights = logs.filter((log) => isLate(log, state.profile.timezone)).length;
  const reasons = new Map();
  logs.forEach((log) => (log.reasonNamesSnapshot ?? []).forEach((reason) => reasons.set(reason, (reasons.get(reason) ?? 0) + 1)));
  const causeList = [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  const bars = Array.from({ length: days }, (_, index) => {
    const date = addDays(start, index);
    const dayLogs = complete.filter((log) => log.sleepDate === date);
    const average = dayLogs.length ? Math.round(dayLogs.reduce((sum, log) => sum + durationMinutes(log), 0) / dayLogs.length) : null;
    return { date, label: days <= 7 ? ["一", "二", "三", "四", "五", "六", "日"][(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7] : date.slice(8), value: average, late: logs.some((log) => log.sleepDate === date && isLate(log, state.profile.timezone)) };
  });
  const mean = (values) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
  return {
    start,
    end: today,
    logs,
    complete,
    lateNights,
    averageDuration: mean(complete.map(durationMinutes)),
    averageBed: averageClockTime(complete.map((log) => log.bedAt), state.profile.timezone),
    averageWake: averageClockTime(complete.map((log) => log.wakeAt), state.profile.timezone),
    causes: causeList,
    bars,
    barMaximum: Math.max(540, ...bars.map((bar) => bar.value ?? 0)),
    range: sleepRange(state.logs, state.profile.timezone),
  };
}

export function rangeClockLabel(range, index) {
  return range?.ready ? formatMinutesAsClock(range.bedMinutes[index]) : "—";
}
