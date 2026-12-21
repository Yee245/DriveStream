# DriveStream v3.0 — PS Vita 藍調風格 (手機直向 / 電腦橫向自適應)

## v3.0 重大升級
- **PS Vita Music App 藍調視覺**：深海藍流動絲帶波浪背景、經典半透明光條選中效果、水滴狀曲目編號徽章、3D 傾斜專輯封面與倒影、發光圓球進度條、立體光澤播放按鍵與左下／右下圓形角落功能鈕。
- **真正解決背景接歌卡頓與空白太久**：
  - 升級 `sw.js` 為 **HTTP Byte-Range 即時串流代理 (`/drive-stream/:id`)**，瀏覽器 `<audio>` 直接邊播邊串流 Google Drive 音訊，不再等整首歌下載完才播，換歌幾乎零空白。
- **修正背景接歌後通知欄消失**：
  - 通知欄封面全面改用 **Data-URI PNG**（取代會讓 Android/iOS 系統媒體欄失效的 `blob:` 網址），並在每次 `playing` 事件強制維持 `mediaSession.playbackState = 'playing'` 與同步進度條。
- **手機直向 / 電腦橫向自適應**：
  - 手機直向：3D 景深滑動切換選單與清單、全螢幕直向播放頁支援左右滑封面切歌。
  - 電腦橫向：完整還原 PS Vita 左側 3D 傾斜選單＋右側清單，以及雙欄播放介面。

## 如何更新 GitHub Pages 版本
1. 解壓縮 `drivestream-vita-v3.zip`，將 `drivestream-pwa` 裡的檔案直接覆蓋推上你的 GitHub Repository（確認 `index.html`、`sw.js`、`styles.css`、`app.js`、`manifest.webmanifest`、`icons/` 都在最外層）。
2. 等待約 1 分鐘讓 GitHub Pages 部署完成。
3. 在手機上打開 DriveStream → 進入 **「連線與設定」** → 點最下方的 **「更新快取」**，畫面自動重載後即可切換到 v3.0（原有的 Client ID、最愛與播放目錄都會完整保留）。
