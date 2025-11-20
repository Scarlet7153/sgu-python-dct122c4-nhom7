# Tóm tắt chi tiết dự án “shelf-product-identifier”

## 1. Mục tiêu nghiệp vụ
- **Bài toán**: đếm và nhận diện mặt hàng (SKU/facings) trên kệ siêu thị.
- **Giải pháp**: kết hợp YOLOv8 để phát hiện tất cả sản phẩm trong ảnh toàn cảnh và sử dụng embedding ảnh để gán nhãn thương hiệu/dòng sản phẩm cho từng crop.
- **Dữ liệu cốt lõi**: SKU110K (ảnh kệ + nhãn YOLO) phục vụ huấn luyện detector; kho ảnh “knowledge base” tự phân loại giúp suy luận nhãn thương hiệu.

## 2. Kiến trúc thư mục chính
- `main.py`: pipeline chính (YOLO inference → lưu crop → so khớp embedding → ghi dự đoán).
- `src/img2vec_resnet18.py`: lớp trợ giúp tạo vector 512 chiều bằng ResNet‑18 tiền huấn luyện.
- `data/`
  - `img/`: ảnh thử nghiệm.
  - `knowledge_base/crops/object/<brand>/`: ảnh crop đã gán nhãn thủ công, dùng để suy luận thương hiệu.
  - `testing/`: ảnh + kết quả minh hoạ.
- `datasets/SKU-110K/`: tập ảnh/nhãn huấn luyện YOLO (train/val/test, labels txt, annotations csv, cấu hình `data.yaml`).
- `models/` & `runs/detect/train/`: trọng số YOLO đã fine-tune (`best.pt`, `last.pt`, `args.yaml`, ảnh thống kê training).
- `notebooks/` (+ `training.ipynb`): notebook huấn luyện, trực quan hoá t-SNE, demo dự đoán.
- `env.yaml`, `requirements.txt`, `pyproject.toml`: thiết lập môi trường (Conda + pip) kèm phiên bản Torch/Ultralytics.
- `img/`: sơ đồ pipeline, ví dụ crop, kết quả t-SNE, testing visualization.

## 3. Pipeline chi tiết (`main.py`)
1. **Nhận tham số**: `--input` đường dẫn ảnh kệ cần xử lý.
2. **Phát hiện SKU bằng YOLOv8** (`models/best.pt`):
   - `model.predict(save=True, save_crop=True, conf=0.5, project="data", name=<stem>)`.
   - Xuất ảnh có bounding box, crop cho mỗi SKU tại `data/<stem>/`.
3. **Chuẩn bị knowledge base**:
   - Đọc toàn bộ ảnh `.jpg` trong `data/knowledge_base/crops/object/**`.
   - Với mỗi ảnh: mở bằng PIL, chuyển tensor, chuẩn hoá ImageNet, chạy ResNet‑18 ở chế độ eval, lấy vector tại layer `avgpool` thông qua forward hook (`Img2VecResnet18.getVec`).
   - Lưu vector + tên thư mục (coi là nhãn sản phẩm).
4. **Huấn luyện bộ tìm hàng xóm**:
   - `NearestNeighbors(metric='cosine', n_neighbors=5)` trên toàn bộ embedding knowledge base.
5. **Dự đoán cho crop mới**:
   - Đọc từng crop YOLO vừa sinh (`data/<stem>/crops/object/*.jpg`), rút embedding.
   - Tìm 5 hàng xóm gần nhất, đếm tần suất từng nhãn, lấy nhãn có nhiều phiếu nhất và tỷ lệ phiếu.
6. **Ghi kết quả**:
   - Append vào `data/<stem>/predictions.txt` dòng `the crop image <name> is predicted as <class> with a <p>% probability`.

> **Giả định quan trọng**: hệ thống chỉ nhận diện được những thương hiệu có trong knowledge base; chất lượng phụ thuộc trực tiếp số lượng và độ đa dạng crop đã phân loại.

## 4. Thành phần mô hình embedding
- `Img2VecResnet18`:
  - Mặc định chạy **CPU**.
  - Model: ResNet‑18 với trọng số ImageNet (`models.ResNet18_Weights.DEFAULT`).
  - Sử dụng hook ở layer `avgpool` để lấy vector kích thước `[1,512,1,1]`, sau đó chuyển thành numpy `[512]`.
  - Tiền xử lý: `transforms.ToTensor()` + chuẩn hoá mean/std ImageNet.
  - Không đóng băng layer nào, chỉ chạy inference (`eval()`).

## 5. Dữ liệu và notebook minh hoạ
- **Knowledge base**: gồm các thư mục ví dụ `cocacola_can`, `sprite_pet`, `minute_maid`, `cream_soda_pet`, `multibrand`, ... mỗi thư mục chứa nhiều crop `.jpg`.
- **Notebooks chính**:
  - `training.ipynb`: hướng dẫn/ghi chép huấn luyện YOLO (chạy Kaggle do hạn chế phần cứng).
  - `notebooks/tsne_embeddings_plot.ipynb`: tính embedding + dùng t-SNE để quan sát cụm sản phẩm.
  - `notebooks/predict_image_product.ipynb`: demo pipeline gán nhãn từ crop mới.
  - `notebooks/testing the model.ipynb`: minh hoạ bước kiểm thử trên ảnh thật.
- **Hình ảnh minh hoạ**: `img/process.svg` mô tả 2 bước; `img/crops_example.png`, `img/crops_classified_example.png`, `img/t-SNE_clusters*.png`, `img/testing.png`.

## 6. Thiết lập môi trường & chạy thử
1. `conda env create -f env.yaml`
2. `conda activate facings-identifier`
3. (Nếu cần CUDA): `pip install --force-reinstall torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu118`
4. Chạy pipeline: `python main.py --input "data/img/testing.jpg"`
   - Kết quả: `data/testing/` chứa ảnh có bbox, thư mục `crops/object/`, file `predictions.txt`.

`pyproject.toml` cung cấp thêm cấu hình chuẩn (Torch 2.1 CPU, torchvision 0.16, torchaudio 2.1, numpy/scipy, Pillow, tqdm, scikit-learn, Ultralytics). Có nhóm `dev` để cài `ipykernel` cho notebook và cấu hình index riêng `pytorch_cpu`.

## 7. Đánh giá & giới hạn
- **Testing demo**: ảnh siêu thị thật (`data/testing/testing.jpg`) – hệ thống dự đoán đúng Coca-Cola PET và Fanta, nhưng nhầm Sprite PET thành Cream Soda do knowledge base thiếu biến thể logo. Điều này nhấn mạnh cần mở rộng và cập nhật knowledge base liên tục.
- **Giới hạn hiện tại**:
  - Không có huấn luyện tự động cho bước gán nhãn; phải tự phân loại knowledge base.
  - Không xử lý ảnh ngoài danh mục đã có.
  - KNN dựa vào tần suất, chưa áp dụng ngưỡng tin cậy hay logic hòa.
  - Embedding chạy CPU nên thời gian xử lý tỷ lệ thuận số crop trong knowledge base.

## 8. Hướng phát triển (từ README)
1. **Mở rộng & bảo trì knowledge base** để bao quát nhiều SKU hơn.
2. **Huấn luyện mô hình lớn hơn / nhiều epoch hơn** để cải thiện phát hiện YOLO.
3. **Lưu dự đoán vào cơ sở dữ liệu** nhằm phục vụ phân tích xu hướng, tồn kho.
4. **Xây dựng dashboard** giám sát số facings, share-of-shelf, tình trạng out-of-stock.

## 9. Tóm lược nhanh pipeline
```
Ảnh kệ → YOLOv8 (models/best.pt) → crop từng SKU → ResNet‑18 embedding →
Nearest Neighbors với knowledge base → gán nhãn thương hiệu → predictions.txt
```

File này cung cấp bức tranh đầy đủ để nhanh chóng nắm luồng xử lý, cấu trúc dữ liệu, điểm mạnh/giới hạn và cách chạy thử dự án “shelf-product-identifier”.


