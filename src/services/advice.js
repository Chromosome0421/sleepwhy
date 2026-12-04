const SUGGESTION_MAP = {
  phone: "睡前 30 分鐘把手機放在床以外的地方充電，讓入睡前少一個順手滑開的機會。",
  homework: "把截止日前一天的工作拆到更早兩天，每晚只安排一個明確的小進度。",
  games: "先設定最後一場的時間，並把每日任務提前完成，讓結束遊戲更容易。",
  watching: "關閉自動播放，睡前先決定只看幾集，並設定一個明確的收尾時間。",
  club: "活動日先設定回家後的收尾時間，預留固定的洗漱與放鬆時段。",
  chat: "先和朋友說好下線時間，到點時傳一句晚安就結束聊天。",
  insomnia: "嘗試固定起床時間；若失眠長期持續，建議諮詢醫療專業人員。",
};

export function getRuleSuggestions(tags) {
  return tags.filter((tag) => tag.isActive).map((tag) => ({
    tagId: tag.id,
    tagName: tag.name,
    content: SUGGESTION_MAP[tag.id] ?? `針對「${tag.name}」，試著設定一個小而明確的睡前界線，連續記錄一週後再回顧。`,
    source: "rule",
  }));
}

export async function generateMockAdvice({ stats, tags, logs }) {
  await new Promise((resolve) => setTimeout(resolve, 800));
  const mostFrequent = stats.reasons[0];
  const match = tags.find((tag) => tag.name === mostFrequent?.name) ?? tags.find((tag) => tag.isActive);
  const base = getRuleSuggestions(match ? [match] : [])[0];
  const lateDay = stats.days.filter((day) => day.lateCount).sort((a, b) => b.lateCount - a.lateCount)[0];
  const completed = logs.filter((log) => log.wakeAt).length;
  return {
    id: `ai_${Date.now().toString(36)}`,
    title: match ? `從「${match.name}」開始調整` : "先從一個小改變開始",
    content: `${base?.content ?? "先選一個容易做到的小步驟。"}${lateDay ? ` 這週${lateDay.label}的晚睡紀錄較多，可以先在這一天試行。` : ""} 目前已有 ${completed} 筆完整睡眠紀錄，建議連續試做 7 天再比較。`,
    reasonTagIds: match ? [match.id] : [],
    source: "ai",
    createdAt: new Date().toISOString(),
  };
}

export function getRuleSuggestionForTag(tag) {
  return getRuleSuggestions([tag])[0];
}
