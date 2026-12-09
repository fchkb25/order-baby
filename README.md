# 點餐寶貝

打字點餐，把手機拿給店員看，不用開口。純前端 PWA，沒有後端，所有資料只存在使用者自己的手機（localStorage）。

## 功能
- 自由打字點單＋自訂常用片語（點一下插入游標位置）＋常點
- 「給店員看」：全螢幕白底黑字點餐卡，字級自動放到最大；往左滑是結帳頁
- 結帳頁：手機條碼載具（Code39）、會員電話大字、公司統編（每次結帳另外決定要不要打）
- 載具、電話、統編輸入時即時驗證（統編用財政部檢查碼規則，可被 5 整除）
- 出示時保持螢幕不關（Wake Lock）；第一次出示條碼時提醒調亮螢幕
- 匯出／匯入 JSON 備份；離線可用（Service Worker）

## 檔案
| 檔案 | 內容 |
|---|---|
| `index.html` | 畫面結構 |
| `styles.css` | 樣式（App 跟隨深淺色，點餐卡永遠白底） |
| `app.js` | 主程式 |
| `lib.js` | Code39 條碼、載具／統編／電話驗證（純函式） |
| `sw.js` | 離線快取：先用快取打開，背景更新。**改了檔案要把 `VERSION` 加一** |
| `manifest.webmanifest`、`icons/` | 加到主畫面用 |

## 本機測試
ES module 不能用 `file://` 開，要用伺服器：

```bash
python3 -m http.server 8795
```

## 部署到 GitHub Pages
把整個資料夾推到一個 repo，Settings → Pages 選 main 分支根目錄即可。需要 HTTPS 才能用 Service Worker 和加到主畫面。
