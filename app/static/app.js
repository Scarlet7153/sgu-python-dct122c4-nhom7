const form = document.getElementById("upload-form");
const statusElement = document.getElementById("status");
const resultSection = document.getElementById("result");
const previewImage = document.getElementById("preview");
const predictionsBody = document.getElementById("predictions");
const fileInput = document.getElementById("file-input");
const uploadArea = document.getElementById("upload-area");
const fileName = document.getElementById("file-name");
const submitBtn = document.getElementById("submit-btn");
const statsContainer = document.getElementById("stats");

// Drag and drop handlers
uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("dragover");
});

uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("dragover");
});

uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("dragover");
  
  if (e.dataTransfer.files.length > 0) {
    fileInput.files = e.dataTransfer.files;
    updateFileName(e.dataTransfer.files[0].name);
  }
});

fileInput.addEventListener("change", (e) => {
  if (e.target.files.length > 0) {
    updateFileName(e.target.files[0].name);
  }
});

function updateFileName(name) {
  fileName.textContent = `📎 ${name}`;
  fileName.classList.add("show");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!fileInput.files.length) {
    showStatus("Vui lòng chọn một ảnh.", "error");
    return;
  }

  const formData = new FormData(form);
  setLoadingState(true, "Đang xử lý ảnh...");

  try {
    const response = await fetch("/predict", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Không thể xử lý ảnh.");
    }

    updateResult(payload);
    showStatus("✅ Hoàn tất! Đã phát hiện " + payload.predictions.length + " sản phẩm.", "success");
  } catch (error) {
    console.error(error);
    showStatus("❌ " + error.message, "error");
    resultSection.classList.remove("show");
  } finally {
    setLoadingState(false);
  }
});

function setLoadingState(isLoading, message = "") {
  submitBtn.disabled = isLoading;
  if (isLoading) {
    submitBtn.classList.add("btn-loading");
    showStatus(message, "info");
  } else {
    submitBtn.classList.remove("btn-loading");
  }
}

function showStatus(message, type = "info") {
  statusElement.textContent = message;
  statusElement.className = type;
  statusElement.style.display = message ? "block" : "none";
}

function updateResult({ imageUrl, predictions }) {
  if (!imageUrl) {
    resultSection.classList.remove("show");
    showStatus("⚠️ Không tìm thấy bounding box. Hãy thử ảnh khác.", "error");
    return;
  }

  previewImage.src = imageUrl;
  predictionsBody.innerHTML = "";

  // Tính toán thống kê
  const totalProducts = predictions.length;
  const uniqueProducts = new Set(predictions.map((p) => p.label)).size;
  const avgConfidence =
    predictions.reduce((sum, p) => sum + p.confidence, 0) / totalProducts;

  // Hiển thị thống kê
  statsContainer.innerHTML = `
    <div class="stat-card">
      <div class="stat-value">${totalProducts}</div>
      <div class="stat-label">Tổng sản phẩm</div>
    </div>
    <div class="stat-card">
      <div class="stat-value">${uniqueProducts}</div>
      <div class="stat-label">Loại sản phẩm</div>
    </div>
    <div class="stat-card">
      <div class="stat-value">${(avgConfidence * 100).toFixed(0)}%</div>
      <div class="stat-label">Độ tin cậy TB</div>
    </div>
  `;

  // Nhóm sản phẩm theo label để đếm
  const productCounts = {};
  predictions.forEach((p) => {
    productCounts[p.label] = (productCounts[p.label] || 0) + 1;
  });

  // Sắp xếp predictions theo confidence giảm dần
  const sortedPredictions = [...predictions].sort(
    (a, b) => b.confidence - a.confidence
  );

  sortedPredictions.forEach((prediction) => {
    const row = document.createElement("tr");
    const confidencePercent = (prediction.confidence * 100).toFixed(0);
    
    // Xác định màu confidence bar dựa trên giá trị
    let confidenceColor = "var(--success)";
    if (prediction.confidence < 0.6) {
      confidenceColor = "var(--danger)";
    } else if (prediction.confidence < 0.8) {
      confidenceColor = "var(--warning)";
    }

    row.innerHTML = `
      <td>
        <div class="crop-name" title="${prediction.cropName}">
          ${prediction.cropName}
        </div>
      </td>
      <td>
        <span class="label-badge">${prediction.label.replace(/_/g, " ")}</span>
      </td>
      <td>
        <div class="confidence-bar">
          <span class="confidence-value">${confidencePercent}%</span>
          <div class="confidence-progress">
            <div
              class="confidence-fill"
              style="width: ${confidencePercent}%; background: ${confidenceColor};"
            ></div>
          </div>
        </div>
      </td>
      <td>
        ${
          prediction.cropUrl
            ? `<a href="${prediction.cropUrl}" target="_blank" class="crop-link">👁️ Xem</a>`
            : "<span style='color: var(--gray-400);'>-</span>"
        }
      </td>
    `;
    predictionsBody.appendChild(row);
  });

  resultSection.classList.add("show");
  
  // Scroll to results
  resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
}
