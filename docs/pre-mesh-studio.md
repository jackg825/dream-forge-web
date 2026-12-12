# DreamForge 公仔工作室

## 本次交付

1. 首頁或 `/zh-TW/generate/` 選一張照片。選照、備註和拆圖在分頁記憶體內處理，重新整理或關閉前先下載。
2. 複製工作室產生的指令，連同原照交給使用者自己的 Codex。網站不取得 Codex 登入資料，也沒有訂閱額度代理服務。選擇外部工具後，其上傳及用量依該工具處理。
3. 匯入 1024 至 4096 像素、邊長為偶數的正方形四面圖。上排為正面及背面，下排為朝左及朝右。程式只檢查尺寸、依固定位置分割，不自動判斷方向或模型是否可印。
4. 核對配件與輪廓。可替換單一視圖。ZIP 內含四張圖及 manifest，範例另有授權。原照和文字備註不放入 ZIP。
5. `?mode=cloud` 是獨立的點數流程。它從登入上傳開始，不會自動接收本機草稿或從 ZIP 開始建模。既有雲端作品可從記錄重開。

## 實測素材

實測採用 Codex 內建圖片生成與 ChatGPT 登入的 Codex CLI，沒有傳入 OpenAI API key。使用原照及四面圖作為附件，讓 `gpt-6.3-astra` 以 `xhigh` 逐面比對。首張 1254 × 1254 圖的方向正確，但背面的尾巴下垂，和側面上翹不一致。因此再用背面及側面做單面修正。範例各面 627 × 627 像素，細節仍有推測成分。

- [原照](../app/public/studio/pip-source.webp) · [正面](../app/public/studio/pip-front.webp) · [背面](../app/public/studio/pip-back.webp) · [朝左](../app/public/studio/pip-left.webp) · [朝右](../app/public/studio/pip-right.webp)
- [作者、調整與 CC BY-SA 2.0 授權](../app/public/studio/credits.txt)

### 範例設計指令

```text
Generate ONE square, edge-to-edge 2 by 2 orthographic four-view character turnaround sheet for 3D reconstruction, from the supplied photograph. Exactly four views of ONE identical collectible, one fully visible figurine centered in each equal quadrant, on seamless PURE WHITE with no labels, lines, borders, extra objects, people, hands or text. Precisely aligned, no overlapping quadrants. Upper left front head-on, upper right straight rear showing the animal's back and tail, bottom left true side profile with nose pointing LEFT on screen, bottom right true opposite profile nose pointing RIGHT on screen. Neutral eye-height orthographic product camera, no 3/4 views or perspective. Each figurine fills around 84% of its square, generous clearance around paws, head, bags and tail, identical baseline and height.
Design one irresistible, premium Japanese designer vinyl miniature of the golden retriever in the reference photo. Standing on all four stout paws, playful oversized fluffy head, glossy round dark eyes with fine highlights, a big charcoal nose, tongue peeking out in a smile, sculpted silky caramel ears and layered golden locks, buttery cream muzzle and chest. Tactile, matte hand-sculpted fur in a few confident chunky flowing shapes. Chunky feathery tail curved upward behind, attached, consistent. Keep the striking red hiking saddle backpack, black edging, white stripe across each side pocket, mustard-yellow top lacing and small turquoise hanging tag at the chest. No loose leash, no logos, no base. Same silhouette, pose, limbs, fur colors, and backpack details all four angles. Soft, even white studio light, clean vivid pigment, a faint contact shadow under paws only. Render as a meticulously crafted physical 3D art toy. This is concept art; make all four items the SAME toy rotated in place.
```

### 背面修正指令

```text
Edit only the first image, using the second side view as the target for the shape of the tail. Produce ONE perfectly square rear view on seamless pure white, same exact framing, view, pose, doll and backpack. Fix the tail so it is held straight UP from the base and curls forward toward the head as in second photo; fluffy cream tip reaches about ear height. We should see its thick upright furry plume from behind, obscuring the middle of the backpack, and the back of his hind legs and rump visible below tail. Keep sculpture identical otherwise. Exact straight-on back view of one figurine, no side view, room around the subject, no text.
```

## 下一階段驗收

以單隻寵物紀念公仔為第一批樣品，先測「像不像、願不願意確認設計」。記錄每件通過所需的重試次數、人工修正時間與每個供應商的成本。比較生成方案時固定同一組四面圖與尺寸。以 Blender 檢查接地、薄弱部位、封閉網格、材質及實際比例，再交由指定列印服務打樣檢查色差、支撐與包裝。確認實際製作、重印、運送和人工成本後才設定實體報價。首版不開放付款或自動送印。

## 驗證

使用 Node 22 在根目錄執行。

```sh
npm --prefix app run lint
node --test app/tests/*.test.mjs
npm --prefix app run build
npm --prefix functions run build
npm --prefix functions test
git diff --check
```

手動核對手機與桌機的選照、拒絕非方形拼圖、拆圖、單面替換與 ZIP。後台測試請用隔離的測試帳戶或模擬資料，包含變更前取消、折抵超額、切換會員、重新整理、篩選、出貨追蹤和價格確認。正式站訪客應被導向登入。
