# Private AI Gallery: mô hình AI, gói phụ thuộc và lý do thiết kế

Cập nhật lần cuối: 2026-06-06

Tài liệu này tổng hợp toàn bộ mô hình AI, bộ xử lý, gói phụ thuộc thời gian chạy, trường hợp sử dụng tính năng, luồng xử lý và các đánh đổi kỹ thuật hiện tại của dự án Private AI Gallery.

## Tóm tắt

Private AI Gallery là thư viện ảnh ưu tiên chạy cục bộ, có thêm captioning qua đám mây khi người dùng cấu hình khóa API. Khi tải lên ảnh ở trang chính, hệ thống chỉ làm các việc nhẹ: lưu file gốc, tạo ảnh thu nhỏ và ghi siêu dữ liệu cơ bản. Các tác vụ AI nặng sẽ chạy theo nhu cầu ở từng trang tính năng.

- Tìm kiếm thông minh và phát hiện ảnh trùng dùng vector embedding từ `CLIP`.
- Trang OCR dùng `EasyOCR` để trích xuất chữ tiếng Việt và tiếng Anh.
- Trang mô tả hình ảnh dùng `Gemini` nếu có khóa API hợp lệ; nếu không có hoặc lỗi thì dự phòng sang `Florence-2` cục bộ.
- Trang tách nền dùng `rembg`; nếu thiếu model/gói này thì API trả lỗi rõ thay vì tạo mask mô phỏng.

Nguyên tắc chính: chạy AI theo nhu cầu. Tải lên phải nhanh, còn OCR, captioning, duplicate quét hoặc tách nền chỉ chạy khi người dùng vào đúng luồng làm việc đó.

## Cấu hình

Cấu hình được đọc từ `apps/api/.env` bởi `private_ai_gallery_api.core.config`.

| Biến cấu hình | Giá trị mặc định | Vai trò |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://gallery:gallery@localhost:5432/private_ai_gallery` | Chuỗi kết nối database cho SQLAlchemy/PostgreSQL. |
| `IMAGE_STORAGE_DIR` | `.data` trong `apps/api` | Thư mục lưu ảnh gốc và ảnh thu nhỏ. |
| `CLIP_MODEL_ID` | `openai/clip-vit-base-patch32` | Model CLIP cục bộ để tạo vector embedding ảnh và text. |
| `CAPTION_MODEL_ID` | `microsoft/Florence-2-base` | Model captioning cục bộ dùng làm dự phòng. |
| `GEMINI_API_KEY` | chưa có | khóa API tùy chọn để dùng Gemini cho caption tiếng Việt tốt hơn. |

API tự load file `apps/api/.env` trước khi đọc `os.getenv`. Nếu biến môi trường đã được export từ shell, giá trị trong shell sẽ được ưu tiên vì loader dùng `os.environ.setdefault`.

## Danh sách model và bộ xử lý AI

| Model / bộ xử lý | Dịch vụ | Cục bộ hay đám mây | Vai trò hiện tại |
| --- | --- | --- | --- |
| `openai/clip-vit-base-patch32` | `clip_service.py` | Cục bộ | Tạo vector embedding ảnh/text, phục vụ tìm kiếm thông minh và phát hiện ảnh trùng. |
| `microsoft/Florence-2-base` | `caption_service.py` | Cục bộ | Tạo dự phòng caption ngắn và caption chi tiết. |
| `gemini-1.5-flash` | `caption_service.py` | Đám mây | Nguồn chính để tạo mô tả tiếng Việt khi có `GEMINI_API_KEY`. |
| `EasyOCR` reader `["vi", "en"]` | `ocr_service.py` | Cục bộ | OCR tiếng Việt và tiếng Anh. |
| `rembg` | `bg_removal_service.py` | Gói/model cục bộ | Tách nền thật nếu gói được cài. |

## Trường hợp sử dụng theo tính năng

### 1. Tải lên ảnh ở thư viện chính

Mục tiêu: thêm ảnh thật nhanh, không bị chặn bởi inference AI.

Luồng hiện tại:

1. Người dùng tải lên ảnh ở trang chính.
2. API lưu ảnh gốc.
3. API tạo ảnh thu nhỏ.
4. API lưu siêu dữ liệu cơ bản: tên file, loại file, kích thước file, kích thước ảnh, đường dẫn file, trạng thái.
5. API không chạy vector embedding, OCR hoặc captioning.

Lý do:

- Tải lên cần nhanh và dễ hiểu.
- AI job tốn CPU/GPU/thời gian hơn nhiều so với lưu file.
- Không phải ảnh nào cũng cần OCR, captioning hoặc duplicate quét.

Đánh đổi:

- Ảnh mới tải lên chưa có `CLIP vector embedding`.
- Tìm kiếm thông minh và duplicate quét có thể phải tự tạo vector embedding sau đó.

### 2. Tìm kiếm thông minh

Mục tiêu: tìm ảnh bằng nội dung hình ảnh, tên file, OCR text, caption, tag và loại ảnh.

Dịch vụ: `SearchService`

Luồng xử lý:

1. Chuẩn hóa câu tìm kiếm.
2. Thử tạo text vector embedding bằng CLIP.
3. Duyệt từng ảnh:
   - Nếu ảnh chưa có image vector embedding, tạo vector embedding từ file gốc theo cơ chế on-demand.
   - Tính điểm hình ảnh bằng độ tương đồng cosine.
   - Tính điểm siêu dữ liệu từ tên file và loại file.
   - Tính điểm OCR bằng fuzzy match.
   - Tính điểm caption, caption chi tiết, tag và image type.
4. Gộp điểm:
   - Nếu có match từ OCR hoặc AI content: `0.45 hình ảnh + 0.25 OCR + 0.20 AI + 0.10 siêu dữ liệu`.
   - Nếu không có OCR/AI match: lấy `max(hình ảnh, siêu dữ liệu)`.
5. Trả về danh sách ảnh đã sắp xếp theo điểm, kèm `score` và `reason`.

Vì sao dùng CLIP:

- CLIP là lựa chọn phổ biến cho liên kết text-image.
- Chạy cục bộ được qua `transformers`.
- Dùng chung được cho cả tìm kiếm và duplicate detection.

Giới hạn:

- `openai/clip-vit-base-patch32` không chuyên cho tiếng Việt.
- Query tiếng Việt có thể vẫn tìm được nhờ OCR/caption siêu dữ liệu, nhưng tìm kiếm hình ảnh thuần bằng tiếng Việt sẽ yếu hơn tiếng Anh.

### 3. Phát hiện ảnh trùng lặp

Mục tiêu: tìm ảnh trùng hoặc ảnh rất giống nhau để người dùng chọn ảnh giữ lại và xóa bản không cần.

Dịch vụ: `DuplicateService`

Luồng xử lý:

1. Xóa bộ nhớ đệm nhóm trùng cũ.
2. Đảm bảo ảnh có CLIP vector embedding:
   - Với ảnh chưa có `vector embedding`, dịch vụ mở file gốc.
   - Chạy `clip_service.embed_image`.
   - Lưu vector embedding vào database.
3. Tải toàn bộ ảnh đã có vector embedding.
4. Tạo ma trận vector embedding `N x D`.
5. Chuẩn hóa từng vector.
6. Tính ma trận độ tương đồng cosine bằng NumPy dot product.
7. Dùng Union-Find để gom các ảnh có similarity cao hơn ngưỡng.
8. Chọn ảnh tốt nhất trong nhóm theo thứ tự:
   - độ phân giải cao nhất,
   - kích thước file lớn nhất,
   - thời điểm lập chỉ mục mới nhất.
9. Lưu nhóm trùng vào database.

Ngưỡng phân loại:

| Điểm similarity | Loại |
| --- | --- |
| `>= 0.95` | `duplicate` |
| `>= 0.90` | `very_similar` |
| `>= 0.80` | `similar` |

Vì sao không tạo vector embedding ngay khi tải lên:

- Tải lên ở main vẫn nhanh.
- Duplicate quét vẫn tự hoạt động khi cần.
- Lần quét đầu tiên sau khi tải lên nhiều ảnh sẽ chậm hơn, nhưng các lần sau dùng lại vector embedding đã lưu.

Điểm quan trọng:

- OCR và captioning không bắt buộc cho duplicate quét.
- Duplicate quét chỉ dựa vào hình ảnh vector embedding của CLIP.

Luồng giải quyết nhóm trùng:

- Người dùng chọn ảnh muốn giữ lại.
- Ảnh bị đánh dấu loại bỏ sẽ bị xóa khỏi thư viện và kho lưu trữ cục bộ.
- Nhóm duplicate được xóa khỏi bộ nhớ đệm.

### 4. Trang OCR

Mục tiêu: trích xuất và kiểm tra chữ trong ảnh.

Dịch vụ: `OcrService`

Bộ xử lý:

- `EasyOCR` reader với language list `["vi", "en"]`.

Luồng xử lý:

1. Người dùng tải lên ảnh ở trang OCR hoặc xử lý lại một ảnh.
2. API mở file ảnh gốc.
3. `EasyOCR` trả về khung tọa độ, text và độ tin cậy.
4. Chỉ giữ text block có độ tin cậy từ 20% trở lên.
5. Tính độ tin cậy trung bình.
6. Lưu `ocr_text`, `ocr_confidence`, `ocr_blocks` để UI hiển thị text và lớp phủ box.

Dự phòng hiện tại:

- Nếu `EasyOCR` không load được hoặc không phát hiện text hữu ích, dịch vụ trả về text OCR mô phỏng.

Vì sao dùng EasyOCR:

- Có hỗ trợ tiếng Việt và tiếng Anh.
- Có khung tọa độ để vẽ lớp phủ lên ảnh.
- Tích hợp đơn giản hơn so với việc tự dựng pipeline OCR riêng.

Rủi ro:

- dự phòng mô phỏng có thể tạo text giả.
- Điều này hữu ích khi demo, nhưng không nên dùng như kết quả OCR thật trong môi trường thật.

### 5. Trang mô tả hình ảnh

Mục tiêu: tạo mô tả ảnh, mô tả chi tiết, tag, loại ảnh và bảng màu chủ đạo.

Dịch vụ: `CaptionService`

Luồng ưu tiên:

- Nếu có `GEMINI_API_KEY`, dùng Gemini API.
- Prompt yêu cầu `caption`, `detailed_caption` và `tags` bằng tiếng Việt tự nhiên.
- Response kỳ vọng là JSON có các trường `caption`, `detailed_caption`, `tags`, `image_type`.

Luồng dự phòng:

- Nếu Gemini không có hoặc bị lỗi, dùng model cục bộ `microsoft/Florence-2-base`.
- Florence chạy task `<CAPTION>` và `<DETAILED_CAPTION>`.
- Dominant colors được trích xuất cục bộ bằng `Pillow` lượng tử hóa màu.

Vì sao dùng Gemini cho tiếng Việt:

- Florence-2 cục bộ thường sinh caption tiếng Anh.
- Gemini bám prompt tiếng Việt và schema JSON tốt hơn.
- OCR text có thể được đưa vào làm ngữ cảnh để mô tả document/screenshot tốt hơn.

Vì sao vẫn giữ Florence-2:

- Có dự phòng cục bộ khi không có khóa API.
- App vẫn dùng được ở mức cơ bản khi không có đám mây.
- Không khóa hoàn toàn tính năng captioning vào bên thứ ba.

Giới hạn:

- Florence-2 không nên được xem là model caption tiếng Việt chính.
- Nó là dự phòng cục bộ, không phải nguồn mô tả tiếng Việt chất lượng cao.

### 6. Tách nền

Mục tiêu: xóa nền ảnh và tải/lưu kết quả PNG trong suốt.

Dịch vụ: `BgRemovalService`

Luồng xử lý:

- Nếu import được `rembg`, chạy `rembg.remove`.
- Nếu `rembg` không có, API trả `503` để báo tách nền AI chưa khả dụng.
- Nếu `rembg` chạy lỗi, API trả lỗi xử lý thay vì tạo kết quả giả.

Vì sao thiết kế như vậy:

- Chỉ trả kết quả khi có tách nền thật.
- Chất lượng phụ thuộc vào model `rembg`.
- Tránh tạo mask giả làm người dùng tưởng app đã nhận diện đúng người/đồ vật.

Rủi ro:

- `rembg` là optional dependency, nên môi trường thiếu gói này sẽ không dùng được tính năng tách nền.
- UI cần hiển thị lỗi rõ để người dùng biết phải cài model/gói tách nền thật.

## Gói phụ thuộc

### Gói phụ thuộc API được khai báo trong `pyproject.toml`

| Gói phụ thuộc | Vai trò |
| --- | --- |
| `fastapi` | Framework HTTP API. |
| `uvicorn[standard]` | ASGI server cho dev/thời gian chạy. |
| `python-multipart` | Parse file tải lên. |
| `pillow` | Mở ảnh, xử lý EXIF, tạo ảnh thu nhỏ, trích xuất màu và lưu kết quả PNG. |
| `numpy` | Tính vector, ma trận similarity, chuyển ảnh cho OCR. |
| `requests` | Gọi Gemini API. |
| `sqlalchemy` | ORM và truy cập database. |
| `psycopg[binary]` | Driver PostgreSQL. |

### Gói phụ thuộc API dạng optional trong `pyproject.toml`

| Gói phụ thuộc | Vai trò |
| --- | --- |
| `torch` | Chạy model CLIP và Florence. |
| `transformers` | Load model, processor và tokenizer từ Hugging Face. |

### Gói phụ thuộc thời gian chạy đang dùng nhưng chưa khai báo đầy đủ trong `pyproject.toml`

| Gói phụ thuộc | Được dùng bởi | Trạng thái hiện tại |
| --- | --- | --- |
| `easyocr` | `ocr_service.py` | Được import thời gian chạy nhưng chưa có trong `pyproject.toml`. |
| `rembg[cpu]` | `bg_removal_service.py` | Đã khai báo trong optional extra `bg-removal`; thiếu gói này thì API trả `503`. |

Khuyến nghị:

- Thêm optional extra cho OCR, ví dụ `ocr = ["easyocr>=..."]`.
- Khi triển khai tách nền, cài extra `bg-removal` để có `rembg[cpu]` và `onnxruntime`.

### Lệch gói phụ thuộc ở `requirements.txt`

`apps/api/requirements.txt` hiện có:

- `pytesseract`
- `httpx`

Nhưng code hiện tại dùng `EasyOCR`, không dùng Tesseract; Gemini đang dùng `requests`, không dùng `httpx`.

Khuyến nghị:

- Chọn `pyproject.toml` làm nguồn gói phụ thuộc chính, hoặc cập nhật `requirements.txt` cho khớp thời gian chạy thực tế.
- Xóa gói phụ thuộc cũ nếu không còn dùng.

## Dung lượng cài đặt, model cache và cách dọn dẹp

### Ước lượng dung lượng khi cài `rembg`

`rembg` không chỉ là một thư viện Python nhỏ. Khi cài và chạy lần đầu, nó thường kéo theo runtime xử lý model và tải model tách nền.

Ước lượng thực tế nên chuẩn bị:

| Thành phần | Dung lượng ước lượng | Ghi chú |
| --- | --- | --- |
| Gói `rembg[cpu]` và dependency đi kèm | khoảng vài trăm MB | Gồm `rembg`, `onnxruntime`, `numba`, `llvmlite`, `pymatting` và các dependency phụ. |
| Model tách nền được tải lần đầu | khoảng 100-300 MB | Thường nằm ngoài thư mục dự án, ví dụ `~/.u2net` hoặc cache tương ứng của `rembg`. |
| Tổng tăng thêm nên dự phòng | khoảng 300-800 MB | Có thể cao hơn nếu môi trường chưa có sẵn các dependency xử lý ảnh/model. |

Nếu cài vào `apps/api/.venv`, phần package Python sẽ nằm trong dự án. Khi xóa toàn bộ thư mục dự án, phần `.venv` này sẽ được giải phóng. Tuy nhiên model/cache tải ngoài dự án sẽ không tự mất nếu không xóa riêng.

### Dung lượng hiện thấy trên máy này

Kết quả kiểm tra gần nhất sau khi đã cài `rembg[cpu]` và tải model `u2net.onnx`:

| Đường dẫn | Dung lượng gần nhất | Ý nghĩa |
| --- | --- | --- |
| `apps/api/.venv` | `5.7G` | Virtualenv API, đang chứa Python dependency nặng như `torch`, `transformers`, OCR tooling, `rembg[cpu]` và `onnxruntime`. |
| `apps/api/.data` | `169M` | Dữ liệu local của app trong dự án, gồm ảnh local và cache model tách nền. |
| `apps/api/.data/model-cache/rembg/u2net.onnx` | khoảng `176M` | Model tách nền của `rembg`, đã được chuyển vào cache trong dự án. |
| `~/.cache/huggingface` | `1.6G` | Cache model Hugging Face, đang có CLIP/Florence. |
| `~/.EasyOCR` | `95M` | Cache model EasyOCR. |
| `~/.u2net` | không dùng cho dự án này | Dự án đã set `U2NET_HOME` vào `apps/api/.data/model-cache/rembg`. |
| `~/.cache/rembg` | chưa thấy | Cache phụ có thể có tùy version `rembg`. |
| `~/.cache/torch` | chưa thấy | Cache Torch phụ, có thể xuất hiện tùy cách model được tải. |

### Rà soát dung lượng model/cache

Chạy lệnh này để xem thư mục nào đang chiếm dung lượng:

```bash
du -sh apps/api/.venv apps/api/.data apps/api/.data/model-cache/rembg ~/.u2net ~/.cache/rembg ~/.EasyOCR ~/.cache/huggingface ~/.cache/torch 2>/dev/null
```

Xem các model Hugging Face đã tải:

```bash
find ~/.cache/huggingface/hub -maxdepth 1 -type d -name 'models--*' 2>/dev/null
```

Một số cache hiện có thể liên quan trực tiếp đến dự án này:

| Cache | Liên quan đến tính năng |
| --- | --- |
| `~/.cache/huggingface/hub/models--openai--clip-vit-base-patch32` | Tìm kiếm thông minh và phát hiện ảnh trùng. |
| `~/.cache/huggingface/hub/models--microsoft--Florence-2-base` | Captioning cục bộ dự phòng. |
| `~/.EasyOCR/model` | OCR tiếng Việt/tiếng Anh. |
| `apps/api/.data/model-cache/rembg` | Tách nền bằng `rembg` trong dự án này. |
| `~/.u2net` hoặc `~/.cache/rembg` | Cache tách nền ngoài dự án nếu từng chạy `rembg` không set `U2NET_HOME`. |

### Cách xóa khi không dùng dự án nữa

Nếu chỉ muốn xóa code, dependency trong venv và dữ liệu local của dự án:

```bash
rm -rf /home/trh_thanh30/Documents/super-ai-core
```

Lệnh trên sẽ xóa `apps/api/.venv`, `apps/api/.data` và model tách nền `apps/api/.data/model-cache/rembg/u2net.onnx`. Các cache model nằm trong home directory vẫn cần rà soát riêng.

Nếu chắc chắn không còn dự án nào khác dùng chung các model/cache này, có thể dọn thêm:

```bash
rm -rf ~/.u2net ~/.cache/rembg ~/.EasyOCR ~/.cache/huggingface ~/.cache/torch
```

Cẩn thận: các thư mục cache trong `~/.cache` và `~/.EasyOCR` có thể được nhiều dự án dùng chung. Nếu còn dự án AI khác trên máy, nên xóa chọn lọc từng model thay vì xóa cả cache.

Ví dụ xóa riêng CLIP và Florence của dự án này:

```bash
rm -rf ~/.cache/huggingface/hub/models--openai--clip-vit-base-patch32
rm -rf ~/.cache/huggingface/hub/models--microsoft--Florence-2-base
```

Ví dụ xóa riêng cache EasyOCR:

```bash
rm -rf ~/.EasyOCR/model
```

Ví dụ xóa riêng model tách nền của `rembg` trong dự án này:

```bash
rm -rf apps/api/.data/model-cache/rembg
```

Ví dụ xóa cache `rembg` ngoài dự án nếu có:

```bash
rm -rf ~/.u2net ~/.cache/rembg
```

### Khuyến nghị để dễ xóa sạch sau này

Nếu muốn dự án tự chứa toàn bộ model/cache để sau này xóa một thư mục là sạch, nên cấu hình cache vào trong dự án, ví dụ dưới `apps/api/.data/model-cache`. Khi đó cần cấu hình rõ cho từng service:

- Hugging Face: đặt `HF_HOME` hoặc `TRANSFORMERS_CACHE`.
- EasyOCR: truyền `model_storage_directory` khi tạo reader.
- `rembg`: đã set `U2NET_HOME` mặc định về `apps/api/.data/model-cache/rembg`.

Hiện tại dự án đã gom cache `rembg` vào `apps/api/.data/model-cache/rembg`, nhưng Hugging Face và EasyOCR vẫn đang dùng cache ngoài dự án.

### Gói phụ thuộc web

| Gói phụ thuộc | Vai trò |
| --- | --- |
| `react`, `react-dom` | Giao diện web. |
| `vite` | Dev server và build tool. |
| `typescript` | Type checking. |
| `react-router-dom` | Routing cho giao diện web. |
| `axios` | API client. |
| `tailwindcss`, `@tailwindcss/vite` | Styling. |
| `lucide-react` | Icon. |
| `sonner` | Toast notification. |
| Các gói Radix UI | Dialog, tooltip, sheet/sidebar primitive và các UI primitive khác. |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Ghép class cho shadcn/ui. |

## Ma trận tính năng và model

| Tính năng | Kích hoạt | Model / bộ xử lý | Dữ liệu được lưu |
| --- | --- | --- | --- |
| Tải lên main | Tải lên ở trang chính | Không chạy model AI | Đường dẫn file, ảnh thu nhỏ, kích thước ảnh, siêu dữ liệu. |
| Tìm kiếm thông minh | Người dùng tìm kiếm | CLIP text/ảnh vector embedding + so khớp text gần đúng | Có thể lưu image vector embedding theo cơ chế lazy. |
| Quét ảnh trùng | Bấm quét ở trang duplicate | CLIP image vector embedding + NumPy similarity | Nhóm ảnh trùng và vector embedding còn thiếu. |
| OCR | Tải lên/xử lý lại ở trang OCR | EasyOCR `vi/en` | `ocr_text`, `ocr_confidence`, `ocr_blocks`. |
| AI captioning | Tải lên/xử lý lại ở trang captioning | Gemini hoặc Florence-2 dự phòng | `caption`, `detailed_caption`, `tags`, `image_type`, `dominant_colors`. |
| Tách nền | Trang tách nền | `rembg` | PNG kết quả, có thể import lại vào thư viện. |

## Endpoint API liên quan đến AI

| Endpoint | Vai trò |
| --- | --- |
| `GET /api/images` | Lấy danh sách ảnh. |
| `POST /api/images` | Import ảnh, không chạy AI. |
| `GET /api/images/{image_id}/thumbnail` | Trả ảnh thu nhỏ. |
| `GET /api/images/{image_id}/original` | Trả ảnh gốc để xem ảnh đầy đủ. |
| `DELETE /api/images` | Xóa toàn bộ thư viện. |
| `DELETE /api/images/{image_id}` | Xóa một ảnh và file liên quan. |
| `POST /api/images/ocr/reprocess` | Chạy lại OCR cho toàn bộ hoặc ảnh thiếu OCR. |
| `POST /api/images/{image_id}/ocr/reprocess` | Chạy lại OCR cho một ảnh. |
| `POST /api/images/reprocess` | Chạy lại AI analysis/captioning cho toàn bộ hoặc ảnh thiếu caption. |
| `POST /api/images/{image_id}/reprocess` | Chạy lại AI analysis/captioning cho một ảnh. |
| `POST /api/search` | Tìm kiếm thông minh. |
| `POST /api/duplicates/scan` | Tạo vector embedding thiếu và quét ảnh trùng. |
| `GET /api/duplicates` | Lấy nhóm duplicate đã bộ nhớ đệm. |
| `DELETE /api/duplicates/{group_id}` | Xóa một nhóm ảnh trùng khỏi bộ nhớ đệm. |
| `GET /api/ai/status` | Báo trạng thái CLIP/OCR/caption. |

## Quyết định thiết kế và lý do

### Quyết định: tải lên không chạy AI

Câu trả lời khuyến nghị: nên giữ.

Lý do:

- Tải lên nhanh quan trọng hơn việc AI chạy ngay đầy đủ.
- Người dùng không phải lúc nào cũng cần OCR/caption/duplicate cho mọi ảnh.
- Tránh việc app bất ngờ dùng CPU/GPU nặng sau tải lên.

Hệ quả:

- Mỗi feature view phải tự chạy phần xử lý của nó.
- Duplicate/search cần lazy vector embedding.

### Quyết định: duplicate quét tự tạo vector embedding thiếu

Câu trả lời khuyến nghị: nên giữ.

Lý do:

- Duplicate detection không thể chạy nếu thiếu vector embedding.
- Bắt người dùng hiểu và bấm "vector hóa" riêng là UX kém.
- Nút quét duplicate là nơi tự nhiên để app xử lý điều kiện cần.

Hệ quả:

- Lần quét đầu sau khi tải lên nhiều ảnh có thể chậm.
- UI nên nói rõ đang vector hóa ảnh thiếu dữ liệu.

### Quyết định: OCR và Captioning là hai luồng làm việc riêng

Câu trả lời khuyến nghị: nên giữ.

Lý do:

- OCR và captioning phục vụ hai mục tiêu khác nhau.
- Cả hai đều có thể tốn tài nguyên.
- UI theo từng trang có thể hiển thị tiến trình và chi tiết đúng ngữ cảnh.

Hệ quả:

- Main gallery chi tiết là đầy đủ ngữ cảnh.
- OCR chi tiết và Captioning chi tiết nên hiển thị theo chế độ để tránh nhiễu thông tin.

### Quyết định: ưu tiên Gemini cho caption tiếng Việt

Câu trả lời khuyến nghị: nên giữ nếu chất lượng tiếng Việt là yêu cầu quan trọng.

Lý do:

- Florence-2 cục bộ dự phòng không đáng tin cho tiếng Việt tự nhiên.
- Gemini bám yêu cầu prompt tiếng Việt tốt hơn.

Hệ quả:

- Khi cần caption tiếng Việt chất lượng cao sẽ có phụ thuộc đám mây.
- Người dùng nhạy cảm về quyền riêng tư cần biết ảnh được gửi tới Gemini khi chạy AI captioning.

### Quyết định: giữ Florence-2 làm dự phòng cục bộ

Câu trả lời khuyến nghị: nên giữ, nhưng cần ghi rõ kỳ vọng.

Lý do:

- Vẫn có đường chạy không cần đám mây.
- Hữu ích để tạo caption cơ bản.

Hệ quả:

- Output có thể là tiếng Anh.
- Không nên quảng bá Florence-2 như model caption tiếng Việt chính.

### Quyết định: EasyOCR có dự phòng mô phỏng

Câu trả lời khuyến nghị: giữ EasyOCR, nhưng nên xem lại dự phòng mô phỏng nếu hướng tới môi trường thật.

Lý do:

- EasyOCR hỗ trợ tiếng Việt và trả khung tọa độ.
- dự phòng mô phỏng giúp demo không chết khi gói phụ thuộc/model lỗi.

Hệ quả:

- dự phòng mô phỏng có thể tạo cảm giác OCR thành công dù thực tế không đọc được chữ.
- Môi trường thật nên trả trạng thái unavailable/error rõ ràng thay vì tạo OCR giả.

## Rủi ro vận hành

| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Thiếu `torch/transformers` | CLIP/Florence không chạy được | Cài gói phụ thuộc tùy chọn `clip` hoặc hiển thị cảnh báo trạng thái rõ ràng. |
| Thiếu `easyocr` | OCR rơi vào dự phòng mô phỏng | Thêm gói phụ thuộc extra và hiển thị lỗi thật trên UI. |
| Thiếu `rembg` | Tách nền không khả dụng | Cài optional extra `bg-removal` và hiển thị lỗi `503` rõ trên UI. |
| Không có `GEMINI_API_KEY` | Caption tiếng Việt giảm chất lượng | Cấu hình khóa API hoặc thêm model cục bộ đa ngôn ngữ/dịch. |
| Lần duplicate quét đầu sau tải lên nhiều ảnh bị chậm | Người dùng thấy loading lâu | Giữ loading lớp phủ/toast và nói rõ đang vector hóa. |
| CLIP thiên về tiếng Anh | Search tìm kiếm ngữ nghĩa tiếng Việt kém hơn | Dựa thêm vào OCR/caption siêu dữ liệu hoặc đánh giá đa ngôn ngữ CLIP. |
| Lệch gói phụ thuộc giữa `pyproject.toml` và `requirements.txt` | Khó tái lập môi trường | Chọn một file gói phụ thuộc làm nguồn chính. |

## Hướng model có thể cân nhắc sau này

Đây chưa phải lựa chọn hiện tại, chỉ là hướng đánh giá nếu yêu cầu thay đổi.

| Nhu cầu | Hướng có thể thử |
| --- | --- |
| Tìm kiếm hình ảnh tiếng Việt tốt hơn | Đánh giá đa ngôn ngữ CLIP hoặc SigLIP variant. |
| Caption tiếng Việt cục bộ tốt hơn | Thêm tầng dịch cục bộ sau Florence, hoặc thay Florence bằng VLM đa ngôn ngữ. |
| OCR môi trường thật | Giữ EasyOCR nhưng bỏ dự phòng mô phỏng, hoặc đánh giá PaddleOCR/VietOCR. |
| Duplicate detection tốt hơn | Kết hợp CLIP với perceptual hashing cho ảnh trùng tuyệt đối và screenshot gần giống. |
| Duplicate quét nhanh hơn | Batch vector embedding generation và lưu trạng thái/tiến trình quét. |

## Checklist grill khi đổi hệ thống AI

Dùng checklist này khi review hoặc thay đổi model/gói phụ thuộc.

1. Tính năng này có cần chạy ngay lúc tải lên không, hay có thể chạy lazy?
   - Câu trả lời khuyến nghị: chạy lazy trừ khi người dùng chủ động yêu cầu tính năng đó.

2. Tính năng này có bắt buộc cần suy luận qua đám mây không?
   - Câu trả lời khuyến nghị: chỉ captioning nên ưu tiên đám mây, vì chất lượng tiếng Việt là lợi ích chính.

3. Nếu dùng đám mây API, đánh đổi quyền riêng tư đã rõ chưa?
   - Câu trả lời khuyến nghị: phải rõ. UI/tài liệu nên nói ảnh được gửi tới Gemini khi chạy AI captioning.

4. Dự phòng có trung thực không?
   - Câu trả lời khuyến nghị: Florence dự phòng trung thực nhưng có thể ra tiếng Anh; OCR dự phòng mô phỏng rủi ro và nên xem là chỉ dùng cho demo.

5. UI theo trang có khớp AI job của trang đó không?
   - Câu trả lời khuyến nghị: có. Main là đầy đủ ngữ cảnh, OCR là chỉ OCR, Captioning là chỉ AI caption, Duplicate là similarity/xóa luồng làm việc.

6. File gói phụ thuộc có khớp import ở thời gian chạy không?
   - Câu trả lời khuyến nghị: chưa hoàn toàn. `easyocr` và `rembg` cần gói phụ thuộc tùy chọn rõ ràng.

7. Cần test gì trước khi xem một thay đổi model là an toàn?
   - Câu trả lời khuyến nghị: tốc độ tải lên, duplicate quét lần đầu, thứ hạng tìm kiếm, OCR tiếng Việt, caption tiếng Việt, dự phòng khi không có key, và endpoint trạng thái.

## Lệnh kiểm tra hiện tại

Giao diện web:

```bash
pnpm --filter @private-ai-gallery/web typecheck
pnpm --filter @private-ai-gallery/web build
```

API backend:

```bash
python -B -m compileall apps/api/private_ai_gallery_api
```

Ghi chú: `pytest` không có sẵn trong môi trường kiểm tra gần đây.
