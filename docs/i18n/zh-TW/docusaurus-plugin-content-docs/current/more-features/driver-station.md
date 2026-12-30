---
sidebar_position: 3
sidebar_label: "🎮 FIRST 駕駛站"
---

# 🎮 _FIRST_ 駕駛站 {#first-driver-station}

AdvantageScope 與 [*FIRST*® 駕駛站 (_FIRST_ Driver Station)](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) 緊密整合，讓比賽即時監控與賽後日誌分析更加輕鬆。你既可以直接在 _FIRST_ 駕駛站中使用（透過 [AdvantageScope Lite](/more-features/advantagescope-lite)），也可以透過 AdvantageScope 桌面應用程式操作。

## 從駕駛站開啟 AdvantageScope {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) 已內建於 _FIRST_ 駕駛站中，不需要另外安裝。若要開啟，請點擊 _FIRST_ 駕駛站中的 ⚙️ 圖示並選擇 **Open Log Viewer in Browser**，或直接前往 `http://localhost:6768/ascope`。

<img src="/img/tutorials/taking-control-1.webp" alt="從 FIRST 駕駛站開啟 AdvantageScope Lite" />

從 _FIRST_ 駕駛站啟動後：

- AdvantageScope 會自動即時連線到駕駛站，並以[預設駕駛站佈局](#default-layout)開啟。
- 你可以從 `檔案` > `開啟日誌...` 開啟已儲存的駕駛站 `.wpilog` 檔案，也可以將外部駕駛站日誌檔案直接拖放到視窗中開啟。
- 隨時可透過 `分頁` > `重設為預設佈局` 將佈局還原為預設值。
- 你可以在 `應用程式` > `設定語言` 中變更介面語言；若駕駛站啟用了 **強制英文** 設定，介面也會自動套用該設定。

## 使用桌面應用程式 {#desktop-application}

AdvantageScope 桌面應用程式完整支援駕駛站即時資料與已儲存的駕駛站日誌：

- 與 _FIRST_ 駕駛站執行於同一台電腦時，點擊 `檔案` > `連線到駕駛站`（或在 macOS 上按 `Ctrl+Option+Shift+K` / 在 Windows 與 Linux 上按 `Ctrl+Alt+Shift+K`），無須任何設定即可即時接收 DS 診斷資料。
- 即時連線到 _FIRST_ 駕駛站或開啟其錄製的 `.wpilog` 檔案時，程式會自動詢問是否要使用具有預設駕駛站佈局的獨立視窗（或重複使用現有的 DS 佈局視窗）。
- 任何桌面視窗都可以透過 `檔案` > `重設為 DS 佈局` 手動切換為駕駛站佈局。
- 透過 `檔案` > `新增日誌...` 可將駕駛站日誌與機器人上的 `.wpilog` 檔案合併，並自動對齊時間戳記，讓你直接將機器人遙測資料與網路指標、電池電壓或 FMS 事件進行對照。詳細操作請參閱 🕹️ [掌握控制](/tutorials/taking-control) 教學。

## 預設駕駛站佈局 {#default-layout}

內建的駕駛站佈局包含多個預先設定的分頁，專門對應 _FIRST_ 駕駛站所記錄的欄位，並為常見訊號提供清楚易讀的別名。

:::tip
為了讓初始畫面保持簡潔，數個分頁中包含**預設隱藏**的額外診斷欄位。點擊來源清單中任何隱藏欄位旁的眼睛圖示，即可切換顯示。
:::

### 概覽 {#overview}

**概覽**分頁是一個 📉 [折線圖](/tab-reference/line-graph)，提供整場比賽中機器人健康狀態的整體摘要。左側座標軸繪製電池電壓（`0–20 V`），右側座標軸繪製機器人 CPU 使用率（`0–100%`）。底部的離散欄位會標示機器人狀態、欠壓保護 (brownout)、Watchdog 故障、緊急停止、FMS 連線狀態，以及依嚴重程度分組的啟用中駕駛站警示。

<img src="/img/more-features/driver-station/zh-TW/driver-station-1.webp" alt="預設駕駛站佈局中的概覽分頁" />

### 主控台 {#console}

**主控台**分頁是綁定至 `DS:/Dscomm/Console` 的 💬 [主控台](/tab-reference/console) 檢視，顯示機器人主控台輸出與駕駛站事件訊息。預設已啟用警告與錯誤醒目提示，並完整支援 [ANSI 跳脫序列](/tab-reference/console#ansi-formatting)。點擊任何一行，即可將所有分頁的同步時間軸跳轉至該時間戳記。

<img src="/img/more-features/driver-station/zh-TW/driver-station-2.webp" alt="預設駕駛站佈局中的主控台分頁" />

### 電源 {#power}

**電源**分頁是一個 📉 [折線圖](/tab-reference/line-graph)，聚焦於耗電量與電壓穩定度。左側座標軸顯示電池電壓（`0–20 V`），右側座標軸顯示全部 24 個配電通道的電流（`0–80 A`），底部則有欠壓保護與高電壓電池警告的離散指標。

<img src="/img/more-features/driver-station/zh-TW/driver-station-3.webp" alt="預設駕駛站佈局中的電源分頁" />

### 通訊 {#communication}

**通訊**分頁是一個 📉 [折線圖](/tab-reference/line-graph)，用於診斷駕駛站、機器人、無線電與 FMS 之間的網路狀態。左側座標軸繪製封包往返時間（`ms`），右側座標軸繪製遺失封包數，底部的離散軌道則追蹤機器人 TCP 連線、機器人程式碼就緒狀態與 FMS 連線。FMS 往返時間、FMS 遺失封包，以及機器人／無線電／FMS 的 Ping 可達性也已預先載入，並預設隱藏。

<img src="/img/more-features/driver-station/zh-TW/driver-station-4.webp" alt="預設駕駛站佈局中的通訊分頁" />

### 系統 {#system}

**系統**分頁是一個 📉 [折線圖](/tab-reference/line-graph)，用於監控機器人控制器與駕駛站電腦的運算與記憶體資源。左側座標軸顯示機器人 CPU、DS CPU 與 DS 記憶體使用率（`0–100%`），右側座標軸顯示機器人可用記憶體（`GB`）。DS 電池電量與機器人可用儲存空間已預先載入，並預設隱藏。

<img src="/img/more-features/driver-station/zh-TW/driver-station-5.webp" alt="預設駕駛站佈局中的系統分頁" />

### CAN {#can}

**CAN** 分頁是一個 📉 [折線圖](/tab-reference/line-graph)，在左側座標軸顯示 **CAN 匯流排 0** 至 **CAN 匯流排 4** 的使用率（`0–100%`），讓你輕鬆發現在機構高負載運作時的匯流排飽和或流量尖峰。

<img src="/img/more-features/driver-station/zh-TW/driver-station-6.webp" alt="預設駕駛站佈局中的 CAN 分頁" />

### 搖桿 {#joysticks}

**搖桿**分頁是 🎮 [搖桿](/tab-reference/joysticks) 檢視，可重播即時或已記錄的控制器輸入。插槽 0 與 1 預設為**通用搖桿**（插槽 2–5 預設為**無**），你可以將任何插槽切換為特定控制器佈局，例如 Xbox 或 PlayStation 控制器。

<img src="/img/more-features/driver-station/zh-TW/driver-station-7.webp" alt="預設駕駛站佈局中的搖桿分頁" />

### 電池統計 {#battery-stats}

**電池統計**分頁是 📊 [統計資料](/tab-reference/statistics) 檢視，顯示日誌中所有**已啟用**時段內電池電壓的分佈直方圖（`0–20 V`，組距 `0.5 V`）與摘要指標。

<img src="/img/more-features/driver-station/zh-TW/driver-station-8.webp" alt="預設駕駛站佈局中的電池統計分頁" />

### 使用率統計 {#utilization-stats}

**使用率統計**分頁是 📊 [統計資料](/tab-reference/statistics) 檢視，顯示**已啟用**時段內機器人 CPU 與 DS CPU 使用率的分佈直方圖（`0–100%`，組距 `5%`）與摘要指標，同時預先載入並預設隱藏 **CAN 匯流排 0** 至 **CAN 匯流排 4**。

<img src="/img/more-features/driver-station/zh-TW/driver-station-9.webp" alt="預設駕駛站佈局中的使用率統計分頁" />
