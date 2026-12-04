export const DEFAULT_TAGS = [
  { id: "phone", name: "滑手機" },
  { id: "homework", name: "趕作業" },
  { id: "games", name: "打遊戲" },
  { id: "watching", name: "追劇追番" },
  { id: "club", name: "社團活動" },
  { id: "chat", name: "聊天" },
  { id: "insomnia", name: "失眠睡不著" },
];

const MINUTES_PER_DAY = 1440;
const NOON_MINUTES = 720;

export function getZonedParts(value, timeZone = "Asia/Taipei") {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [type, Number(partValue)]));
}

export function dateKeyInTimeZone(value, timeZone = "Asia/Taipei") {
  const parts = getZonedParts(value, timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function addDays(dateKey, amount) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount, 12));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function dateTimeInTimeZone(dateKey, time, timeZone = "Asia/Taipei") {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const canonicalDateKey = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || !Number.isInteger(hour) || !Number.isInteger(minute) || month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59 || addDays(canonicalDateKey, 0) !== canonicalDateKey) {
    throw new Error("請輸入有效的日期與時間。");
  }
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let instant = desired;
  for (let index = 0; index < 3; index += 1) {
    const parts = getZonedParts(new Date(instant), timeZone);
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const offset = represented - instant;
    instant = desired - offset;
  }
  return new Date(instant).toISOString();
}

export function localInputValue(value, timeZone = "Asia/Taipei") {
  if (!value) return "";
  const parts = getZonedParts(value, timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function sleepDateForBedtime(bedAt, timeZone = "Asia/Taipei") {
  const parts = getZonedParts(bedAt, timeZone);
  const dateKey = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  return parts.hour < 12 ? addDays(dateKey, -1) : dateKey;
}

export function durationMinutes(log) {
  if (!log?.bedAt || !log?.wakeAt) return null;
  const minutes = Math.round((new Date(log.wakeAt) - new Date(log.bedAt)) / 60000);
  return minutes > 0 && minutes <= MINUTES_PER_DAY ? minutes : null;
}

export function timeMinutes(value, timeZone = "Asia/Taipei") {
  if (typeof value === "string" && /^\d{1,2}:\d{2}$/.test(value)) {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  }
  const parts = getZonedParts(value, timeZone);
  return parts.hour * 60 + parts.minute;
}

export function timeOnNoonAxis(minutes) {
  const normalized = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return normalized < NOON_MINUTES ? normalized + MINUTES_PER_DAY : normalized;
}

export function averageClockTime(values, timeZone = "Asia/Taipei") {
  if (!values.length) return null;
  const average = values.reduce((sum, value) => sum + timeOnNoonAxis(timeMinutes(value, timeZone)), 0) / values.length;
  const normalized = Math.round(average) % MINUTES_PER_DAY;
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

export function lateMinutes(log, timeZone = "Asia/Taipei") {
  if (!log?.bedAt || !log?.targetBedTimeSnapshot) return null;
  return timeOnNoonAxis(timeMinutes(log.bedAt, timeZone)) - timeOnNoonAxis(timeMinutes(log.targetBedTimeSnapshot, timeZone));
}

export function isLate(log, timeZone = "Asia/Taipei") {
  const delta = lateMinutes(log, timeZone);
  return delta !== null && delta > Number(log.lateThresholdMinutesSnapshot ?? 60);
}

export function mondayOfWeek(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  return addDays(dateKey, -mondayOffset);
}

export function weekStats(logs, anchorDate = dateKeyInTimeZone(new Date()), timeZone = "Asia/Taipei") {
  const start = mondayOfWeek(anchorDate);
  const end = addDays(start, 7);
  const weekLogs = logs.filter((log) => log.sleepDate >= start && log.sleepDate < end && log.bedAt);
  const complete = weekLogs.filter((log) => durationMinutes(log) !== null);
  const durations = complete.map(durationMinutes);
  const reasons = new Map();
  for (const log of weekLogs) {
    (log.reasonNamesSnapshot ?? []).forEach((name) => reasons.set(name, (reasons.get(name) ?? 0) + 1));
  }
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    const dayLogs = weekLogs.filter((log) => log.sleepDate === date);
    const dayComplete = dayLogs.filter((log) => durationMinutes(log) !== null);
    return {
      date,
      label: ["一", "二", "三", "四", "五", "六", "日"][index],
      count: dayComplete.length,
      averageMinutes: mean(dayComplete.map(durationMinutes)),
      lateCount: dayLogs.filter((log) => isLate(log, timeZone)).length,
    };
  });
  const sortedReasons = [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  return {
    start,
    end: addDays(end, -1),
    totalLogs: weekLogs.length,
    completeLogs: complete.length,
    lateNights: weekLogs.filter((log) => isLate(log, timeZone)).length,
    averageSleepMinutes: mean(durations),
    averageBedTime: averageClockTime(complete.map((log) => log.bedAt), timeZone),
    averageWakeTime: averageClockTime(complete.map((log) => log.wakeAt), timeZone),
    reasons: sortedReasons,
    days,
  };
}

export function sleepRange(logs, timeZone = "Asia/Taipei") {
  const complete = logs.filter((log) => durationMinutes(log) !== null).sort((a, b) => b.sleepDate.localeCompare(a.sleepDate)).slice(0, 14);
  const good = complete.filter((log) => log.mood === "good");
  if (complete.length < 14 || good.length < 5) {
    return { ready: false, completeCount: complete.length, goodCount: good.length, requiredComplete: Math.max(0, 14 - complete.length), requiredGood: Math.max(0, 5 - good.length) };
  }
  const durations = good.map(durationMinutes);
  const bedtimes = good.map((log) => timeOnNoonAxis(timeMinutes(log.bedAt, timeZone)));
  const bedRange = [percentile(bedtimes, 0.25), percentile(bedtimes, 0.75)].map((value) => value % MINUTES_PER_DAY);
  return {
    ready: true,
    completeCount: complete.length,
    goodCount: good.length,
    sleepMinutes: [percentile(durations, 0.25), percentile(durations, 0.75)],
    bedMinutes: bedRange,
  };
}

export function experimentMetrics(logs, startDate, durationDays, timeZone = "Asia/Taipei") {
  const experimentStart = startDate;
  const experimentEnd = addDays(experimentStart, durationDays);
  const baselineStart = addDays(experimentStart, -durationDays);
  const select = (start, end) => logs.filter((log) => log.sleepDate >= start && log.sleepDate < end && log.bedAt);
  const before = select(baselineStart, experimentStart);
  const after = select(experimentStart, experimentEnd);
  const beforeComplete = before.filter((log) => durationMinutes(log) !== null);
  const afterComplete = after.filter((log) => durationMinutes(log) !== null);
  const enough = beforeComplete.length >= Math.ceil(durationDays * 0.7) && afterComplete.length >= Math.ceil(durationDays * 0.7);
  if (!enough) return { enough: false, beforeCount: beforeComplete.length, afterCount: afterComplete.length, required: Math.ceil(durationDays * 0.7) };
  const summarize = (rows) => ({
    lateNights: rows.filter((log) => isLate(log, timeZone)).length,
    goodNights: rows.filter((log) => log.mood === "good").length,
    targetDeviation: Math.round(mean(rows.map((log) => Math.abs(lateMinutes(log, timeZone) ?? 0)))),
  });
  const baseline = summarize(beforeComplete);
  const result = summarize(afterComplete);
  const indicators = [
    { id: "lateNights", label: "熬夜夜數", before: baseline.lateNights, after: result.lateNights, direction: "lower" },
    { id: "goodNights", label: "精神好的天數", before: baseline.goodNights, after: result.goodNights, direction: "higher" },
    { id: "targetDeviation", label: "與目標的平均差距", before: baseline.targetDeviation, after: result.targetDeviation, direction: "lower" },
  ].map((item) => ({ ...item, status: item.after === item.before ? "same" : ((item.direction === "lower") === (item.after < item.before) ? "better" : "worse") }));
  return { enough: true, before, after, indicators, improved: indicators.some((item) => item.status === "better"), worsened: indicators.some((item) => item.status === "worse") };
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "—";
  return `${Math.floor(minutes / 60)}小時${String(Math.round(minutes % 60)).padStart(2, "0")}分`;
}

export function formatClock(value, timeZone = "Asia/Taipei") {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{1,2}:\d{2}$/.test(value)) return value.padStart(5, "0");
  const parts = getZonedParts(value, timeZone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function formatDate(dateKey, options = {}) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", weekday: options.weekday ? "short" : undefined, timeZone: "UTC" }).format(date);
}

export function formatMinutesAsClock(minutes) {
  if (minutes === null || minutes === undefined) return "—";
  const normalized = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return Math.round(sorted[lower]);
  return Math.round(sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower));
}

function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function pad2(value) {
  return String(value).padStart(2, "0");
}
