import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 折線圖 {#line-graph}

折線圖是 AdvantageScope 的預設檢視畫面，同時支援連續（數值）與離散欄位。

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="折線圖示範" />

_上圖所示為英文介面。_

## 檢視器面板 {#viewer-pane}

將游標移至主圖表上方並上下捲動即可縮放，也可以按住 `Shift` 拖曳來選取範圍。在支援的裝置上可透過水平捲動左右移動，或直接在圖表上按住左鍵拖曳。在即時連線狀態下，向左捲動會解除鎖定目前時間，向右捲動到底則會重新鎖定目前時間。

點擊圖表可選取時間點，按右鍵則可取消選取；圖例中會顯示各欄位在該時間點的數值。選取的時間會在所有分頁間同步，方便你快速在其他分頁中定位到相同時間。

:::tip
圖表上會疊加顯示選取時間與游標懸停時間之間的差值，方便測量時間區間。時間戳記的顯示格式會依據[時間戳記](/more-features/timestamps)偏好設定而定。
:::

## 控制面板 {#control-pane}

將欄位拖曳到左側、右側或離散三個區段之一即可開始使用。點擊 X 按鈕可移除欄位，點擊眼睛圖示或雙擊欄位名稱則可暫時隱藏。若要移除所有欄位，請點擊軸標題旁的三個點，再選擇 `全部清除`。在清單中拖曳欄位即可重新排序。

點擊彩色圖示或在欄位名稱上按右鍵，就能自訂各欄位的顏色與線條樣式。

數值欄位支援三種顯示樣式：

- **階梯線（預設）：** 保持每個數值固定不變，直到下一次變更。
- **平滑曲線：** 以直線段連接記錄的取樣點。
- **點圖：** 將每筆記錄的取樣繪製為獨立的點。請注意，僅在數值變更時才發布資料的來源（例如預設的 NetworkTables）只會在數值變更的位置顯示點。

離散欄位支援三種顯示樣式：

- **條紋（預設）：** 將每個數值顯示為帶有文字標籤的著色水平條。
- **圖表：** 繪製帶有文字標籤的階梯狀二進位或狀態輪廓。
- **取樣：** 為每筆記錄的取樣繪製一條垂直刻度線（數值變更時為全高刻度線，重複數值時為較短刻度線），方便觀察發布頻率與資料中斷情況。

:::tip
要疊加機器人模式（自動、遙控或測試模式），請點擊「離散欄位」旁的三個點，再點擊「顯示機器人模式」。

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="機器人模式疊加顯示" />

_上圖所示為英文介面。_
:::

### 調整軸 {#adjusting-axes}

預設情況下，每個軸會根據可見資料自動調整範圍。若要停用自動調整並將範圍鎖定在目前的最小值與最大值，請點擊軸標題旁的三個點，再選擇 `鎖定軸`。若要手動調整範圍，請選擇 `編輯範圍...` 並輸入所需數值。

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="編輯軸範圍" height="250" />

_上圖所示為英文介面。_

### 積分與微分 {#integration-and-differentiation}

AdvantageScope 可自動對數值進行積分或微分，時間差一律以秒為單位計算。點擊軸標題旁的三個點後，選擇 `微分` 或 `積分` 即可套用。

:::info
導數是利用相鄰取樣的[有限差分](https://zh.wikipedia.org/wiki/%E5%B7%AE%E5%88%86)計算。積分會計算所顯示曲線下方的面積：`階梯線`欄位採用[左黎曼積分](https://zh.wikipedia.org/wiki/%E9%BB%8E%E6%9B%BC%E5%92%8C)（即使省略了重複取樣也能得到精確結果），而`平滑曲線`與`點圖`欄位則採用[梯形法積分](https://zh.wikipedia.org/wiki/%E6%A2%AF%E5%BD%A2%E5%85%AC%E5%BC%8F)。
:::

## 警示 {#alerts}

將警示群組拖曳到「離散欄位」區段，即可將 WPILib [警示 (Alerts)](https://docs.wpilib.org/en/stable/docs/software/telemetry/persistent-alerts.html) API 的資料視覺化，範例如下所示。

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="警示視覺化" />

## 指令 {#commands}

將已記錄的 `Scheduler` 欄位拖曳到「離散欄位」區段，即可將 WPILib Commands v3 `Scheduler` 的資料視覺化。執行中的指令會以時間軸區塊呈現，巢狀子指令會分組顯示在父指令內部，並標註每個指令的名稱與機構需求。圖例會顯示在選取時間或游標懸停時間下作用中的指令數量。

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="指令視覺化" />

_上圖所示為英文介面。_

點擊彩色圖示或在欄位名稱上按右鍵，即可自訂視覺化呈現方式：

- **深度：** 依巢狀深度篩選指令（`全部`、`僅限根指令`、`深度 1`、`深度 2` 或 `深度 3`）。
- **最短持續時間：** 隱藏短於所選門檻的指令（`無`、`20 毫秒`、`50 毫秒`、`100 毫秒`、`250 毫秒`、`500 毫秒` 或 `1 秒`）。
- **需求：** 篩選為 `全部`、`有需求` 或 `無需求`。
- **配色方案：** 可選擇 `依機構`（單一機構的指令會依各自機構套用固定顏色，無需求或有多個需求的指令則使用中性色）、`依深度` 或 `依執行順序` 為指令著色。
- **顯示邊框：** 切換是否顯示指令區塊周圍的邊框（`是` 或 `否`）。
- **預設指令：** `顯示` 或 `隱藏` 預設指令（隱藏時也會一併排除預設指令的子指令）。

若要發布排程器資料，請定期將 `Scheduler.getDefault()` 以 protobuf 格式記錄下來：

<Tabs groupId="library">
<TabItem value="wpilib-java" label="WPILib (Java)" default>

```java
periodic() {
  Telemetry.log("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
<TabItem value="advantagekit" label="AdvantageKit">

```java
periodic() {
  Logger.recordOutput("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
</Tabs>
