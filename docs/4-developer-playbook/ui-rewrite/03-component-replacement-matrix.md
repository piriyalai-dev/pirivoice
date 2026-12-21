# 03 · ตารางแทนที่คอมโพเนนต์และโครงสร้างโค้ด (Component Replacement Matrix)

การตรวจสอบซอร์สโค้ดใน `frontend/src/` ณ คอมมิต `f0efd8d` พบไฟล์ `.vue` ทั้งหมด **105 ไฟล์** (`App.vue` 1 + Layout 1 + Components 59 + Views 44) และโมดูล TypeScript ไร้ภาพ (Services 25 + Stores 2 + Composables 6 + Constants 9 + Utils 6 + Router 5 + Types 21)

ตามกฎเหล็กใน `START-HERE.md`:
> *"Write fresh route views, layout trees, visual components, CSS and tokens in a separate namespace following the repository framework. Do not import or wrap legacy visual components, copy their templates, patch old CSS or inherit their global theme."*

---

## 1. กฎการคัดแยก: ห้ามแตะ/ห้าม Import vs นำกลับมาใช้ซ้ำได้ (Reuse Boundary)

### 1.1 โมดูลไร้ภาพที่ต้องนำกลับมาใช้ซ้ำ 100% (Non-Visual Infrastructure — REUSE)
| หมวด | ไฟล์ที่นำกลับมาใช้ซ้ำได้โดยตรง | ข้อควรระวัง / การแยกส่วนที่ปน UI |
|---|---|---|
| **HTTP & Cache** | `src/services/api.ts`, `src/services/queryCache.ts` | ไร้โค้ด UI 100% (แนบ Bearer token, stale-while-revalidate proxy, ล้าง cache ตอน mutation/401, แปลง 422 เป็นภาษาไทย, `loginUrlRemembering`) |
| **API Services (23 ไฟล์)** | `announcement.ts`, `audit.ts`, `auth.ts`, `board.ts`, `bookmark.ts`, `dashboard.ts`, `event.ts`, `home.ts`, `issue.ts`, `me.ts`, `media.ts`, `monitor.ts`, `notification.ts`, `notificationStream.ts`, `profile.ts`, `public.ts`, `rollover.ts`, `settings.ts`, `specialAccount.ts`, `sso.ts`, `student.ts`, `version.ts`, `year.ts` | **ไร้ `Swal` หรือ DOM ทุกไฟล์** นำมาเรียกจาก `src/v2/**` ได้ทันที |
| **Pinia Stores (2 ไฟล์)** | `src/stores/auth.ts`, `src/stores/notifications.ts` | ไร้โค้ด UI 100% (จัดการ token, สิทธิ์ `hasPermission`/`isCouncilAuthority`/`isAdmin`/`responsibilities`, SSE stream + 30s polling + App Badging API) |
| **Types & Pure State Helpers (21 ไฟล์)** | `src/types/*.ts` ทั้ง 21 ไฟล์ | มี pure state functions ที่มี unit tests คุมอยู่แล้ว (เช่น `pendingOnMeBlockState`, `checkInCardState`, `rolloverScreenState`, `reconciliationScreenState`, `orphanedScreenState`, `MAIN_CATEGORIES`, `PLAYBOOKS`) — **ให้นำกลับมาใช้เพื่อป้องกันบั๊ก `?? []` กลืน Error เป็น Empty!** |
| **Router & Security Helpers** | `src/router/redirect.ts` (`safeRedirect`), `src/router/deepLink.ts` (`deepLinkTarget`), `src/router/unavailable.ts`, `src/datetime.ts` | ไร้โค้ดภาพ 100% ใช้คุมความปลอดภัย URL และเวลา `Asia/Bangkok` |
| **Media, QR & PWA Utilities** | `src/utils/avatar.ts` (`avatarCharOf`), `src/utils/imageCompress.ts` (`compressImage`), `src/utils/issueImages.ts`, `src/utils/media.ts` (`absoluteMediaUrl`), `src/utils/monitorFormat.ts`, `src/pwa.ts` | ⚠️ **ยกเว้น `src/utils/temporaryPassword.ts`** ซึ่งเรียก `Swal.fire({ html: ... })` โดยตรง — ใน `v2` ให้แยกฟังก์ชันจัดรูปแบบข้อความออกมา แล้วแสดงผลด้วย `PvSheet` แทน `Swal` |
| **Composables** | `src/composables/useIdentity.ts`, `src/composables/usePolling.ts`, `src/composables/useMediaQuery.ts` (สร้างคู่ breakpoint ของ v2 เพิ่ม: `<=760px` และ `<=945px`) | ⚠️ **ห้ามใช้ `useAppChrome.ts` และ `useNavItems.ts` เดิมตรง ๆ ใน `v2` โดยไม่แยก** เพราะ `useNavItems.ts` ผูกกับโครง 5 แท็บเก่า (`หน้าแรก/เรื่อง/บอร์ด/กิจกรรม/เพิ่มเติม`) และเรียก `Swal.fire` ตอน logout ส่วน `useMediaQuery.useIsDesktop()` เดิมใช้ `1024px` ขณะที่ต้นแบบใหม่เปลี่ยนโครงที่ `761px` และ `946px`! ให้สร้าง `src/v2/composables/usePvNav.ts` และ `usePvBreakpoints.ts` แยกใน namespace `v2` |

---

## 2. ตารางแทนที่ Layout และ Components เดิมครบทั้ง 60 ไฟล์ (`src/layouts` + `src/components`)

### 2.1 App Shell & Layout Components (9 ไฟล์ → สร้างใหม่ใน `src/v2/shell/`)

| ไฟล์เดิม (ห้าม Import ใน v2) | ผู้ใช้เดิม | เหตุผลที่ต้องสร้างใหม่ทั้งหมด | คอมโพเนนต์ใหม่ใน `src/v2/` | Phase ที่สร้าง / ลบ |
|---|---|---|---|---|
| `src/layouts/MainLayout.vue` (241L) | `router/index.ts` | โครงเดิมเป็น flex 2 คอลัมน์ (`max-w-7xl` + FAB ลอย + `AppTabBar`) ต่างจากต้นแบบที่ใช้ CSS Grid 3 คอลัมน์ (`210px / <=630px / 286px`) ในโหมดนักเรียน และ 2 คอลัมน์ (`224px / 1fr`) ในโหมดพื้นที่ทำงาน (`body.work`) | `src/v2/shell/PvAppShell.vue` | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppHeader.vue` (109L) | `MainLayout` | ของเดิมเป็นหัวแถบชื่อหน้า + ปุ่มย้อนกลับ; ต้นแบบใหม่เป็น Sticky Top Bar (`68px` desktop / `57px` mobile) มีโลโก้ `PIRIvoice`, ช่องค้นหา `.finder` (หรือ breadcrumb `พื้นที่ทำงาน / ...`), ปุ่มสลับโหมดทำงาน, กระดิ่ง `.unread` และปุ่มโปรไฟล์ `.role` | `src/v2/shell/PvTopBar.vue` | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppSidebar.vue` (105L) | `MainLayout` | ของเดิมรวมเมนูแอดมิน/โรงเรียน/บัญชีเป็นรายการยาว; ต้นแบบแยกขาดระหว่าง `StudentNav` (4 เมนู + ปุ่ม `สร้าง` + `ระบบโรงเรียน` + ทางลัดแจ้งเรื่อง/ตั้งค่า) กับ `WorkNav` (เฉพาะเมนูงานที่มีสิทธิ์ + `กลับหน้าวันนี้`) | `src/v2/shell/PvStudentNav.vue` + `src/v2/shell/PvWorkNav.vue` | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppBottomNav.vue` (65L) | `MainLayout` | ของเดิมคือ `หน้าแรก / เรื่อง / บอร์ด / กิจกรรม / เพิ่มเติม`; ต้นแบบใหม่ที่ `<=760px` คือ `วันนี้ / พูดคุย / [+ สร้าง] / กิจกรรม / ของฉัน` (สูง `55px` + safe area, ปุ่มสร้างมีกล่องแดง `43×29` radius `11px` ตรงกลาง) | `src/v2/shell/PvStudentNav.vue` (responsive rail/bottom bar ตามต้นแบบ) | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppFab.vue` (45L) | `MainLayout` | ต้นแบบใหม่ **ไม่มี FAB ลอยมุมขวาล่าง** — ย้ายการสร้างทั้งหมดเข้าปุ่ม `สร้าง` ในเมนูหลัก (`PvCreateSheet`) และปุ่ม CTA ใน `.titlebar` | *(ยกเลิก FAB ลอย แทนด้วย `PvCreateSheet.vue` + `.titlebar` CTA)* | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppTabBar.vue` (64L) | `MainLayout` | ของเดิมเป็นแถบ segment ระดับ shell; ต้นแบบวาง `.tabs` ไว้ในคอลัมน์เนื้อหา (`main`) พร้อมเส้นใต้สีแดงหนา `3px` radius `6px` | `src/v2/primitives/PvTabs.vue` | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppGroupHeader.vue` (33L) | 3 ไฟล์ | หัวกลุ่มแบบเก่าของ sidebar/More | `.tools h3` ใน `PvStudentNav` และหัวข้อใน `PvPaper` | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppNavRow.vue` (94L) | 2 ไฟล์ | แถวเมนู `bootstrap-icons` แบบเก่า | `src/v2/primitives/PvLinkRow.vue` (`.linkrow` พร้อม `.badge` 38×38 radius 12px + chevron SVG) | สร้าง P01 / ลบ P08 |
| `src/components/layout/AppCredits.vue` (53L) | 2 ไฟล์ | ฟุตเตอร์เครดิตแบบเก่า | `src/v2/shell/PvFooterNote.vue` (`footer` / `.faint` 12px `#666e7c`) | สร้าง P01 / ลบ P08 |

### 2.2 Legacy Design System Primitives (`src/components/ui/*` — 10 ไฟล์ → แทนด้วย `src/v2/primitives/*`)

| ไฟล์เดิม (ห้าม Import ใน v2) | ผู้ใช้เดิม | ความต่างเชิงภาพที่ห้ามสืบทอด | คอมโพเนนต์ใหม่ใน `src/v2/primitives/` | Phase ที่สร้าง / ลบ |
|---|---|---|---|---|
| `ui/AppButton.vue` (84L) | 33 ไฟล์ | ใช้สี `#B91C1C`, radius `12px`, ไอคอนฟอนต์ `bi-*` | `PvButton.vue` (`--pv-red: #bc1e37`, hover `#9c1528`, `.light` `#f1f2f6`, `.textbtn`, `.ic` 42×42/37×37, radius `13px`, min-height `44px`, SVG stroke `1.85`) | สร้าง P01 / ลบ P08 |
| `ui/AppCard.vue` (36L) | 32 ไฟล์ | ใช้ `#E7E7EA`, radius `16px` คงที่ | `PvPaper.vue` (`.paper`: border `#e3e6ed`, radius `19px` desktop / `16px` mobile, padding `19px 21px` desktop / `15px 16px` mobile, shadow `0 1px 2px #1c243203`) | สร้าง P01 / ลบ P08 |
| `ui/AppChip.vue` (61L) | 13 ไฟล์ | ชิปตัวกรองสไตล์ `stone-*` เดิม | `PvChip.vue` (`.chip`: pill radius `24px`, border `#dbdfe6`, min-height `40px`, active `--pv-pale` `#fbebed` + `--pv-red`) | สร้าง P01 / ลบ P08 |
| `ui/AppEmptyRow.vue` (82L) | 1 ไฟล์ (`Home`) | แถวว่าง 44dp ของหน้า Home แบบเก่า | ข้อความ `<small class="space">` ในการ์ด `.side .paper` หรือ `PvEmpty.vue` ตามบริบทต้นแบบ | สร้าง P01 / ลบ P08 |
| `ui/AppEmptyState.vue` (46L) | 31 ไฟล์ | วงกลมไอคอน `bi-*` แบบเก่า | `PvEmpty.vue` (`.paper.empty` padding `34px 12px` พร้อมแยกโหมด `error` + ปุ่มลองใหม่ชัดเจน) | สร้าง P01 / ลบ P08 |
| `ui/AppSheet.vue` (175L) | 7 ไฟล์ | `div.fixed` overlay แบบ custom | `PvSheet.vue` (ใช้ `<dialog>` มาตรฐาน + `::backdrop` `#14182663` + `width: min(530px, 94vw)` radius `23px` บน desktop และ bottom sheet `width: 100%` radius `22px 22px 0 0` ที่ `<=760px` + sticky `.sheethead` และ `.foot`) | สร้าง P01 / ลบ P08 |
| `ui/AppTabs.vue` (56L) | 1 ไฟล์ | แท็บสำหรับ `ContainerDrawer` เดิม | `PvTabs.vue` (`.tabs` มาตรฐานเดียวทั้งแอป) | สร้าง P01 / ลบ P08 |
| `ui/IconButton.vue` (79L) | 8 ไฟล์ | ปุ่มไอคอน `bi-*` แบบเก่า | `PvButton.vue` โหมด `icon` (`.ic` วงกลม 42px desktop / 37px mobile + `.unread` จุดแดง 8px ขอบขาว 2px) | สร้าง P01 / ลบ P08 |
| `ui/PageHeader.vue` (52L) | 0 ไฟล์ (dead) | ไม่มีผู้ใช้งานแล้ว | `PvTitleBar.vue` (`.row.titlebar` `<h1>` 24px desktop / 22px-21px mobile + ช่องปุ่มคำสั่งขวา) | สร้าง P01 / ลบ P08 |
| `ui/StatusBadge.vue` (41L) | 5 ไฟล์ | ป้ายสถานะสีชุดเก่า | `PvStatusTag.vue` (ใช้ `PvTag` จับคู่สีต้นแบบ: `pending`→`yellow`, `escalated`→`purple`, `in_progress`→`blue`, `resolved`→default mint `#e3f5ed`/`#10765e`, `cancelled`→`grey`, `rejected`→`pink`) | สร้าง P01 / ลบ P08 |

### 2.3 Domain & Shared Components เดิม (21 ไฟล์ → สร้างใหม่ใน `src/v2/components/`)

| ไฟล์เดิม (ห้าม Import ใน v2) | ผู้ใช้เดิม | คอมโพเนนต์ใหม่ใน `src/v2/components/` | รายละเอียดการรักษาฟังก์ชันเดิมบนหน้าตาใหม่ | Phase |
|---|---|---|---|---|
| `BookmarkButton.vue` (101L) | 2 ไฟล์ | `v2/components/common/PvBookmarkButton.vue` | ปุ่มไอคอน `save` (`.act.end` / `.ic`) พร้อม `aria-pressed` เรียก `services/bookmark.ts` | P02-B |
| `InstallPrompt.vue` (218L) | `MainLayout` | `v2/components/common/PvInstallBanner.vue` | เชื่อม `src/pwa.ts` (`showInstallBanner`, `showIosHint`, `showUpdateBanner`, `promptInstall`, `applyUpdate`) ด้วยการ์ด `.paper` / `.alertline` ของ v2 | P07 |
| `IssueListToolbar.vue` (142L) | 2 ไฟล์ | `v2/components/work/PvQueueTools.vue` | `.queueTools`: ช่องค้นหา `#fafbfc` min-height `44px` + `<select>` หมวดหมู่/ตัวกรอง | P03-B / P04-A |
| `PaginationBar.vue` (81L) | 13 ไฟล์ | `v2/components/common/PvPagination.vue` | แถบเปลี่ยนหน้าด้วยปุ่ม `.light` / `.textbtn` ของ v2 รองรับทั้ง offset (`page/pages`) และ keyset (`next_cursor`) | P02-B |
| `PersonalStatsCard.vue` (111L) | 2 ไฟล์ | `v2/components/me/PvPersonalStats.vue` | แสดงสถิติรายเทอมจาก `GET /api/me/stats` ในหน้า `ของฉัน` / `โปรไฟล์` ด้วย `.metricrow` / `.paper` ของ v2 | P03-B / P07 |
| `PushSettingsCard.vue` (261L) | `Settings` | `v2/components/notifications/PvNotificationPrefs.vue` | รวมสวิตช์ Push บนอุปกรณ์นี้ + 5 กลุ่มแจ้งเตือน + แถวประกาศโรงเรียนแบบล็อกในรูปแบบ `.switchline` ของต้นแบบ (`25-sheet-notification-settings`) | P05-B |
| `QuietHoursCard.vue` (246L) | `Settings` | `v2/components/notifications/PvQuietHoursPanel.vue` | แสดง `.note` ช่วงเงียบสำหรับนักเรียน และฟอร์ม `.paper.narrow` (`#quiet`, `#qFrom`, `#qTo` ตาม `44-work-admin-quiet-hours`) สำหรับผู้มี `MANAGE_SETTINGS` | P05-B |
| `QrCode.vue` (60L) | `EventDetail` | `v2/components/events/PvQrTicket.vue` | สร้าง SVG QR จาก `qrcode-generator` สำหรับ `check_in_token` ในบัตรนัดกิจกรรม | P05-A |
| `SchoolSystemsCard.vue` (140L) | `Home` | `v2/shell/PvSchoolTools.vue` | ส่วน `.tools` ("ระบบโรงเรียน": แปรอักษร Pixel, ระบบ ESS, เว็บโรงเรียน) ใช้ร่วมกันใน Left Rail, แผ่นทางลัดมือถือ และ `เมนูของฉัน` | P01 / P02-A |
| `StagingBanner.vue` (14L) | 2 ไฟล์ | `v2/components/common/PvStagingBanner.vue` | แถบเตือนเมื่อรันบนโดเมนทดสอบ (`test.` / `staging.` / `prsc-test.`) | P01 / P07 |
| `StatusStackedBar.vue` (38L) | `Dashboard` | `v2/components/work/PvBarChartRow.vue` | แถบกราฟแนวนอน `.barline` สูง `8px` พื้น `#f1f2f6` แท่งสี `#ba2338` ตาม `36-work-president-dashboard` | P06-A |
| `boards/ApproveBoardModal.vue` (190L) | 2 ไฟล์ | `v2/components/work/PvApproveBoardSheet.vue` | แผ่น `PvSheet` สำหรับสภาอนุมัติคำขอ `talk`/`vote` (`POST /api/issues/:id/approve-to-public`: เลือกประเภท, ตัวเลือกโหวต 2–10 ข้อ, `allow_comments`, พร้อมแจ้งชัดว่าใช้หัวข้อ/เนื้อหาจากคำขอและปิดคำขอเมื่อเผยแพร่) | P04-B |
| `boards/CommentThread.vue` (345L) | `BoardDetail` | `v2/components/boards/PvCommentList.vue` + `PvReplyBox.vue` | คอมเมนต์ `.comments` / `.cm` (ย่อหน้า `22px`–`25px` สำหรับ reply `parent_id`), รูปแนบ `max-height: 130px` ซูมผ่าน `PvLightbox`, ปุ่ม `ตอบกลับ / รายงาน / ถูกใจ(รีแอ็กชัน)` และ `.replybox` sticky ด้านล่าง | P02-B |
| `boards/ReactionIcon.vue` (56L) | 2 ไฟล์ | `v2/components/boards/PvReactionBar.vue` | รองรับปุ่มหัวใจ `.act` + แผ่นเลือก 5 รีแอ็กชัน (`.reaction` 27px min-height 50px ตาม `15-sheet-post-menu-reactions`) | P02-B |
| `boards/ReactionPickerButton.vue` (231L) | 3 ไฟล์ | `v2/components/boards/PvReactionBar.vue` | รวมการกดถูกใจเร็ว + เลือก 5 อีโมจิ/ไอคอนรีแอ็กชันในปุ่มและแผ่น `ตัวเลือกโพสต์` | P02-B |
| `boards/ReactionSummaryBadges.vue` (41L) | 3 ไฟล์ | `v2/components/boards/PvReactionBar.vue` | แสดงยอดรวมปฏิกิริยาและสถานะที่ผู้ใช้เลือก (`.act.selected`) | P02-B |
| `import/ImportPreviewPanel.vue` (334L) | `ImportStudents` | `v2/components/admin/PvImportPreview.vue` | ตารางตรวจผล Dry-run การนำเข้า Excel รายแถว กรองตาม action และเลือก `selected_rows` ด้วยดีไซน์ `.tr` / `.chip` ของ v2 | P06-C |
| `issue/IssueImageGallery.vue` (208L) | `IssueDetail` | `v2/components/media/PvThumbStrip.vue` + `PvMediaGallery.vue` | แสดงรูปหลักฐาน `report` และรูปความคืบหน้า `progress` พร้อม `receiptLabel` และเปิดดูภาพเต็มไม่ครอปใน `PvLightbox` | P03-B |
| `issue/IssueImageUploader.vue` (273L) | 2 ไฟล์ | `v2/components/media/PvAttachmentPicker.vue` | ตัวเลือกรูป `.filebtn` + `.pics` / `.thumb` (76×76 radius 10px, ปุ่มลบ 28×28 มุมขวาบน) ใช้ร่วมกันทุกบริบทแต่รับ `maxFiles` ตามกติกาจริงของแต่ละบริบท (เรื่อง=3, บอร์ด=1, คอมเมนต์บอร์ด=1) + บีบอัดผ่าน `compressImages` + retry เฉพาะไฟล์ที่ล้มเหลว | P02-B / P03-A |
| `media/ImagePicker.vue` (233L) | 6 ไฟล์ | `v2/components/media/PvAttachmentPicker.vue` | รวมเข้าเป็น primitive ตัวเลือกรูปตัวเดียวตามสัญญา UX §03 | P02-B |
| `media/MediaThumb.vue` (95L) | 6 ไฟล์ | `v2/components/media/PvMediaGallery.vue` + `PvThumbStrip.vue` | แสดงภาพเดี่ยว/ภาพเลื่อน `.gallery` (`aspect-ratio: 1.98` desktop / `1.48` mobile) + `PvLightbox` | P02-A / P02-B |
| `playbooks/PlaybookSidebarMenu.vue` (89L) | **0 ไฟล์ (dead)** | *(ลบใน Phase 08 — ไม่มีผู้ใช้งาน)* | ไม่ต้องสร้างซ้ำ ใช้รายการคู่มือใน `PvPlaybooksView` | ลบ P08 |

### 2.4 Server Monitor Components เดิม (`src/components/system/*` — 19 ไฟล์ → แทนที่ใน Phase 06-C)

ไฟล์ทั้ง 19 ไฟล์ภายใต้ `src/components/system/` (`ApmTab.vue`, `ContainerCardList.vue`, `ContainerDrawer.vue`, `ContainerTable.vue`, `DatabaseTab.vue`, `DockerTab.vue`, `HostSpecCard.vue`, `HostTab.vue`, `KpiCard.vue`, `LogViewer.vue`, `MonitorSparkline.vue`, `MountTable.vue`, `OpsTab.vue`, `SegmentedBar.vue`, `ServerStatusHeader.vue`, `SystemHealthStrip.vue`, `TabsBar.vue`, `TriageHero.vue`, `charts/MonitorLineChart.vue`) ถูกใช้งานเฉพาะใน `ServerStatus.vue` (และ `SystemHealthStrip.vue` ใน `Dashboard.vue`)

- **แนวทางใน `v2` (Phase 06-A & 06-C):** ห้าม import คอมโพเนนต์ทั้ง 19 ตัวนี้ใน `src/v2/` ให้สร้างโมดูลย่อยใน `src/v2/components/system/` โดยประกอบจาก Primitives กลางของ `v2` (`PvPaper`, `PvTabs`, `PvTag`, `PvButton`, `PvSheet`, `.metricrow`, `.barline`) และเก็บข้อยกเว้นพื้นหลังสีเข้ม (`#18181b`) ไว้เฉพาะกรอบอ่าน Container Logs เท่านั้น แล้วถอดทั้ง 19 ไฟล์เดิมออกใน Phase 08

---

## 3. ตารางแทนที่ Route Views เดิมครบทั้ง 44 ไฟล์ (`src/views/**` → `src/v2/views/**`)

| หมวด | ไฟล์ View เดิม (`src/views/...`) | ไฟล์ View ใหม่ (`src/v2/views/...`) | Phase |
|---|---|---|---|
| **Public & Auth** | `Landing.vue`, `auth/Login.vue`, `ChangePassword.vue`, `sso/PixelEmbed.vue`, `sso/SsoLogout.vue` | `public/PvLandingView.vue`, `auth/PvLoginView.vue`, `account/PvChangePasswordView.vue`, `sso/PvPixelEmbedView.vue`, `sso/PvSsoLogoutView.vue` | P02-A (SSO) / P07 |
| **Today & Shell** | `Home.vue`, `More.vue` | `student/PvTodayView.vue`, `student/PvMoreView.vue` | P01 / P02-A / P07 |
| **Boards & Moderation** | `boards/PiriBoards.vue`, `boards/BoardDetail.vue`, `boards/NewSuggestion.vue`, `boards/ReportModeration.vue` | `boards/PvBoardsView.vue`, `boards/PvBoardDetailView.vue`, `boards/PvNewPostView.vue`, `work/PvModerationView.vue` | P02-B / P06-A |
| **Issues & Queue** | `issues/NewIssue.vue`, `issues/MyIssues.vue`, `issues/IssueDetail.vue`, `issues/EditIssue.vue`, `issues/ReceivedIssues.vue`, `issues/OrphanedAssignments.vue` | `issues/PvIssueWizardView.vue`, `issues/PvMyIssuesView.vue`, `issues/PvIssueDetailView.vue`, `issues/PvIssueEditView.vue`, `work/PvWorkQueueView.vue`, `admin/PvOrphanedIssuesView.vue` | P03 / P04 / P06-C |
| **Events** | `events/EventList.vue`, `events/EventDetail.vue`, `events/EventManagement.vue`, `events/EventForm.vue`, `events/EventRegistrations.vue`, `events/EventCheckIn.vue` | `events/PvEventsView.vue`, `events/PvEventDetailView.vue`, `work/PvEventAdminView.vue`, `work/PvEventFormView.vue`, `work/PvEventRegistrationsView.vue`, `work/PvEventScannerView.vue` | P05-A |
| **Announcements & Alerts** | `announcements/AnnouncementManagement.vue`, `notifications/NotificationCenter.vue`, `Settings.vue` | `work/PvAnnouncementsAdminView.vue`, `notifications/PvNotificationsView.vue`, `account/PvSettingsView.vue` | P05-B |
| **Account, Activity & Books** | `me/MyActivity.vue`, `Profile.vue`, `ProfileEdit.vue`, `playbooks/PlaybooksCatalog.vue`, `playbooks/PlaybookReader.vue` | `student/PvMeHubView.vue`, `account/PvProfileView.vue`, `account/PvProfileEditView.vue`, `playbooks/PvPlaybooksView.vue`, `playbooks/PvPlaybookReaderView.vue` | P03-B / P07 |
| **Dashboard, People, Year, Ops** | `Dashboard.vue`, `students/StudentList.vue`, `students/UserManagement.vue`, `admin/SpecialAccounts.vue`, `students/ImportStudents.vue`, `students/StudentMoves.vue`, `students/PromoteStudents.vue`, `students/Reconciliation.vue`, `settings/AcademicYears.vue`, `settings/AcademicYearForm.vue`, `settings/AcademicTerms.vue`, `audit/AuditLogs.vue`, `ServerStatus.vue` | `work/PvDashboardView.vue`, `admin/PvPeopleView.vue` (รวมแท็บนักเรียน/เจ้าหน้าที่/บัญชีพิเศษ พร้อมรองรับทั้ง 3 URL เดิม), `admin/PvImportStudentsView.vue`, `admin/PvStudentMovesView.vue`, `admin/PvPromoteStudentsView.vue`, `admin/PvReconciliationView.vue`, `admin/PvAcademicYearsView.vue`, `admin/PvAcademicYearFormView.vue`, `admin/PvAcademicTermsView.vue`, `admin/PvAuditLogsView.vue`, `admin/PvServerStatusView.vue` | P06-A / P06-B / P06-C |
