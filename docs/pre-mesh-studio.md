# DreamForge 公仔工作室

## 本次交付

1. 首頁或 `/zh-TW/generate/` 選一張照片。選照、備註和拆圖在分頁記憶體內處理，重新整理或關閉前先下載。
2. 複製工作室產生的指令，連同原照交給使用者自己的 Codex。網站不取得 Codex 登入資料，也沒有訂閱額度代理服務。選擇外部工具後，其上傳及用量依該工具處理。
3. 匯入 1024 至 4096 像素、邊長為偶數的正方形四面圖。上排為正面及背面，下排為朝左及朝右。程式只檢查尺寸、依固定位置分割，不自動判斷方向或模型是否可印。
4. 核對配件與輪廓。可替換單一視圖。ZIP 內含四張圖及 manifest，範例另有授權。原照和文字備註不放入 ZIP。
5. `?mode=cloud` 是獨立的點數流程。它從登入上傳開始，不會自動接收本機草稿或從 ZIP 開始建模。既有雲端作品可從記錄重開。

## 實測素材

以 Champ 的原照為參考，用 Codex 內建 imagegen 把牠設計成圓臉、短腿、背著紅背包的幼犬公仔。一次生成 1254 × 1254 像素的四面圖，等分裁出四張 627 × 627 像素的 WebP。左右依畫面朝向命名。這組圖供造型確認，尚未建模或試印。

- [原照](../app/public/studio/pip-source.webp) · [正面](../app/public/studio/pip-front.webp) · [背面](../app/public/studio/pip-back.webp) · [朝左](../app/public/studio/pip-left.webp) · [朝右](../app/public/studio/pip-right.webp)
- [作者、調整與 CC BY-SA 2.0 授權](../app/public/studio/credits.txt)

### 範例設計指令

```text
Make a charming original designer toy of Champ, the golden retriever with a bright red trekking backpack in this reference photo. This should be an extremely cute, tiny baby puppy, reimagined as a beautifully designed Japanese blind-box vinyl collectible, an irresistibly sweet keepsake that makes people smile instantly even when seen as a tiny phone thumbnail. Use the photo for the coat colors and gear only. Radically exaggerate the baby's proportions: a huge, almost spherical buttercream-and-honey golden head with a single sculpted three-lobed forelock, low wide-set enormous glossy dark chocolate eyes (clear white twinkling dot highlights), tiny bean-shaped black nose, soft short rounded ivory muzzle, plump cheeks with subtle peach blush, little curved smiling mouth with the tip of a tiny pink tongue peeking out. Big floppy caramel ears framing the round face like soft dumplings. Very short compact potato-shaped plump body, chubby stubby legs and oversized rounded puppy paws. Head is about 60% of total height. Proudly standing on all four feet, energetic and cheerful. Thick short fluffy tail with a cream tip curled UP over rump in ALL views. A miniature vermilion-red saddle backpack with black trim, single ivory stripe and tiny yellow clasp on each side pocket, simple yellow cord on top, slim dark collar with a single turquoise rounded square tag at the front. No leash, lettering, logos, people or any other objects. No base. Premium satin matte vinyl product photography, creamy rich warm color, highly refined chunky smooth volumes and just a few sculpted soft fur tufts only, no individual fur strands. Bright soft studio lighting, subtle ambient occlusion and faint tiny shadow below paws. Polished lifelike 3D object, not a flat drawing, not realistic adult dog proportions.
OUTPUT EXACTLY ONE SQUARE 2×2 ORTHOGRAPHIC TURNAROUND SHEET. Four separate equal square quadrants on a perfectly seamless pure white background, without lines, labels, borders, text, dividers or frames. Exactly one small puppy in each of the FOUR quadrants, identical toy rotated in place. TOP LEFT: straight-on smiling front facing the viewer, both shiny eyes. TOP RIGHT: direct rear view with back of head, both ears and tail pointing UP. BOTTOM LEFT: exact side view, nose points LEFT on screen. BOTTOM RIGHT: opposite exact side view, nose points RIGHT on screen. Keep the puppy's head perfectly aligned with his body for all angles. No three-quarter angle. Match the pose, colors, proportions and accessories precisely across all views. Center each figure in its own quadrant, matching ground levels. Very important: allow 7% plain white space around ALL edges of each puppy, whole head, paws, tail and backpack fully inside the individual square. Pure white throughout.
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
