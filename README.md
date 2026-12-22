# AgentBoard V2

**繁體中文** · [English](README.en.md) · [開發與測試](V2.md) · [更新紀錄](CHANGELOG.md) · [MIT](LICENSE)

AgentBoard 讓產品、設計、工程、QA 與 AI Agent 一起規劃里程碑、追蹤工單、檢視設計與驗收每次建置. 此分支為本機開發預覽版.

![以虛構麵包店 Forno Natale 示範工單、狀態、負責人與到期日](assets/agentboard-v2-tickets.png)

<a id="install-the-service"></a>

## 啟動 V2

準備 Git、Docker Compose 和 OpenSSL. 首次使用請在新目錄安裝, 讓 V1 保留自己的設定與資料. 已在 V2 專案根目錄時, 直接執行最後兩行.

```sh
git clone --branch develop/agentboardV2 --single-branch https://github.com/CJsGit-tech/AgentBoard.git AgentBoard-V2
cd AgentBoard-V2
./scripts/setup.sh
docker compose -p agentboard-v2 ps
```

開啟 [AgentBoard V2](http://127.0.0.1:8180/#projects). 右上角可切換繁體中文與英文. 設計預覽使用 8181. 首次啟動會建立獨立資料庫與 `.local/db_password`, 請妥善保留密碼檔. 執行 `docker compose -p agentboard-v2 stop` 可停機並保留資料.

## 用麵包店預訂網站走一次流程

1. **新增專案**. 名稱填 Forno Natale, 說明填「顧客可選擇 Panettone 口味、數量和取貨日, 預訂後到店取貨」. 儲存後點專案名稱.
2. **角色與文件**. 建立設計師、前端工程師和 QA 角色, 填寫各自的指示與技能. 在文件記錄兩種口味、單價、庫存及可取貨日期.
3. **設計畫布**. 先設計商品卡, 再組成預訂頁. 確認變更應套用到共用元件或單一實例. 將預覽修改交給 Agent 產生新草稿.
4. **里程碑與工單**. 建立「商品與口味選擇」里程碑, 加入「切換口味與更新小計」工單. 在規劃檢視調整分組. 執行中的工單不能移出.
5. **品質與發版**. 建立功能檢查表, 填寫版本與時間. 先確認庫存足夠, 再驗證選兩個商品時小計等於兩倍單價. 缺少條件時標記跳過, 補齊後補測. Agent 與人工分欄記錄, 人工未通過時填寫回饋, 可另建 Bug 工單.
6. **發版驗收**. 選齊同一建置的功能檢查表, 核對設計基準與回復計畫. 所選範圍的必要項目須全部通過才能核准. 核准會鎖定紀錄, 部署和回復須另行執行.

## 連接 Codex 或 Claude Code

依 [AgentBuild V2 連線指南](skills/agentbuild-v2/references/connection.md) 安裝技能並另行註冊 `scripts/agentboard-v2-mcp`. 寫入前確認同一個服務可用 `list_records` 讀取專案, 並提供 `get_qa` 與 `qa_action`.

限可信任的本機環境使用. 本機 HTTP 介面沒有個別使用者認證, 角色指示與技能也無法強制隔離工具權限.

[舊版 V1 文件](README.v1.md)
