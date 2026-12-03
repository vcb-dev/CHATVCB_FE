# Trending GitHub trên Bản tin (chỉ phòng ban/nhóm được chọn) — thiết kế

Ngày: 2026-12-01 · Repo: CHATVCB_BE + CHATVCB_FE · Nhánh: `hhoang`

> **Cập nhật 2026-12-02:** bỏ hẳn `team` (`NEWS_GITHUB_TEAM`, cột `audienceTeam`). Phạm vi xem chỉ dựa vào hồ sơ nhân sự: Phòng ban (`NEWS_GITHUB_DEPARTMENT`, mã phòng ban) + Nhóm (`NEWS_GITHUB_GROUP`, tên nhóm, tùy chọn). Màn Nhân sự lưu Phòng ban/Nhóm bằng **tên** (cột `department`/`departmentGroup`), không ghi `departmentId`, nên BE tra theo tên khi hồ sơ chưa có khóa. Ẩn bài giữ quyền `news.github`.
>
> **Cập nhật 2026-12-02 (2):** mỗi kỳ không còn một bài gộp. Đăng 1 bài "Top repo nổi bật" và 1 bài riêng cho mỗi ngôn ngữ, mỗi bài 10 repo, không loại repo trùng giữa các bài. `externalId` thêm đuôi `:all` hoặc `:<slug>`. Bảng tin chia tab theo nguồn: Nội bộ (mặc định, luôn có), Facebook, GitHub. Tab nguồn ngoài chỉ hiện khi người xem có bài xem được (`GET /news/sources`). Không còn tab "Tất cả"; `GET /news/posts` không kèm `source` vẫn trả mọi nguồn cho app mobile. Các mục bên dưới về "mục Nổi bật chung / mục ngôn ngữ trong một bài" đã cũ.
>
> **Cập nhật 2026-12-02 (3):** Bảng tin có tìm kiếm và lọc, áp trong tab đang mở. Ô "Tìm trong bản tin" tìm theo tiêu đề và nội dung. Lọc thời gian (Mọi lúc / Hôm nay / 7 ngày / 30 ngày / Chọn ngày) có ở mọi tab. Tab GitHub có thêm lọc ngôn ngữ (Nổi bật, TypeScript, …) và kỳ (Hằng ngày / Hằng tuần). Đổi tab vẫn giữ từ khóa và thời gian. Tìm trong nội dung dùng SQL tra id (`posts/news-search.ts`), không cần migration.

## 1. Mục tiêu

Mỗi sáng Bản tin tự có một bài "Top repo GitHub hôm nay", sáng thứ Hai có thêm bài "Top repo GitHub tuần qua". Mỗi bài có mục "Nổi bật chung" (10 repo) rồi một mục cho mỗi ngôn ngữ TypeScript, Python, JavaScript, Go, Rust, Java (5 repo mỗi mục), khoảng 40 repo. Chỉ người có **Phòng ban** (và **Nhóm**, nếu cấu hình) trên hồ sơ nhân sự khớp cấu hình env, cùng người có quyền mới **`news.github`**, mới thấy bài. Người có `news.github` còn **ẩn** được bài. Admin có sẵn quyền này qua `*`; leader tech được cấp bằng một vai trò tạo trong màn Phân quyền. Người còn lại không thấy và không có đường nào đọc được bài.

## 2. Phạm vi

**Làm**
- BE đọc `https://github.com/trending?since=daily|weekly` và 6 trang theo ngôn ngữ (`/trending/<slug>?since=…`), đăng 1 bài tổng hợp chia mục mỗi kỳ.
- Thêm phạm vi người xem cho `NewsPost` (phòng ban, và nhóm trong phòng nếu có) và lọc ở mọi lối đọc bài.
- FE hiện nguồn "GitHub Trending" với biểu tượng GitHub, menu "Mở trên GitHub".
- Quyền mới `news.github` ("Xem và ẩn bài Trending GitHub"): người có quyền thấy mọi bài GitHub và có nút "Ẩn bài".

**Không làm**
- Không tóm tắt bằng AI, không dịch mô tả: giữ mô tả gốc tiếng Anh.
- Không có nút bật/tắt hay màn quản lý trên UI: bài kéo tự động, cấu hình bằng env.
- Không thêm ô chọn phòng ban/nhóm khi admin tự soạn bài: bài admin vẫn công khai như cũ.
- Không dùng `User.team` để xét quyền xem.
- Không đổi luồng kéo bài Facebook, không đổi quyền `news.publish`.
- Không thêm khái niệm "leader" vào dữ liệu: leader tech là người được gán vai trò có `news.github`.
- Không có nút "Hiện lại" riêng: bài đã ẩn nằm ở tab Nháp, người có `news.publish` (admin) đăng lại theo luồng sẵn có.
- Không thêm dependency.

## 3. Dữ liệu

`NewsPost` thêm hai cột (kèm migration trong `prisma/migrations/`):

```prisma
/// Phạm vi người xem theo hồ sơ nhân sự: phòng ban, và nhóm trong phòng đó nếu có; cả hai null là bài công khai.
/// Không khóa ngoại: phòng ban/nhóm bị xóa thì bài không khớp ai (đóng lại, không mở ra).
audienceDepartmentId String?
audienceGroupId      String?

@@index([audienceDepartmentId])
@@index([audienceGroupId])
```

Bài GitHub dùng lại các cột nguồn có sẵn:

| Cột | Bài ngày | Bài tuần |
|---|---|---|
| `externalId` | `github-trending:daily:<YYYY-MM-DD giờ VN>` | `github-trending:weekly:<YYYY-MM-DD thứ Hai giờ VN>` |
| `externalUrl` | `https://github.com/trending?since=daily` | `https://github.com/trending?since=weekly` |
| `externalName` | `GitHub Trending` | `GitHub Trending` |
| `authorId` | null | null |

`externalId @unique` sẵn có bảo đảm mỗi kỳ đúng một bài, kể cả khi BE khởi động lại hoặc chạy nhiều bản.

## 4. Quy tắc người xem

Người xem `viewer = { departmentId, groupId, seesAll }`:
- `seesAll` = `hasPermissions(user.permissions, [P.news.github])` (admin có qua `*`); có thì khỏi tra hồ sơ.
- `departmentId` = `EmployeeProfile.departmentId`; chưa có thì tra `Department` theo tên ở `EmployeeProfile.department`.
- `groupId` = `EmployeeProfile.departmentGroupId`; chưa có thì tra `DepartmentGroup` theo (`departmentId`, tên ở `EmployeeProfile.departmentGroup`).

Bài hiện với viewer khi **một trong ba** đúng:
1. `viewer.seesAll`;
2. `audienceDepartmentId` null **và** `audienceGroupId` null (bài công khai);
3. `viewer.departmentId` có giá trị, `audienceDepartmentId = viewer.departmentId`, và (`audienceGroupId` null **hoặc** `audienceGroupId = viewer.groupId`).

`news.publish` không cho thấy bài có phạm vi: chỉ `news.github` mới cho thấy.

Những chỗ áp:

| Lối vào | Chỗ sửa | Ngoài phạm vi |
|---|---|---|
| `GET /news/posts` | `NewsService.listPublished` | không có trong danh sách |
| `GET /news/drafts` | `NewsService.listDrafts` | không có trong danh sách |
| `GET /news/posts/:id` | `NewsService.get` | 404 như bài không tồn tại |
| `GET /news/unread` | `NewsUnreadService.count` | không tính |
| cảm xúc (đặt, gỡ, xem danh sách) | `assertPublishedPost` | 404 |
| bình luận (xem, viết) | `assertPublishedPost` | 404 |
| socket `news.published`, `news.reactions`, `news.comments` | nơi phát | không nhận |

Socket: bài công khai giữ nguyên `emitToAll`/`emitToAllExcept`. Bài có phạm vi thì gom id user `isActive` có hồ sơ khớp cùng luật trên (khóa nếu có, không thì tên phòng ban/nhóm) cùng người giữ `news.github`, rồi `ChatEvents.emitToUsers`.

Người giữ một quyền: tách thân `GalleryAccess.reviewerIds` (lọc SQL theo role/overlay rồi tính lại bằng `computeEffectivePermissions`, vì overlay deny thắng cả `*`) thành helper chung `permissionHolderIds(prisma, permission)` ở `src/auth/permissions/permission-holders.ts`. `reviewerIds` gọi lại helper này với `P.gallery.review`, hành vi không đổi.

## 4b. Ẩn bài GitHub

- Quyền mới `P.news.github = "news.github"`, nhãn `"Xem và ẩn bài Trending GitHub"`, thêm vào nhóm Bản tin. Màn Phân quyền tự hiện quyền này vì nó đọc `PERMISSION_GROUPS`. FE `src/lib/access.ts` thêm cùng khóa.
- Route mới `POST /news/github/posts/:id/hide` (`NewsGithubController`, `@RequirePermissions(P.news.github)`). Bài không phải GitHub (`externalId` không bắt đầu bằng `github-trending:`) hoặc không tìm thấy thì 404. Còn lại gọi lại `NewsService.unpublish(id)` sẵn có (đưa về nháp) và trả `NewsPost`.
- Ẩn giữ nguyên `externalId`, nên bộ hẹn giờ coi kỳ đó đã đăng, **không đăng lại**. Vì "Xóa" sẽ làm mất `externalId` khiến bài bị đăng lại sau 15 phút, menu FE của bài GitHub **không có "Sửa", "Gỡ về nháp", "Xóa"**, chỉ có "Mở trên GitHub" và (nếu có `news.github`) "Ẩn bài".
- Hộp xác nhận: tiêu đề `Ẩn bài này khỏi Bản tin?`, nút `Ẩn`; lỗi báo `Không thực hiện được.` như các mục menu khác.

## 5. Kéo và đăng

**Cấu hình (env)**

| Biến | Ý nghĩa |
|---|---|
| `NEWS_GITHUB_DEPARTMENT` | `Department.code` được xem (bắt buộc) |
| `NEWS_GITHUB_GROUP` | tên nhóm trong phòng ban đó (tùy chọn; bỏ trống thì cả phòng) |

Thiếu `NEWS_GITHUB_DEPARTMENT` thì scheduler không làm gì. Mã phòng ban không tồn tại, hoặc phòng không có nhóm tên đó, thì bỏ qua lần đó và ghi log, **không bao giờ đăng bài công khai hay nới ra cả phòng**.

**Lịch** (`NewsGithubScheduler`, `setInterval` 15 phút + cờ `running`, mẫu `NewsFacebookScheduler`)
- Bài ngày: từ 08:00 giờ VN, nếu chưa có `externalId` của hôm nay.
- Bài tuần: từ 08:00 thứ Hai giờ VN, nếu chưa có `externalId` của tuần (khoá = ngày thứ Hai, `periodKeyOf('weekly', …)`). Thứ Hai BE nghỉ thì lần chạy đầu tiên trong tuần sẽ đăng bù.
- Kiểm `externalId` trong DB trước, có rồi thì không gọi GitHub.

**Nguồn** (đo thật 2026-12-01: 7 trang ra 101 repo khác nhau; mỗi trang tối đa 25)
- Trang chung `https://github.com/trending?since=<since>` cho mục "Nổi bật chung".
- 6 trang ngôn ngữ `https://github.com/trending/<slug>?since=<since>`, `slug`/nhãn: `typescript`/TypeScript, `python`/Python, `javascript`/JavaScript, `go`/Go, `rust`/Rust, `java`/Java (hằng số, đổi danh sách là sửa một chỗ).
- Gọi **lần lượt** (không song song), 7 lần mỗi kỳ. Trang chung lỗi hoặc ra 0 repo thì **không đăng** kỳ đó (thử lại lần quét sau). Một trang ngôn ngữ lỗi thì bỏ mục đó, ghi log, vẫn đăng.
- OSS Insight API đã bị loại: bảng trending của họ ngừng từ 2026-03-01 (thử thật trả rỗng).

**Đọc trang** (`github-trending.ts`)
- Tải bằng `fetchPublicHtml` (link-preview) với timeout 10 giây, tối đa 2 MB, 3 lần chuyển hướng.
- Tách từng `<article class="Box-row">`, lấy:
  - `repo` từ `<h2 …><a … href="/owner/name">`;
  - `description` từ `<p class="col-9 …">` (có thể không có);
  - `language` từ `itemprop="programmingLanguage"` (có thể không có);
  - `stars` từ thẻ `<a href="/owner/name/stargazers">`;
  - `gained` từ `N stars today|this week`.
- Chữ giải mã bằng `decodeHtml` (chuyển từ `link-preview.service.ts` sang file riêng để dùng chung, không sửa nội dung).
- Không đọc được repo nào thì không đăng, ghi log, lần quét sau thử lại.

**Nội dung bài** (khối `heading` / `paragraph` có sẵn)
- Tiêu đề: `Top repo GitHub hôm nay · dd/mm` hoặc `Top repo GitHub tuần qua · dd/mm`.
- Khối mở đầu `paragraph`: `<n> repo được gắn sao nhiều nhất trên GitHub hôm nay, chia theo ngôn ngữ.` (`…7 ngày qua, …`), với `n` là tổng số repo trong bài.
- Chọn repo: mục "Nổi bật chung" lấy 10 repo đầu trang chung (giữ thứ tự của GitHub). Mỗi mục ngôn ngữ lấy 5 repo đầu trang đó **chưa có ở mục trước**. Mục rỗng thì bỏ.
- Mỗi mục: một khối `heading` là tên mục ("Nổi bật chung", "TypeScript"…). Mỗi repo trong mục: **một** khối `paragraph` nhiều dòng, đánh số lại từ 1 trong mỗi mục:
  ```
  1. owner/name
  <mô tả gốc, nếu có>
  <Ngôn ngữ · >⭐ 30.771 · +1.516 hôm nay
  https://github.com/owner/name
  ```
  FE đã hiện `pre-wrap` và tự biến link thành đường dẫn bấm được. Bài đủ 7 mục cỡ 1 + 7 + 40 = 48 khối, dưới trần `NEWS_LIMITS.blocks = 100`.
- Đăng: tạo bài `published` luôn (không qua nháp vì không có ảnh), `publishedAt = now`, ghi `audienceDepartmentId`/`audienceGroupId`. Trùng `externalId` (P2002) là kỳ đó đã có bài.
- Phát `news.published` `{ id, title, source: "GitHub Trending" }` tới người trong phạm vi.

## 6. Hợp đồng FE–BE

- `NewsSource.kind`: `'facebook' | 'github'`. BE trả `github` khi `externalId` bắt đầu bằng `github-trending:`. FE cũ chỉ biết `facebook` vẫn chạy được: nó chỉ dùng `name` và `url`.
- Endpoint mới duy nhất: `POST /news/github/posts/:id/hide` (mục 4b). Không thêm trường `audience` vào response (FE không cần).

FE:
- `api/client.ts`: `hideNewsGithubPost(id: string): Promise<NewsPost>`. File này đang có phần Google chưa commit, chỉ thêm method cạnh `unpublishNewsPost`.
- `lib/access.ts`: `P.news.github`.
- `utils/feed.ts`: `facebookUrl` → `source: { kind, url } | null`.
- `NewsPostView`, `NewsPostMenu`: chọn icon (`FacebookFilled` / `GithubOutlined`) và nhãn theo `kind`; nhãn lấy từ `src/lib/newsConstants.ts`. Menu bài GitHub theo mục 4b.
- `styles/news.css`: avatar nguồn GitHub (nền tối), thêm cụm mới ở cuối file.

## 7. Bố cục file

BE (gốc `src/news/` không thêm file):
```
src/news/constants/news.constants.ts      hằng của tính năng
src/news/audience/news-audience.ts         viewerOf, newsAudienceWhere, audienceOf, emitNewsEvent
src/news/github/github-trending.ts         tải + đọc trang trending
src/news/github/news-github.service.ts     dựng bài, đăng, phát socket
src/news/github/news-github.scheduler.ts   lịch quét
src/news/github/news-github.controller.ts  POST /news/github/posts/:id/hide
src/auth/permissions/permission-holders.ts permissionHolderIds (tách từ GalleryAccess.reviewerIds)
src/link-preview/html-text.ts              decodeHtml (chuyển từ link-preview.service.ts)
prisma/migrations/20261201090000_news_audience/migration.sql
```
FE:
```
src/lib/newsConstants.ts                   nhãn nguồn bài
```

## 8. Lỗi

| Tình huống | Xử lý |
|---|---|
| GitHub lỗi mạng, 4xx/5xx, không phải HTML | log cảnh báo, không đăng, quét lại sau 15 phút |
| GitHub đổi giao diện, trang chung đọc ra 0 repo | như trên |
| Một trang ngôn ngữ lỗi hoặc rỗng | bỏ mục đó, log, vẫn đăng |
| Thiếu env | scheduler không chạy, log 1 lần lúc khởi động |
| Mã phòng ban không tồn tại | log, không đăng |
| Phòng ban bị xóa sau khi đăng | bài không khớp ai (chỉ người có `news.github` còn thấy) |

## 9. Kiểm

- Build BE và FE.
- Bộ đọc: chạy trên các trang trending đã lưu (chung + 6 ngôn ngữ), ra đủ số repo với số liệu đúng; HTML hỏng thì ra mảng rỗng.
- Chọn mục: không repo nào lặp giữa các mục; mục chung 10, mục ngôn ngữ ≤ 5; trang ngôn ngữ thiếu thì không có mục đó.
- Chạy BE :3011 với DB tạm, đặt `NEWS_GITHUB_DEPARTMENT` (+ `NEWS_GITHUB_GROUP`) theo dữ liệu thử:
  - `traffic1` thấy bài, đặt cảm xúc và bình luận được, nhận socket.
  - `sale1` không thấy trong feed/nháp/chưa đọc; `GET /news/posts/:id`, cảm xúc, bình luận trả 404; không nhận socket.
  - Gắn `sale2` vào phòng ban được cấu hình qua `NEWS_GITHUB_DEPARTMENT` thì `sale2` thấy bài.
  - Quét hai lần trong cùng kỳ vẫn chỉ 1 bài.
  - `sale3` được gán vai trò có `news.github`: thấy bài, nhận socket, ẩn được; sau khi ẩn, bài rời feed của `traffic1`, BE khởi động lại cũng không đăng lại kỳ đó.
  - `sale1` (không có `news.github`) gọi route ẩn: 403. Ẩn bài không phải GitHub: 404.
  - Thư viện ảnh: `gallery.pending` vẫn tới đúng người duyệt sau khi tách `permissionHolderIds`.
- Migration kiểm bằng DB tạm (không đụng schema `chatvcb` dùng chung).
- `git diff --stat` chỉ có file kể trên; blame mọi dòng cũ bị sửa đều là `mac`.

## 10. Tài liệu

- `docs/04-hop-dong-api.md` mục Bản tin: phạm vi người xem, nguồn `github`, ba sự kiện socket chỉ tới người trong phạm vi.
- `docs/06-chay-va-trien-khai.md`: thêm `NEWS_GITHUB_DEPARTMENT`, `NEWS_GITHUB_GROUP`.
