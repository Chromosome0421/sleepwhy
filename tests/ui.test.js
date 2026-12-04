import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState } from "../src/data/mock-repository.js";
import { sleepDateForBedtime } from "../src/domain/sleep.js";
import { renderHomePage, renderLoginPage, renderPage, renderShell } from "../src/ui/pages.js";

test("renders login and all required application routes without external services", () => {
  const login = renderLoginPage();
  assert.match(login, /進入示範帳號/);
  assert.match(login, /尚未連接 Firebase/);
  const state = createInitialState();
  state.profile.signedIn = true;
  for (const route of ["home", "records", "stats", "plans", "settings"]) {
    const html = renderPage(state, route, { statsDays: 7 });
    assert.ok(html.length > 200, `${route} should render meaningful content`);
  }
  const shell = renderShell(state, "home", renderPage(state, "home"));
  assert.match(shell, /mobile-nav/);
  assert.match(shell, /data-route="settings"/);
});

test("escapes user-generated content in rendered plan cards", async () => {
  const state = createInitialState();
  state.profile.signedIn = true;
  state.plans.push({ id: "x", title: "<script>alert(1)</script>", content: "<img src=x onerror=alert(1)>", source: "custom", reasonTagIds: [] });
  const html = renderPage(state, "plans");
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
});

test("home opens an existing current sleep-date record instead of offering a duplicate check-in", () => {
  const state = createInitialState();
  state.profile.signedIn = true;
  const currentSleepDate = sleepDateForBedtime(new Date(), state.profile.timezone);
  state.logs.push({ ...state.logs[0], sleepDate: currentSleepDate });

  const html = renderHomePage(state);
  assert.match(html, new RegExp(`data-action="edit-log" data-date="${currentSleepDate}"`));
  assert.match(html, /查看這筆紀錄/);
});

test("home offers a new check-in when the current sleep date has no record", () => {
  const state = createInitialState();
  state.profile.signedIn = true;
  const currentSleepDate = sleepDateForBedtime(new Date(), state.profile.timezone);
  state.logs = state.logs.filter((log) => log.sleepDate !== currentSleepDate);

  const html = renderHomePage(state);
  assert.match(html, /data-action="start-sleep"/);
  assert.match(html, /我要睡了/);
});
