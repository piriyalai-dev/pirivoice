# cache-and-cdn — nginx และ Cloudflare cache ของ PIRIvoice

## หลักคิด: ใครเป็นคนตัดสินแคช

- เมื่อมี Cloudflare อยู่ข้างหน้า **CF เป็นชั้นที่ตัดสินใจแคชจริง** ไม่ใช่ nginx
- header ที่ origin ส่งไปเป็น "คำแนะนำ" ไม่ใช่ "คำสั่ง" — CF เขียนทับได้ด้วยนโยบายของตัวเอง
- เวลาอาการเป็น "ไฟล์ไม่อัปเดต" ให้ดู `cf-cache-status` / `age` / `via` ก่อน
  แล้วค่อยไล่ config ต้นทาง
- ไฟล์ในโปรเจกต์นี้มีสามประเภทที่พฤติกรรมต่างกัน:
  - `/assets/*` — Vite ใส่ content hash ในชื่อ ⇒ cache นานเท่าไรก็ปลอดภัย
  - `index.html` — navigation ยิงผ่าน service worker แบบ network-first
  - `sw.js` และ `manifest.json` — path คงที่และต้องสดที่สุด ⇒ ต้องสั่งชัดทุกชั้น

## ไฟล์ที่ต้องสด: `sw.js` และ `manifest.json`

- `frontend/Dockerfile` สร้าง nginx config inline ด้วย `RUN echo '...' > /etc/nginx/conf.d/default.conf`
  → ถ้าไม่มี `add_header Cache-Control` nginx จะให้แค่ `Last-Modified` + `ETag`
- เบราว์เซอร์จะใช้ heuristic caching (ตีความอายุ cache จากเวลาตั้งแต่ไฟล์ถูกแก้)
  กับ path คงที่อย่าง `/sw.js` ⇒ ครั้งแรกที่ cache อาจค้างเป็นสัปดาห์
  และ service worker ไม่ยอมอัปเดตอีก
- ใส่ `location` เฉพาะสองไฟล์ **ก่อน** `location /`:
  ```nginx
  location = /sw.js        { add_header Cache-Control "no-cache, must-revalidate"; try_files $uri =404; }
  location = /manifest.json { add_header Cache-Control "no-cache"; try_files $uri =404; }
  ```
- `no-cache` = เก็บได้แต่ต้อง revalidate ก่อนใช้ (ไม่ใช่ `no-store`) ⇒ ได้ `304`
  เมื่อไฟล์ไม่เปลี่ยน ไม่เสีย bandwidth
- `try_files $uri =404` จำเป็น — ถ้าไม่ใส่ nginx จะตอบ `index.html` แทน `sw.js`
  เมื่อไฟล์หาย ⇒ เบราว์เซอร์ได้ HTML มาเป็น JS แล้ว throw `Unexpected token '<'`
  ซึ่งอ่านไม่ออกว่าเกิดอะไร
- ไฟล์ที่ไม่อยากให้ fallback ไป SPA ต้องมี `=404` เสมอ

## Cloudflare เขียนทับ `Cache-Control`

- อาการ: origin ส่ง `no-cache` แต่ response ผ่าน CF มี `cache-control: max-age=14400`
  และ `cf-cache-status: HIT` — header เป็นของ CF ไม่ใช่ของ origin
- CF เลือกแคช **ตามนามสกุลไฟล์**: `.js` และ `.png` ถูกแคช แต่ `.json` ไม่ถูก
  (`manifest.json` จึงมัก `cf-cache-status: DYNAMIC` และถูกต้องโดยบังเอิญ)
- ผลคือ `sw.js` ค้างได้ถึง 4 ชั่วโมง — ความล้มเหลวแบบเดียวกับที่ nginx พยายามป้องกัน
  แค่ย้ายจาก nginx ไปเกิดที่ CF
- ทางแก้ เรียงตามความทน:
  1. **Cache Rule → Bypass cache** สำหรับ path `/sw.js` และ `/manifest.json`
  2. เปิด **Origin Cache Control** ให้ CF เชื่อฟัง `Cache-Control` จากต้นทาง
  3. **เปลี่ยนชื่อไฟล์ทุกครั้งที่ SW เปลี่ยน** (`sw-<hash>.js` แล้ว register จาก `index.html`)
     — ทนที่สุดเพราะไม่ผูกกับผู้ให้บริการรายใด
- หลัง deploy ที่แตะ `sw.js` ให้ตรวจ response ก่อนตัดสินใจ purge: ถ้า CF revalidate แล้ว
  ได้ไฟล์ใหม่ (`REVALIDATED`) ไม่ต้อง purge; ถ้ายัง `HIT` ของเก่าหรือต้องให้ผู้ใช้ที่ติดตั้ง SW
  ได้ของใหม่ทันที ให้ purge หรือพึ่งการเปลี่ยนชื่อไฟล์ตาม hash
- อย่าด่วนสรุปว่า "nginx ไม่ทำงาน" เมื่อ header ไม่มีผล — ตรวจ `cf-cache-status` ก่อน

## ตรวจ static asset ให้ถูกวิธี

- nginx config ของโปรเจกต์ใช้ `try_files $uri /index.html` ⇒ **ทุก path ที่ไม่มีไฟล์จริง
  ได้ `200` พร้อมเนื้อหา `index.html`** ไม่ใช่ 404
- ดังนั้น status code ใช้ตรวจ static asset ไม่ได้เลย — ต้องดู `content_type` + `size_download`:
  ```bash
  curl -s -o /dev/null -w '%{http_code} %{content_type} %{size_download}\n' \
    https://<host>/sw.js
  ```
  - ไฟล์จริงต้องได้ `application/javascript`, `application/json`, `image/png` ฯลฯ
  - ถ้าได้ `text/html` = กำลังดู SPA fallback อยู่ ไม่ใช่ไฟล์
- `try_files $uri /index.html` ยังทำให้ path ที่พิมพ์ผิดได้ 200 ⇒ เวลาหา "ทำไมรูปไม่ขึ้น"
  หรือ "ทำไม route 404" ให้ดู `content-type` ก่อน อย่าเพิ่งไปไล่ frontend
- ตรวจ baseline จาก origin โดยตรง ไม่ผ่าน CDN:
  ```bash
  docker exec <fe_cid> wget -qO- localhost/sw.js | head -c 200
  ```
- ถ้าต้องยิงผ่าน CDN ให้ยิง **หลัง** deploy เท่านั้น และยืนยันด้วย cache-buster:
  ```bash
  curl -sI "https://<host>/sw.js?v=$(date +%s)" | grep -iE 'content-type|cf-cache-status'
  ```
  ถ้าได้ไฟล์จริงแสดงว่า origin ถูก ปัญหาอยู่ที่ edge cache

## Cache poisoning — อย่าทำร้ายตัวเองก่อน deploy

- การ probe path ที่ยังไม่มีไฟล์ **ก่อน** deploy ผ่าน CDN ทำให้ CF แคชคำตอบ fallback
  (`200 text/html`) ไว้
- พอ deploy เสร็จ ของจริงถูกต้องที่ origin แต่ edge ยังคืน `index.html` เก่า
  ⇒ ได้ผลลวงว่า "ไฟล์หาย" ทั้งที่อยู่ใน image ครบ
- กฎ: **ห้าม probe path ที่ยังไม่ deploy ผ่าน CDN** — ถ้าจำเป็นต้องรู้ baseline
  ให้ยิงตรงเข้า origin container
- ถ้าเผลอทำแล้ว ให้ยืนยันด้วย `?v=$(date +%s)` ก่อนสรุปว่าเสีย
- อย่าตีความว่า "ฟีเจอร์พัง" จาก response ที่ยังไม่ revalidate — ตรวจซ้ำหลัง deploy ก่อน

## cache ที่เสียหายหายเองได้หลัง deploy รอบใหม่

- เมื่อ deploy รอบใหม่ nginx มีไฟล์จริงแล้ว ⇒ CF revalidate กับ origin เห็น
  `Last-Modified` / `ETag` ใหม่ ⇒ เขียนทับของเสียเดิมเองโดยไม่ต้อง purge
- อย่าเชื่อบันทึกเก่าว่า "ต้อง purge" — ตรวจซ้ำก่อน:
  ```bash
  curl -sI https://<host>/sw.js | grep -iE 'content-type|cache-control|cf-cache-status|age'
  ```
- ถ้าได้ `application/javascript` + `cf-cache-status: REVALIDATED` และขนาดถูกต้อง
  ⇒ ไม่ต้อง purge
- ถ้ายังได้ `text/html` หรือ `HIT` ของเก่า ⇒ ค่อย purge หรือใช้ cache-buster

## Cache-busting และเวอร์ชันของ static asset

- ใส่ `?v=<version>` ให้ static asset ที่ต้องคุมเวอร์ชันเอง (`sw.js`, ไอคอน)
  ⇒ cache key เปลี่ยน คำตอบเสียเดิมไม่มีทางถูกหยิบมาใช้ และการ bump เวอร์ชัน
  เป็นการบังคับรีเฟรชในตัว
- ทางเลือกที่ทนกว่า: เปลี่ยนชื่อไฟล์ตาม content hash แล้วอ้างชื่อใหม่จาก `index.html`
- ทุกครั้งที่ bump ต้องอัปเดตจุดที่อ้างถึงพร้อมกัน (register, manifest, HTML)
  ไม่งั้นจะได้ 404 แทน cache เก่า
- หลังเปลี่ยนชื่อหรือ bump ให้ตรวจ `content-type` + ขนาดจาก CDN อีกครั้ง

## nginx: จุดที่ควรระวังใน config นี้

- `location =` ชนะ `location /` เพราะ longest-prefix/exact match — แต่เขียนไว้บนอ่านง่ายกว่า
  และกันคนแก้ `location /` ทับพฤติกรรม
- `add_header` ใน `location` จะไม่สืบทอด `add_header` จากระดับบนเมื่อมีของตัวเอง
  ⇒ ถ้าต้องการหลาย header ให้เขียนครบใน block นั้น
- อย่าใส่ `expires` / `Cache-Control` ยาวให้ `sw.js` แม้จะดูเหมือนช่วย performance —
  มันคือไฟล์ที่ต้องตรวจทุกครั้ง
- `index.html` ไม่ควรถูก cache ยาวที่ edge เพราะเป็นจุดที่อ้างชื่อ asset ใหม่
  (ถ้า CF แคช `index.html` นาน ผู้ใช้จะไม่ได้ชี้ไปไฟล์ใหม่)
- เมื่อแก้ `frontend/Dockerfile` ต้อง rebuild image และ redeploy — config inline
  ไม่ได้ hot-reload จาก bind mount
