# 週末去走走｜GitHub Pages 簡易部署版

這一版是純 HTML/CSS/JavaScript 靜態網站，適合直接由 GitHub Pages 免費託管，不需要 Node.js、Render、API 金鑰或伺服器環境變數。

## 功能
- 從板橋出發的北部景點推薦清單（內建資料）
- 晴天提案／雨天備案切換
- 一日遊／兩天一夜行程時間表
- 自駕／大眾運輸估時與 Google Maps 路線連結
- 讀取 Open-Meteo 週末天氣預報（一般非商業用途免 API 金鑰）
- 依天氣、交通和家人偏好重新排序

## 部署（全程 GitHub 網頁版）
1. 將解壓縮後的 7 個檔案全部上傳到 GitHub Repository 根目錄。不要只上傳 ZIP 檔。
2. 在 Repository 的 **Settings → Pages**。
3. 在 **Build and deployment** 中，Source 選 **Deploy from a branch**。
4. Branch 選 `main`，資料夾選 `/(root)`，按 **Save**。
5. 等待 GitHub Pages 顯示網站網址，通常格式是 `https://帳號.github.io/Repository名稱/`。

如果沒有看到 Pages 設定，請先確認 Repository 的設定與 GitHub 方案支援情況。公開 Repository 可使用 GitHub Free 的 GitHub Pages。

## 資料更新方式與限制
- 每次打開網站或按「更新畫面」時，瀏覽器會直接向 Open-Meteo 查詢週末天氣；資料並非背景每日排程抓取。景點清單會先立即顯示，天氣結果稍後更新，不會等待天氣 API 才顯示整頁。
- 天氣資料需標示來源。Open-Meteo 免費 API 一般適用非商業用途，無需 API key；請遵守其使用條款與 CC BY 4.0 資料授權。
- 景點資訊與時間表是內建的規劃範例，不會自動抓取最新營業時間、步道管制或活動資訊。出發前請確認官方公告。
- 近期季節活動請透過頁面上的觀光署開放資料入口與搜尋連結查證；本簡易版不會捏造尚未核實的活動。
- Google Maps 顯示的交通時間與實際路況、班次可能不同。

## 常見問題
**網站可以打開但天氣顯示無法連線？** 檢查網路、重新按「更新畫面」，或稍後再試。每個天氣請求最多等待 8 秒；即使天氣服務暫時失敗，內建景點仍可瀏覽。

**為什麼畫面不再使用網路字型？** 為避免 Google Fonts 載入失敗時造成字型閃動，已改用裝置內建中文字型。網站插畫使用本機 CSS/SVG，不依賴外部圖片網址。

**修改程式後如何更新網站？** 在 GitHub Repository 開啟對應檔案，點選鉛筆圖示編輯後按 Commit changes；或重新上傳修改後的檔案。GitHub Pages 會重新發布。

**為什麼不含 package.json、server.js、render.yaml？** GitHub Pages 只需要靜態網頁檔案。移除後端檔案是為了降低初次部署難度。
