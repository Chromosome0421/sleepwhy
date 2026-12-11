# 熬啥｜睡眠紀錄與熬夜分析

依《熬啥：需求檢核與最終系統規格書》實作的原生 HTML、CSS、JavaScript 響應式前端。Google 登入使用 Firebase Authentication；睡眠紀錄、方案、標籤與設定會同步至 Cloud Firestore。

## 本機執行

需要 Node.js 18 或更新版本。

```sh
npm run serve
```

開啟 `http://127.0.0.1:4173`，使用 Google 帳號登入。首次登入會把該 UID 先前保存在此瀏覽器的資料匯入 Firestore；登入後的變更會同步到同一帳號的其他裝置。設定頁可重設該帳號的雲端與本機資料。

## Firebase Authentication

- Firebase 專案：`sleepwhy`；網頁 App：`sleepwhy-web`。
- `src/services/firebase-auth.js` 使用 Firebase Web SDK CDN 初始化 Google OAuth 彈出式登入。
- `firebase.json` 設定 Google 登入提供者，以及 GitHub Pages 與 localhost 的授權網域；`firebase deploy --only auth --project sleepwhy` 可重新套用。
- 若換網站網域，請將該網域加入 `firebase.json` 的 `authorizedRedirectUris`，並重新部署 Auth 設定。
- `src/services/firestore.js` 以 Firebase Web SDK 存取 Firestore 預設資料庫；每個 UID 使用獨立的 `users/{uid}` 文件。
- `firestore.rules` 僅允許已登入使用者讀寫自己的文件，並限制文件欄位、資料版本與大小。
- `firebase deploy --only firestore:rules,firestore:indexes --project sleepwhy` 可部署規則與索引設定。

## 測試

```sh
npm test
```

測試涵蓋跨午夜／中午切日、晚睡門檻、週統計、作息區間、實驗比較、模擬 repository、歷史標籤快照及頁面輸出。

## 程式分層

- `src/domain/sleep.js`：日期、晚睡、統計及實驗計算。
- `src/data/mock-repository.js`：應用資料邏輯與本機快取。
- `src/data/firebase-repository.js`、`src/services/firestore.js`：Firestore 載入、儲存及即時同步。
- `src/services/analytics.js`、`src/services/advice.js`：統計與模擬建議服務。
- `src/ui/`：頁面、元件與互動流程。
- `styles.css`：深色預設主題及響應式版面。

`index.html` 使用相對路徑與 hash 頁面路由，可部署在 GitHub Pages 等靜態網站。AI 後端尚未設定。

## GitHub Pages

公開網站：<https://chromosome0421.github.io/sleepwhy/>

本機需求文件、PDF 擷取內容及設計輸出不納入公開網站儲存庫。
