# Trending GitHub trên Bản tin — kế hoạch triển khai

> **Cập nhật 2026-12-02:** đã bỏ `team` (`NEWS_GITHUB_TEAM`, `audienceTeam`); phạm vi xem theo Phòng ban + Nhóm trên hồ sơ nhân sự (`NEWS_GITHUB_DEPARTMENT`, `NEWS_GITHUB_GROUP`, cột `audienceGroupId`). Chi tiết ở đầu spec; các bước team bên dưới là lịch sử.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bản tin tự đăng bài "Top repo GitHub" mỗi ngày và mỗi tuần. Chỉ người thuộc team hoặc phòng ban cấu hình, cùng người có quyền `news.github` (admin, leader tech), mới thấy bài; người có `news.github` ẩn được bài.

**Architecture:** `NewsPost` có thêm phạm vi người xem (`audienceTeam`, `audienceDepartmentId`). Một helper (`news/audience/`) dựng điều kiện Prisma và danh sách người nhận socket, gắn vào mọi lối đọc bài. Thư mục `news/github/` làm theo khuôn `news/facebook/`: tải trang bằng `fetchPublicHtml`, dựng khối bằng `NewsBlock` sẵn có, chống trùng bằng `externalId @unique`. FE chỉ mở rộng `NewsSource.kind`.

**Tech Stack:** NestJS 11 ESM, Prisma 6, PostgreSQL; React 19, antd 6, `@ant-design/icons`.

**Spec:** `CHATVCB_FE/docs/superpowers/specs/2026-12-01-github-trending-news-design.md`

## Global Constraints

- Làm trên nhánh `hhoang` của cả hai repo. **Không commit, không push** khi chủ dự án chưa bảo. Mỗi task chụp snapshot diff vào scratchpad.
- Working tree đang có phần đăng nhập Google chưa commit (mốc: `scratchpad/baseline/*`). Không đụng các file trong mốc đó.
- Chỉ sửa dòng của `mac` (đã blame: mọi file trong plan đều 100% `mac`, trừ `chat.events.ts` mà plan không sửa).
- Không thêm dependency. Không có test runner: kiểm bằng `npm run build` và script `.mjs` trong scratchpad, in `PASS`/`FAIL`.
- **Không build vào `dist/` hay trong thư mục BE khi kiểm** (`:3010` chạy `nest start --watch`). Build kiểm: `npx tsc -p tsconfig.build.json --outDir $OUT` với `$OUT` trong scratchpad, `ln -s $BE/node_modules $OUT/node_modules`, chạy `PORT=3011 node $OUT/<main.js>` với cwd là thư mục BE (để đọc `.env`).
- BE: import nội bộ có đuôi `.js`, nháy kép `"` (theo các file `news/*`), thông điệp lỗi tiếng Việt, gốc `src/news/` không thêm file, hằng số vào `src/news/constants/news.constants.ts`.
- FE: nháy đơn, named export, hằng vào `src/lib/newsConstants.ts`, CSS thêm ở cuối `src/styles/news.css` có comment cụm.
- Sửa `schema.prisma` thì kèm `prisma/migrations/20261201090000_news_audience/migration.sql`, sinh bằng `prisma migrate diff`, kiểm bằng DB tạm.
- Env: `NEWS_GITHUB_TEAM`, `NEWS_GITHUB_DEPARTMENT` (mã `Department.code`). Thiếu cả hai thì không đăng. Mã phòng ban không tồn tại thì không đăng.
- Quyền mới `news.github`, nhãn `Xem và ẩn bài Trending GitHub`. Route ẩn `POST /news/github/posts/:id/hide`, dùng lại `NewsService.unpublish`.
- Câu chữ cố định: nguồn `GitHub Trending`; menu ẩn `Ẩn bài`, xác nhận `Ẩn bài này khỏi Bản tin?` / nút `Ẩn`; tiêu đề `Top repo GitHub hôm nay · dd/mm` / `Top repo GitHub tuần qua · dd/mm`; mở đầu `<n> repo được gắn sao nhiều nhất trên GitHub hôm nay, chia theo ngôn ngữ.` / `… 7 ngày qua, chia theo ngôn ngữ.` (`n` = tổng repo trong bài); mục đầu `Nổi bật chung`; menu FE `Mở trên GitHub`.
- Giờ đăng 08:00 giờ VN, quét 15 phút, tải tối đa 2 MB / 10 giây / 3 chuyển hướng.
- Nguồn: trang chung + 6 ngôn ngữ (`typescript`/TypeScript, `python`/Python, `javascript`/JavaScript, `go`/Go, `rust`/Rust, `java`/Java), gọi lần lượt. Mục chung 10 repo, mỗi mục ngôn ngữ 5 repo chưa có ở mục trước. Trang chung lỗi/rỗng thì không đăng; trang ngôn ngữ lỗi thì bỏ mục.

## Review Focus

1. Người xem **không có `EmployeeProfile`** (departmentId null) gặp bài chỉ có `audienceTeam`: không được thấy. Bẫy: `{ audienceDepartmentId: undefined }` trong Prisma là *không lọc*. Test ở Task 1 (`sale1` không hồ sơ).
2. Team khác hoa thường (`Traffic` trong env, `traffic` trong JWT) vẫn khớp, vì cả hai đi qua `normalizeTeam`. Test ở Task 3 (env `Traffic`).
3. Sửa/xóa bình luận bằng `commentId` trên bài ngoài phạm vi trả 404, không phát socket. Test ở Task 1.
4. Repo không có mô tả hoặc không có ngôn ngữ vẫn được giữ, chỉ bỏ dòng đó. Test ở Task 2 (fixture bỏ `<p class="col-9">` và `programmingLanguage`).
5. BE khởi động lại nhiều lần trong cùng kỳ (dev watch) hoặc hai tick chồng nhau: chỉ 1 bài; bài đã ẩn cũng không bị đăng lại. Test ở Task 3 (khởi động BE hai lần, ẩn rồi khởi động lại).
6. Overlay **deny** `news.github` trên một admin có `*`: admin đó không thấy bài và không nhận socket (đúng như cách Thư viện ảnh xử lý). Test ở Task 1.

---

### Task 1: Phạm vi người xem cho bài Bản tin

**Files:**
- Modify: `CHATVCB_BE/prisma/schema.prisma` (model `NewsPost`, khoảng dòng 840–861)
- Create: `CHATVCB_BE/prisma/migrations/20261201090000_news_audience/migration.sql`
- Create: `CHATVCB_BE/src/news/audience/news-audience.ts`
- Create: `CHATVCB_BE/src/auth/permissions/permission-holders.ts`
- Modify: `CHATVCB_BE/src/gallery/gallery-access.ts` (`reviewerIds` gọi helper chung, hành vi không đổi)
- Modify: `CHATVCB_BE/src/auth/permissions/catalog.ts` (chỉ khối `news` và nhãn của nó, đều là dòng của `mac`)
- Modify: `CHATVCB_BE/src/news/posts/news-published.ts`
- Modify: `CHATVCB_BE/src/news/news.service.ts` (`listPublished`, `listDrafts`, `get`, `pageRows`)
- Modify: `CHATVCB_BE/src/news/news.controller.ts` (`listDrafts` truyền `user`)
- Modify: `CHATVCB_BE/src/news/unread/news-unread.service.ts`
- Modify: `CHATVCB_BE/src/news/reactions/news-reactions.service.ts`, `news-reactions.controller.ts` (`list` nhận `user`)
- Modify: `CHATVCB_BE/src/news/comments/news-comments.service.ts`, `news-comments.controller.ts` (`list` nhận `user`)
- Modify: `docs/04-hop-dong-api.md` (mục Bản tin)
- Test: `scratchpad/checks/audience.mjs`

**Interfaces:**
- Produces (`auth/permissions/permission-holders.ts`): `permissionHolderIds(prisma: Pick<PrismaService, "user">, permission: string): Promise<string[]>`, thân chuyển nguyên từ `GalleryAccess.reviewerIds`, thay `P.gallery.review` bằng tham số.
- Produces (`catalog.ts`): `P.news.github = "news.github"`, `PERMISSION_LABELS[P.news.github] = "Xem và ẩn bài Trending GitHub"`.
- Produces (`news/audience/news-audience.ts`):
  - `type NewsViewer = { team: string; departmentId: string | null; seesAll: boolean }`
  - `type NewsAudience = { audienceTeam: string | null; audienceDepartmentId: string | null }`
  - `newsViewerOf(prisma: Pick<PrismaService, "employeeProfile">, user: JwtPayload): Promise<NewsViewer>`: team qua `normalizeTeam(user.team)`, departmentId từ `EmployeeProfile` của `user.sub`, `seesAll = hasPermissions(user.permissions ?? [], [P.news.github])`.
  - `newsAudienceWhere(viewer: NewsViewer): Prisma.NewsPostWhereInput`: `seesAll` thì `{}`; ngược lại `{ OR: [ {audienceTeam: null, audienceDepartmentId: null}, {audienceTeam: viewer.team}, …(viewer.departmentId ? [{audienceDepartmentId: viewer.departmentId}] : []) ] }`.
  - `emitNewsEvent(events: ChatEvents, prisma: Pick<PrismaService, "user">, audience: NewsAudience, event: string, payload: unknown): Promise<void>`: công khai thì `emitToAll`; có phạm vi thì `emitToUsers` với hợp (không trùng) của: id user `isActive` có `team = audienceTeam` hoặc `employeeProfile.departmentId = audienceDepartmentId` (chỉ đưa vế nào có giá trị vào `OR`), và `permissionHolderIds(prisma, P.news.github)`.
- Produces (`news-published.ts`): `assertPublishedPost(prisma: Pick<PrismaService, "newsPost">, postId: string, viewer: NewsViewer): Promise<NewsAudience>`: `findFirst({ where: { id, status: "published", ...newsAudienceWhere(viewer) } })`, không có thì `postNotFound()`.

- [ ] **Step 1: Thêm cột vào schema và sinh migration**

Thêm vào `NewsPost` hai cột kèm chú thích `///` như spec mục 3, cùng `@@index([audienceTeam])` và `@@index([audienceDepartmentId])`. Sinh SQL:
`npx prisma migrate diff --from-schema-datamodel <(git show HEAD:prisma/schema.prisma) --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/20261201090000_news_audience/migration.sql`
Expected: chỉ `ALTER TABLE "NewsPost" ADD COLUMN …` ×2 và `CREATE INDEX` ×2.

- [ ] **Step 2: Kiểm migration bằng DB tạm, rồi `prisma generate`**

Làm theo cách trong memory `migrations-with-schema-changes`: tạo DB tạm từ schema HEAD (`--from-empty`), chạy migration mới bằng `prisma db execute --url`, rồi `migrate diff --from-url <tmp> --to-schema-datamodel prisma/schema.prisma --exit-code`. Expected: exit 0, không có lệnh nào. Giữ DB tạm cho Step 4 (gọi là `$TMPDB`). Sau đó `npx prisma generate`.

- [ ] **Step 3: Tách `permissionHolderIds`, thêm `P.news.github`, viết `news-audience.ts`, đổi `assertPublishedPost`, gắn vào mọi lối đọc**

- `GalleryAccess.reviewerIds()` thành `return permissionHolderIds(this.prisma, P.gallery.review);`.
- `NewsService.pageRows(status, field, query, viewer)`: thêm `newsAudienceWhere(viewer)` vào mảng `AND`. `listPublished` và `listDrafts(user, query)` gọi `newsViewerOf` trước.
- `NewsService.get`: đổi `findUnique` thành `findFirst` với `{ id, ...newsAudienceWhere(viewer) }`. Giữ nguyên logic nháp/`canSeeDrafts`.
- `NewsUnreadService.count`: bọc điều kiện hiện có vào `AND: [ {…cũ}, newsAudienceWhere(viewer) ]`. `OR` của `authorId` giữ nguyên.
- Reactions: `set`/`remove`/`list(user, postId)` lấy `audience = await assertPublishedPost(this.prisma, postId, viewer)`. `broadcast` nhận `audience` và gọi `emitNewsEvent(…, "news.reactions", …)` với payload giữ nguyên.
- Comments: `list(user, postId, query)` và `create` như trên. `findVisible(commentId, viewer)` select thêm `post: { select: { status, audienceTeam, audienceDepartmentId } }` và trả 404 khi bài không khớp viewer (tự so như ba vế của `newsAudienceWhere`, hoặc kiểm lại bằng `assertPublishedPost`). `broadcast(postId, audience)` gọi `emitNewsEvent(…, "news.comments", …)`.
- `publish` của admin giữ `emitToAllExcept` (bài admin luôn công khai).
- Controller chỉ thêm `@CurrentUser() user: JwtPayload` rồi truyền xuống.

- [ ] **Step 4: Build kiểm và chạy script**

Build theo Global Constraints, chạy BE :3011 trỏ `DATABASE_URL`/`DIRECT_URL` vào `$TMPDB` (BE tự seed `sale1..3`, `traffic1..2`). Trong `$TMPDB` chèn: 1 bài `published` có `audienceTeam='traffic'` và 1 bài công khai; 1 `Department` (`code='TECHX'`), cùng 1 bài `published` có `audienceDepartmentId` = id phòng đó; `EmployeeProfile` của `sale2` trỏ phòng `TECHX`; 1 bình luận của `traffic1` trên bài traffic.
`scratchpad/checks/audience.mjs` (đăng nhập bằng `POST /api/auth/login` với `x-auth-mode: cookie`) in PASS/FAIL cho:
- `traffic1`: `GET /news/posts` có bài traffic và bài công khai, không có bài TECHX.
- `sale1` (không có `EmployeeProfile`): feed chỉ có bài công khai; `GET /news/posts/<traffic>` trả 404; `PUT /news/posts/<traffic>/reaction`, `GET …/reactions`, `GET …/comments`, `POST …/comments` đều trả 404; `GET /news/unread` không tính bài traffic.
- `sale1` gọi `PATCH /news/comments/<id>` và `DELETE /news/comments/<id>` với bình luận trên bài traffic: 404.
- `sale2`: thấy bài TECHX, không thấy bài traffic.
- `sale3` được gán (bằng SQL) một role có permission `news.github`: thấy cả bài traffic lẫn bài TECHX.
- Admin seed (role `admin`, `*`) thấy bài traffic; thêm overlay `deny news.github` cho admin đó thì không thấy nữa (404).
- Socket: `traffic1`, `sale1`, `sale3` cùng nối (lấy token từ `GET /auth/socket-token`, đợi 500 ms rồi `inbox.subscribe`). `traffic1` thả cảm xúc bài traffic thì `traffic1` và `sale3` nhận `news.reactions`, `sale1` không nhận.
- Thư viện ảnh còn chạy như cũ: `traffic1` tải 1 ảnh lên Thư viện thì admin seed (có `gallery.review` qua `*`) nhận `gallery.pending`, `sale1` không nhận. Đặt `CLOUDINARY_*`/R2 giả như memory `e2e-harness` để không tải thật; nếu không giả lập được R2 thì so `permissionHolderIds(prisma, "gallery.review")` với kết quả `reviewerIds` cũ trên cùng DB tạm.

Run: `BE=http://localhost:3011 node scratchpad/checks/audience.mjs | grep -c '^FAIL'`
Expected: `0`.

- [ ] **Step 5: Cập nhật `docs/04-hop-dong-api.md` mục Bản tin**

Thêm một đoạn ngắn: bài có phạm vi người xem (team hoặc phòng ban); ngoài phạm vi thì mọi route bài/cảm xúc/bình luận trả 404 như bài không tồn tại; `news.published`, `news.reactions`, `news.comments` của bài đó chỉ gửi tới người trong phạm vi.

- [ ] **Step 6: Snapshot**

`git diff -- <các file của task> > scratchpad/snapshots/task1.diff`. Không commit.

---

### Task 2: Đọc trang GitHub Trending

**Files:**
- Create: `CHATVCB_BE/src/link-preview/html-text.ts` (chuyển `decodeHtml` sang, nguyên văn, thêm `export`)
- Modify: `CHATVCB_BE/src/link-preview/link-preview.service.ts` (bỏ hàm, thêm import)
- Create: `CHATVCB_BE/src/news/constants/news.constants.ts`
- Create: `CHATVCB_BE/src/news/github/github-trending.ts`
- Test: `scratchpad/checks/trending-parse.mjs`, fixture `scratchpad/trending-html/{daily,weekly}.html` và `scratchpad/trending-lang/{typescript,python,javascript,go,rust,java}.html` (đều tải 2026-12-01, since=daily)

**Interfaces:**
- Produces (`news.constants.ts`), mỗi hằng có chú thích lý do:
  `NEWS_GITHUB_TRENDING_URL = "https://github.com/trending"`, `NEWS_GITHUB_MAIN_LABEL = "Nổi bật chung"`, `NEWS_GITHUB_MAIN_COUNT = 10`, `NEWS_GITHUB_LANGUAGE_COUNT = 5`, `NEWS_GITHUB_LANGUAGES = [{ slug: "typescript", label: "TypeScript" }, { slug: "python", label: "Python" }, { slug: "javascript", label: "JavaScript" }, { slug: "go", label: "Go" }, { slug: "rust", label: "Rust" }, { slug: "java", label: "Java" }] as const`, `NEWS_GITHUB_FETCH = { timeoutMs: 10_000, maxBytes: 2 * 1024 * 1024, maxRedirects: 3 }`, `NEWS_GITHUB_TICK_MS = 15 * 60_000`, `NEWS_GITHUB_POST_TIME = "08:00"`, `NEWS_GITHUB_EXTERNAL_PREFIX = "github-trending:"`, `NEWS_GITHUB_SOURCE_NAME = "GitHub Trending"`.
- Produces (`github-trending.ts`):
  - `type TrendingSince = "daily" | "weekly"`
  - `type TrendingRepo = { repo: string; url: string; description: string; language: string; stars: number; gained: number }`. `repo` là `owner/name`, `url` là `https://github.com/owner/name`, chuỗi rỗng khi thiếu mô tả/ngôn ngữ.
  - `parseTrending(html: string): TrendingRepo[]`: hàm thuần, regex theo spec mục 5, trả mọi repo trên trang theo thứ tự trang. Số `"30,771"` thành `30771`. Bỏ `<article>` không đọc được tên repo.
  - `fetchTrending(since: TrendingSince, language?: string): Promise<TrendingRepo[]>`: URL `${NEWS_GITHUB_TRENDING_URL}${language ? "/" + language : ""}?since=${since}`, gọi `fetchPublicHtml(url, NEWS_GITHUB_FETCH)`; `null` thì trả `[]`; lỗi mạng thì để ném lên.

- [ ] **Step 1: Viết script kiểm (sẽ FAIL vì chưa có module)**

`trending-parse.mjs` import `parseTrending` từ `$OUT/…/news/github/github-trending.js`, PASS khi:
- daily: `length === 16`; `[0]` = `{ repo: "elementalsouls/Claude-BugHunter", url: "https://github.com/elementalsouls/Claude-BugHunter", language: "Python", stars: 30771, gained: 1516 }` và `description` bắt đầu bằng `"A Claude Code skill bundle"`.
- weekly: `length === 15`, mọi `gained > 0`, mọi `stars >= gained`.
- 6 trang ngôn ngữ: số repo lần lượt typescript 18, python 23, javascript 10, go 13, rust 14, java 18; mọi `repo` khớp `/^[^/]+\/[^/]+$/`.
- daily đã xóa hết `<p class="col-9…">…</p>` và `<span itemprop="programmingLanguage">…</span>`: vẫn đủ 16, `description === ""`, `language === ""`.
- `parseTrending("<html></html>")` trả `[]`.
- Mô tả có `&amp;` được giải mã thành `&` (lấy repo nào có trong fixture, hoặc dùng chuỗi tự dựng).

- [ ] **Step 2: Chạy để thấy FAIL**

Run: `node scratchpad/checks/trending-parse.mjs`. Expected: lỗi không tìm thấy module.

- [ ] **Step 3: Chuyển `decodeHtml`, viết constants và `github-trending.ts`**

- [ ] **Step 4: Build kiểm, chạy lại**

Run: `npx tsc -p tsconfig.build.json --outDir $OUT && node scratchpad/checks/trending-parse.mjs | grep -c '^FAIL'`. Expected: `0`.
Thêm một lần gọi thật `fetchTrending("daily")` và `fetchTrending("daily", "typescript")`: cả hai ra > 0 repo.

- [ ] **Step 5: Snapshot** `scratchpad/snapshots/task2.diff`.

---

### Task 3: Tự đăng bài theo lịch

**Files:**
- Create: `CHATVCB_BE/src/news/github/github-post.ts` (hàm thuần dựng bài, như `facebook-post.ts`)
- Create: `CHATVCB_BE/src/news/github/news-github.service.ts`
- Create: `CHATVCB_BE/src/news/github/news-github.scheduler.ts`
- Create: `CHATVCB_BE/src/news/github/news-github.controller.ts`
- Modify: `CHATVCB_BE/src/news/news.module.ts` (thêm 1 controller, 2 provider)
- Modify: `CHATVCB_BE/src/news/posts/news.presenter.ts` (`sourceOf`)
- Modify: `docs/04-hop-dong-api.md` (`NewsSource.kind` có `github`), `docs/06-chay-va-trien-khai.md` (bảng env, ngay sau các dòng `FACEBOOK_*`)
- Test: `scratchpad/checks/github-post.mjs`

**Interfaces:**
- Consumes: `fetchTrending`, `TrendingRepo`, `TrendingSince` (Task 2); `emitNewsEvent`, `NewsAudience` (Task 1); `vnDateKey`, `vnWeekday`, `periodKeyOf`, `dueAtOf`, `formatDayMonth` từ `report/schedule/report-schedule.js`; `normalizeTeam` từ `auth/helpers.js`; `hasPrismaCode`.
- Produces:
  - `type TrendingSection = { label: string; repos: TrendingRepo[] }`
  - `pickSections(main: TrendingRepo[], languages: TrendingSection[]): TrendingSection[]`: mục `NEWS_GITHUB_MAIN_LABEL` = `main.slice(0, NEWS_GITHUB_MAIN_COUNT)`; mỗi mục ngôn ngữ (giữ thứ tự `languages`) = tối đa `NEWS_GITHUB_LANGUAGE_COUNT` repo đầu chưa xuất hiện ở các mục trước (so theo `repo`); bỏ mục rỗng.
  - `assembleGithubPost(since: TrendingSince, dateKey: string, sections: TrendingSection[]): { title: string; blocks: NewsBlock[] }`: câu chữ đúng Global Constraints. Khối mở đầu, rồi mỗi mục một `heading` = `label`, mỗi repo một `paragraph` gồm các dòng `<i>. owner/name / [description] / [language · ]⭐ <stars vi-VN> · +<gained vi-VN> hôm nay|tuần qua / url` (đánh số lại từ 1 mỗi mục), bỏ dòng hoặc phần trống.
  - `githubExternalId(since: TrendingSince, periodKey: string): string` → `github-trending:<since>:<periodKey>`.
  - `NewsGithubService.ready(): boolean` (có ít nhất một env) và `NewsGithubService.postDue(now?: Date): Promise<void>`: với mỗi kỳ (`daily` khóa `vnDateKey(now)`, `weekly` khóa `periodKeyOf("weekly", …)`), nếu `now >= dueAtOf(khóa, "08:00")` và chưa có `externalId` thì tìm phạm vi (team chuẩn hóa; mã phòng ban → id, không có thì log và dừng), `fetchTrending(since)` cho trang chung (lỗi hoặc `[]` thì log và dừng), rồi lần lượt `fetchTrending(since, slug)` cho từng `NEWS_GITHUB_LANGUAGES` (lỗi thì log, coi như `[]`), `pickSections`, `assembleGithubPost`, rồi `newsPost.create` thẳng `status: "published"` kèm `externalId/externalUrl/externalName/audience*`. P2002 thì bỏ qua. Cuối cùng `emitNewsEvent(…, "news.published", { id, title, source: NEWS_GITHUB_SOURCE_NAME })`. Lỗi của một kỳ không chặn kỳ kia.
  - `NewsGithubScheduler`: `onModuleInit` gặp `!ready()` thì log một lần rồi thôi; ngược lại `setInterval(tick, NEWS_GITHUB_TICK_MS)` và gọi `void this.tick()` ngay một lần. Cờ `running` và `onModuleDestroy` giống `NewsFacebookScheduler`.
  - `sourceOf`: `externalId?.startsWith(NEWS_GITHUB_EXTERNAL_PREFIX)` thì `kind: "github"`, còn lại giữ `"facebook"`.
  - `NewsGithubService.hide(id: string)`: `newsPost.findUnique` chọn `externalId`; không có hoặc không bắt đầu bằng prefix thì `postNotFound()`; còn lại `return this.news.unpublish(id)` (inject `NewsService`).
  - `NewsGithubController` (`@Controller("news/github")`, `@UseGuards(JwtAuthGuard, PermissionsGuard)` như `NewsFacebookController`): `@Post("posts/:id/hide") @RequirePermissions(P.news.github) hide(@Param("id", ParseUUIDPipe) id)`.

- [ ] **Step 1: Viết script kiểm `assembleGithubPost` (FAIL vì chưa có)**

PASS khi, với `main = parseTrending(daily.html)` và 6 mục ngôn ngữ từ fixture `trending-lang`, `dateKey = "2026-12-01"`:
- `pickSections`: mục đầu `label === "Nổi bật chung"` có 10 repo; các mục sau ≤ 5 repo; **không `repo` nào lặp** giữa các mục; bỏ fixture `go` (truyền `repos: []`) thì không có mục `Go`.
- `title === "Top repo GitHub hôm nay · 01/12"`; weekly cùng ngày thì `"Top repo GitHub tuần qua · 01/12"`.
- `blocks[0]` là `paragraph` `` `${n} repo được gắn sao nhiều nhất trên GitHub hôm nay, chia theo ngôn ngữ.` `` với `n` = tổng repo các mục; `blocks.length === 1 + số mục + n` và `<= 100`.
- `blocks[1]` là `{ type: "heading", text: "Nổi bật chung" }`; `blocks[2].text` bắt đầu bằng `"1. elementalsouls/Claude-BugHunter\n"`, chứa `"Python · ⭐ 30.771 · +1.516 hôm nay"` và kết thúc bằng `"https://github.com/elementalsouls/Claude-BugHunter"`.
- Paragraph đầu của mỗi mục ngôn ngữ bắt đầu bằng `"1. "`.
- Repo không mô tả, không ngôn ngữ: dòng thứ hai của paragraph bắt đầu ngay bằng `"⭐ "`.
- Chỉ 1 mục, 3 repo: `blocks[0].text` bắt đầu bằng `"3 repo"`, `blocks.length === 5`.
- `isPublishable(title, blocks) === true`.

- [ ] **Step 2: Chạy để thấy FAIL**

- [ ] **Step 3: Viết `github-post.ts`, service, scheduler, đăng ký module, sửa `sourceOf`**

- [ ] **Step 4: Build kiểm, chạy script, rồi chạy thật trên `$TMPDB`**

Chạy :3011 với `NEWS_GITHUB_TEAM=Traffic` (chữ hoa, để kiểm Review Focus #2). Kiểm `date` trước: nếu giờ VN chưa tới 08:00 thì bài ngày chưa ra, chỉ bài tuần (khóa `2026-11-30`) ra. Cách kiểm:
- Log BE không lỗi; DB có bài `github-trending:weekly:2026-11-30` (và `daily:<hôm nay>` nếu đã qua 08:00) với `audienceTeam = "traffic"`.
- `traffic1`: `GET /news/posts` có bài, `source.kind === "github"`. `sale1` không thấy.
- Tắt rồi khởi động lại BE: vẫn chỉ 1 bài mỗi kỳ (`count` theo `externalId` = 1).
- Chạy lại với `NEWS_GITHUB_DEPARTMENT=KHONGCO` (không đặt team) trên kỳ chưa có bài: log báo mã không tồn tại, không có bài mới.
- Không đặt env nào: log "chưa cấu hình", không có bài.
- Ẩn: `sale1` gọi `POST /news/github/posts/<id>/hide` thì 403; `sale3` (có `news.github`) gọi trên bài admin thường thì 404; `sale3` ẩn bài GitHub thì 200, bài rời feed của `traffic1`, khởi động lại BE thì kỳ đó vẫn không có bài mới.

- [ ] **Step 5: Cập nhật docs 04 (kind `github`, route ẩn) và 06 (hai biến env, cùng định dạng bảng với `FACEBOOK_*`)**

- [ ] **Step 6: Snapshot** `scratchpad/snapshots/task3.diff`.

---

### Task 4: FE hiện nguồn GitHub

**Files:**
- Modify: `CHATVCB_FE/src/types/index.ts:785-786` (`NewsSource`)
- Create: `CHATVCB_FE/src/lib/newsConstants.ts`
- Modify: `CHATVCB_FE/src/lib/access.ts` (khối `news`)
- Modify: `CHATVCB_FE/src/api/client.ts` (thêm 1 method cạnh `unpublishNewsPost`; file có phần Google chưa commit, đừng đụng chỗ khác)
- Modify: component cha truyền quyền vào `NewsPostMenu` (tìm bằng `grep -rn "<NewsPostMenu" src`)
- Modify: `CHATVCB_FE/src/features/news/utils/feed.ts` (`facebookUrl` → `source`)
- Modify: `CHATVCB_FE/src/features/news/components/NewsPostView.tsx`
- Modify: `CHATVCB_FE/src/features/news/components/NewsPostMenu.tsx`
- Modify: `CHATVCB_FE/src/styles/news.css` (thêm cụm ở cuối)

**Interfaces:**
- Consumes: BE trả `source: { kind: "facebook" | "github"; name; url } | null` (Task 3).
- Produces:
  - `type NewsSource = { kind: 'facebook' | 'github'; name: string; url: string }` (sửa chú thích cho đúng cả hai nguồn).
  - `NEWS_SOURCE_LABEL: Record<NewsSource['kind'], string> = { facebook: 'Facebook', github: 'GitHub' }`.
  - Trong `feed.ts`, kiểu tác giả thay `facebookUrl: string | null` bằng `source: { kind: NewsSource['kind']; url: string } | null`.
  - `P.news.github = 'news.github'` trong `lib/access.ts`.
  - `api.hideNewsGithubPost(id: string): Promise<NewsPost>` → `POST /news/github/posts/${id}/hide`.

- [ ] **Step 1: Sửa type, constants, `feed.ts`; `grep -rn "facebookUrl" src` phải ra 0 dòng**

- [ ] **Step 2: `NewsPostView`**: avatar nguồn dùng `FacebookFilled` hoặc `GithubOutlined` theo `kind`, class `news-post-fb-avatar` hoặc `news-post-gh-avatar`; link sau giờ đăng hiện `NEWS_SOURCE_LABEL[kind]`.

- [ ] **Step 3: `NewsPostMenu`**: mục mở bài gốc có `key: 'source'`, nhãn `` `Mở trên ${NEWS_SOURCE_LABEL[kind]}` ``, icon theo `kind`. Thêm prop `canHideGithub: boolean` (cha tính bằng `can(user, P.news.github)`). Bài `kind === 'github'`: không có "Sửa", "Gỡ về nháp", "Xóa"; có `canHideGithub` thì thêm mục `key: 'hide'`, nhãn `Ẩn bài`, `Modal.confirm` (`Ẩn bài này khỏi Bản tin?`, nút `Ẩn`) gọi `api.hideNewsGithubPost(post.id)` rồi `invalidateQueries({ queryKey: queryKeys.newsLibrary })`, lỗi `message.error(errorText(err, 'Không thực hiện được.'))`. Bài khác giữ nguyên menu cũ. Điều kiện hiện nút menu ở cha (`hasMenu`) phải tính cả trường hợp này.

- [ ] **Step 4: CSS** ở cuối `news.css`: `/* Nguồn GitHub */ .news-post-gh-avatar { background: #24292f; color: #fff; }`.

- [ ] **Step 5: Kiểm**

Run: `npm run build` trong `CHATVCB_FE`. Expected: không lỗi TypeScript.
Chạy Vite :5174 trỏ BE :3011 (memory `e2e-harness`), đăng nhập `traffic1`: thấy bài "Top repo GitHub …" với avatar GitHub, chữ "GitHub" sau giờ, menu chỉ có "Mở trên GitHub" (mở trang trending), link repo trong thân bài bấm được. Đăng nhập `sale3` (có `news.github`): menu có thêm "Ẩn bài", ẩn xong bài biến khỏi feed. Bài Facebook và bài admin thường vẫn đủ "Sửa / Gỡ về nháp / Xóa" như cũ. Chụp ảnh màn vào scratchpad. Xóa `vite.e2e.config.ts` sau khi xong.

- [ ] **Step 6: Snapshot** `scratchpad/snapshots/task4.diff`.

---

### Task 5: Rà cuối

- [ ] `git status --short` và `git diff --stat` ở cả hai repo, so với `scratchpad/baseline/*`: chỉ thêm các file của plan.
- [ ] `git blame` các dòng cũ bị sửa hoặc xóa: tất cả là `mac`.
- [ ] Không còn `console.log`, không đụng `package-lock.json`, `dist/`, `.env`.
- [ ] Xóa `$OUT`, DB tạm, `vite.e2e.config.ts`. Nếu `:3010` đang chạy thì `curl localhost:3010/api/health` vẫn OK.
- [ ] Báo cáo: file đã đổi, kết quả từng script, phần nào chưa kiểm được (ví dụ giá trị team/phòng ban thật trên prod).
