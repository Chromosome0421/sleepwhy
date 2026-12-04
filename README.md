# 熬啥｜前端示範

依《熬啥：需求檢核與最終系統規格書》實作的原生 HTML、CSS、JavaScript 響應式前端。本版本使用本機示範資料與模擬服務；沒有 Firebase、Google OAuth 或外部 AI API。

## 本機執行

需要 Node.js 18 或更新版本。

```sh
npm run serve
```

開啟 `http://127.0.0.1:4173`，按「進入示範帳號」即可體驗。資料保存在目前瀏覽器的 `localStorage`；設定頁可重設示範資料。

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

`index.html` 使用相對路徑與 hash 頁面路由，可作為 GitHub Pages 靜態網站起點。Firebase 與 AI 後端尚未設定。

## GitHub Pages

公開示範網站：<https://chromosome0421.github.io/sleepwhy/>

本機需求文件、PDF 擷取內容及設計輸出不納入公開網站儲存庫。
