# 熬啥｜前端示範

依《熬啥：需求檢核與最終系統規格書》實作的原生 HTML、CSS、JavaScript 響應式前端。Google 登入使用 Firebase Authentication；睡眠資料與設定仍保存在使用者目前的瀏覽器，尚未同步至 Firestore。

## 本機執行

需要 Node.js 18 或更新版本。

```sh
npm run serve
```

開啟 `http://127.0.0.1:4173`，可使用 Google 帳號登入，或按「進入示範帳號」體驗預載資料。Google 使用者的本機資料依 Firebase UID 分開保存在 `localStorage`；設定頁可重設目前帳號的本機資料。

## Firebase Authentication

- Firebase 專案：`sleepwhy`；網頁 App：`sleepwhy-web`。
- `src/services/firebase-auth.js` 使用 Firebase Web SDK CDN 初始化 Google OAuth 彈出式登入。
- `firebase.json` 設定 Google 登入提供者，以及 GitHub Pages 與 localhost 的授權網域；`firebase deploy --only auth --project sleepwhy` 可重新套用。
- 若換網站網域，請將該網域加入 `firebase.json` 的 `authorizedRedirectUris`，並重新部署 Auth 設定。
- 登入只驗證帳號，不代表資料已上雲；Firestore 儲存尚未實作。

## 測試

```sh
npm test
```

測試涵蓋跨午夜／中午切日、晚睡門檻、週統計、作息區間、實驗比較、模擬 repository、歷史標籤快照及頁面輸出。

## 程式分層

- `src/domain/sleep.js`：日期、晚睡、統計及實驗計算。
- `src/data/mock-repository.js`：示範資料及本機持久化；未來可替換為 Firebase repository。
- `src/services/analytics.js`、`src/services/advice.js`：統計與模擬建議服務。
- `src/ui/`：頁面、元件與互動流程。
- `styles.css`：深色預設主題及響應式版面。

`index.html` 使用相對路徑與 hash 頁面路由，可部署在 GitHub Pages 等靜態網站。AI 後端尚未設定。

## GitHub Pages

公開示範網站：<https://chromosome0421.github.io/sleepwhy/>

本機需求文件、PDF 擷取內容及設計輸出不納入公開網站儲存庫。
