# 🍌 Banana Clean - Gemini 浮水印完美移除工具

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Chrome Web Store](https://img.shields.io/badge/Chrome--Extension-v2.1.3-blue.svg)](#)
[![Aesthetics: Premium](https://img.shields.io/badge/Aesthetics-Premium-gold.svg)](#)

專為 **Google Gemini** 與 **Google AI Studio** 設計的專業級 Chrome 擴充功能。採用先進的 **像素級反向 Alpha 混合（Reverse Alpha Blending）演算法**，能在您下載圖片的瞬間，以純數學公式精準重建被遮罩覆蓋的像素，無損且完美還原圖像，告別粗糙的 AI 塗抹與模糊處理。

---

## ✨ 核心特色 (Key Features)

* **🎨 數學級完美還原 (Pixel-Perfect Recovery)**
  不同於市面上傳統的 AI 塗抹或局部模糊技術，本工具採用精確的**反向 Alpha 混合公式**。透過高精度的浮水印透明度遮罩，直接計算出被浮水印覆蓋前的原始像素值，實現真正的**無損還原**。
  
* **🔒 100% 本地端處理 (100% Local & Private)**
  所有運算與影像重構皆在您的瀏覽器本地端進行（利用 HTML5 Canvas 與 Uint8ClampedArray 像素操作）。**絕不上傳任何圖片至第三方伺服器**，極速響應的同時確保隱私萬無一失。

* **⚡ 雙平台無縫支援 (Dual Platform Support)**
  完整攔截並優化以下平台所產生的生成式圖片：
  * **Gemini** (`gemini.google.com`)
  * **Google AI Studio** (`aistudio.google.com`)

* **📐 智慧維度檢測與自適應 (Smart Multi-Mask Detection)**
  支援根據圖片尺寸自動適配多種浮水印遮罩（48px、96px、160px等），不論是舊版浮水印還是新版地區型浮水印，皆能精確定位並瞬間移除。

* **⚙️ 靈活格式與裁切 (Custom Formats & Presets)**
  內建精美、高質感的 Dark Mode 儀表板，支援：
  * **格式轉換**：支援匯出為 PNG、高壓縮比 WEBP 或高品質 JPEG。
  * **智能裁切**：預設多種社交平台熱門比例，下載時直接完成裁切。

---

## 🛠️ 技術原理與數學公式 (Technical & Mathematical Principles)

Google 在產生圖片時，會在右下角套用一個特定的浮水印標誌（LogoValue 約為 255 亮色）。
其混合公式為：

$$\text{Watermarked} = \text{Original} \times (1 - \alpha) + \text{LogoValue} \times \alpha$$

其中 $\alpha$ 為該像素點的浮水印遮罩透明度。

### 🚀 反向混合還原公式 (Reverse Alpha Blending)

本擴充功能透過精確的灰階遮罩反向推導出 $\alpha$ 值，並使用下列公式在本地還原原始像素：

$$\text{Original} = \frac{\text{Watermarked} - \alpha \times \text{LogoValue}}{1 - \alpha}$$

為了避免 $\alpha \to 1.0$ 時發生除以零的錯誤，演算法設置了嚴格的閾值保護（$\text{MaxAlpha} = 0.99$），並對邊緣像素進行了 Clamp 限制，保證邊緣過渡極其平滑自然。

---

## 📦 安裝步驟 (Installation)

目前本專案已完全解除付費限制，下載即可直接啟用 Pro 所有功能。

1. **下載本專案**：
   點擊右上角的 `Code` -> `Download ZIP` 並解壓縮，或使用 Git 複製：
   ```bash
   git clone https://github.com/Yu817/remove-banana-watermark.git
   ```

2. **開啟開發者模式**：
   在 Chrome 瀏覽器網址列輸入 `chrome://extensions/` 進入擴充功能管理頁面，並勾選右上角的**「開發人員模式」**。

3. **載入擴充功能**：
   點擊左上角的**「載入未封裝項目」**，並選擇本專案解壓縮後的根目錄資料夾。

4. **完成啟用**：
   開啟 [Gemini](https://gemini.google.com) 或 [AI Studio](https://aistudio.google.com)，當您點擊圖片下載按鈕時，浮水印將會自動被移除，享受極簡無瑕的圖片！

---

## 📂 專案架構 (Repository Structure)

```text
├── _locales/              # 國際化語系資源 (支援英文及繁體中文)
├── background/
│   ├── background.js      # Service Worker: 控制後台事件、徽章、分析與下載命名
│   └── product-metrics.js # 本地產品指標與統計模組
├── content/
│   ├── algorithm.js       # 核心運算：Canvas 影像處理與反向 Blending 演算法
│   ├── bridge.js          # MAIN ↔ ISOLATED 雙向安全通訊橋梁
│   ├── bulk-download.js   # 批次下載處理核心
│   ├── content.js         # 前台主要攔截與 Fetch 代理
│   ├── download-intent.js # 下載意圖監聽器
│   ├── download-url.js    # Gemini 圖片下載 URL 匹配器
│   └── masks.js           # 浮水印遮罩 Base64 數據
└── popup/
    ├── popup.html         # 精美 Dark Mode 控制面板
    └── popup.js           # 面板互動控制器
```

---

## 📝 開發與測試 (Development & Testing)

本專案附帶了完整的測試套件，可用於驗證演算法與數據模組的正確性：

```bash
# 執行所有單元測試
node content/download-intent.test.js
node content/remote-config.test.js
node content/download-url.test.js
node background/product-metrics.test.js
node content/algorithm.test.js
```

---

## 📄 開源授權 (License)

本專案採用 [MIT License](LICENSE) 授權。
歡迎自由分發、修改並使用。
