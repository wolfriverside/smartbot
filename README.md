# SmartBot

SmartBot 是在本機執行的互動式助理，提供文字與語音聊天、即時天氣、鏡頭追蹤的虛擬角色，以及選用的 Arduino 機械手臂控制。

## 系統架構

```mermaid
flowchart LR
    UI["瀏覽器：React、Zustand、MediaPipe"]
    VITE["Vite：HTTPS 與 API 代理"]
    API["Express：聊天、天氣與硬體 API"]
    DB[("PostgreSQL：聊天與天氣紀錄")]
    LLM["Ollama：聊天與動作辨識"]
    CWA["中央氣象署開放資料"]
    HW["Express 硬體服務"]
    ARM["Arduino 機械手臂"]

    UI <-->|"同來源 /api"| VITE
    VITE <-->|"127.0.0.1:3001"| API
    API <--> DB
    API <--> LLM
    API -->|"定時取得觀測資料"| CWA
    API -->|"本機 HTTP 備用路徑"| HW
    HW -->|"USB 序列埠"| ARM
    UI -.->|"Web Serial 直連"| ARM
```

| 位置 | 用途 |
| --- | --- |
| `src/components/`、`src/hooks/`、`src/store/` | 介面、裝置與聊天流程、Zustand 狀態 |
| `server/index.js`、`server/routes/`、`server/middleware/` | API 入口、路由與驗證 |
| `server/services/`、`server/config/`、`server/db.js` | 聊天與天氣邏輯、設定與資料庫 |
| `server/hardware.js`、`arduino_arm_controller/` | 本機硬體服務與 Arduino 韌體 |

## 本機啟動

準備 Node.js（建議 22.13 以上的 LTS 版本）、npm、PostgreSQL 與 Ollama。使用內附的 PostgreSQL 設定時需安裝 Docker。

1. 在專案根目錄執行 `npm ci`，以 [`.env.example`](.env.example) 建立本機 `.env`。
2. 已有 PostgreSQL 時，填入 `DATABASE_URL`。使用 Docker Compose 時，在 `.env` 填入自訂的 `POSTGRES_PASSWORD`，並將 `DATABASE_URL` 設為 `postgresql://admin:<密碼>@127.0.0.1:5432/smartbot_db`（特殊字元需 URL 編碼），再執行 `docker compose up -d postgres`。沿用既有 Docker volume 時，請填入資料庫原有的密碼。
3. 啟動 Ollama，執行 `ollama pull llama3.1:8b`。使用獨立的動作辨識 API 時，再執行 `ollama pull gemma3:latest`。
4. 開兩個終端機，分別執行 `npm run server` 與 `npm run dev`。使用 Vite 印出的 HTTPS 網址開啟介面。主後端可透過 `http://127.0.0.1:3001/health` 檢查。
5. 需要由後端控制 Arduino 時，在 `.env` 填入對應的 `ARDUINO_PORT`，另開終端機執行 `npm run hardware`。支援 Web Serial 的瀏覽器也可透過介面直接連線。同一個序列埠一次由一個程式使用。

`CWA_API_KEY` 用於更新天氣。`API_SECRET` 有值時，Vite 代理會替 API 請求加入 Bearer token。實際設定請放在本機 `.env`。

### Arduino 韌體

板型為 Arduino UNO R4 Minima。Windows 的 `npm run arduino:build` 與 `npm run arduino:upload` 需要本機的 `bin/arduino-cli.exe`、`arduino:renesas_uno` 核心和 `Servo` 函式庫。上傳指令預設使用 `COM3`，請依實際序列埠調整。

## 驗證與部署

- `npm run lint` 執行程式碼檢查。
- `npm run build` 將前端打包到 `dist/`。
- GitHub 儲存庫用於原始碼版本控制。完整應用需能執行 Express 並連到 PostgreSQL 與 Ollama 的環境。正式部署時，應由同來源的反向代理提供前端檔案並轉送 `/api`。
