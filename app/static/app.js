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
const paginationWrapper = document.getElementById("pagination-wrapper");
const paginationInfo = document.getElementById("pagination-info");
const paginationNumbers = document.getElementById("pagination-numbers");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const thConfidence = document.getElementById("th-confidence");
const sortIndicator = document.getElementById("sort-indicator");

// Sort state: 'desc' or 'asc'
let confidenceSort = 'desc';

// Biến phân trang
let allPredictions = [];
let currentPage = 1;
const itemsPerPage = 10;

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
  const avgConfidence =
    predictions.reduce((sum, p) => sum + p.confidence, 0) / totalProducts;

  // Hiển thị thống kê
  statsContainer.innerHTML = `
    <div class="stat-card">
      <div class="stat-value">${totalProducts}</div>
      <div class="stat-label">Tổng sản phẩm</div>
    </div>
    <div class="stat-card">
      <div class="stat-value">${(avgConfidence * 100).toFixed(0)}%</div>
      <div class="stat-label">Độ tin cậy TB</div>
    </div>
  `;

  // Format label: thay _ thành space và viết hoa chữ cái đầu mỗi từ
  const formatLabel = (label) => {
    return label
      .replace(/_/g, " ")
      .split(" ")
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  };

  // Sắp xếp predictions theo confidence giảm dần
  allPredictions = [...predictions];
  applyConfidenceSort();

  currentPage = 1;
  renderTable();
  renderPagination();

  resultSection.classList.add("show");
  
  // Scroll to results
  resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderTable() {
  predictionsBody.innerHTML = "";

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentPredictions = allPredictions.slice(startIndex, endIndex);

  currentPredictions.forEach((prediction) => {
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
}

function applyConfidenceSort() {
  if (confidenceSort === 'desc') {
    allPredictions.sort((a, b) => b.confidence - a.confidence);
    if (sortIndicator) sortIndicator.textContent = '↓';
  } else {
    allPredictions.sort((a, b) => a.confidence - b.confidence);
    if (sortIndicator) sortIndicator.textContent = '↑';
  }
}

// Header click toggles sort and re-renders
if (thConfidence) {
  thConfidence.addEventListener('click', () => {
    confidenceSort = confidenceSort === 'desc' ? 'asc' : 'desc';
    applyConfidenceSort();
    currentPage = 1;
    renderTable();
    renderPagination();
  });
}

function renderPagination() {
  const totalPages = Math.ceil(allPredictions.length / itemsPerPage);
  
  if (totalPages <= 1) {
    paginationWrapper.style.display = "none";
    return;
  }

  paginationWrapper.style.display = "flex";

  // Cập nhật thông tin
  const startIndex = (currentPage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(currentPage * itemsPerPage, allPredictions.length);
  paginationInfo.textContent = `Hiển thị ${startIndex}-${endIndex} của ${allPredictions.length}`;

  // Cập nhật nút Previous/Next
  prevBtn.disabled = currentPage === 1;
  nextBtn.disabled = currentPage === totalPages;

  // Tạo số trang
  paginationNumbers.innerHTML = "";
  
  // Hiển thị tối đa 5 số trang
  let startPage = Math.max(1, currentPage - 2);
  let endPage = Math.min(totalPages, currentPage + 2);

  // Điều chỉnh nếu gần đầu hoặc cuối
  if (endPage - startPage < 4) {
    if (startPage === 1) {
      endPage = Math.min(5, totalPages);
    } else {
      startPage = Math.max(1, totalPages - 4);
    }
  }

  // Nút đầu tiên
  if (startPage > 1) {
    const firstBtn = document.createElement("button");
    firstBtn.className = "page-number";
    firstBtn.textContent = "1";
    firstBtn.onclick = () => goToPage(1);
    paginationNumbers.appendChild(firstBtn);
    
    if (startPage > 2) {
      const ellipsis = document.createElement("span");
      ellipsis.textContent = "...";
      ellipsis.style.padding = "0 0.5rem";
      ellipsis.style.color = "var(--gray-500)";
      paginationNumbers.appendChild(ellipsis);
    }
  }

  // Các số trang
  for (let i = startPage; i <= endPage; i++) {
    const pageBtn = document.createElement("button");
    pageBtn.className = "page-number" + (i === currentPage ? " active" : "");
    pageBtn.textContent = i;
    pageBtn.onclick = () => goToPage(i);
    paginationNumbers.appendChild(pageBtn);
  }

  // Nút cuối cùng
  if (endPage < totalPages) {
    if (endPage < totalPages - 1) {
      const ellipsis = document.createElement("span");
      ellipsis.textContent = "...";
      ellipsis.style.padding = "0 0.5rem";
      ellipsis.style.color = "var(--gray-500)";
      paginationNumbers.appendChild(ellipsis);
    }
    
    const lastBtn = document.createElement("button");
    lastBtn.className = "page-number";
    lastBtn.textContent = totalPages;
    lastBtn.onclick = () => goToPage(totalPages);
    paginationNumbers.appendChild(lastBtn);
  }
}

function goToPage(page) {
  currentPage = page;
  renderTable();
  renderPagination();
  
  // Scroll to table
  document.querySelector(".table-wrapper").scrollIntoView({ 
    behavior: "smooth", 
    block: "start" 
  });
}

// Event listeners cho nút Previous/Next
prevBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    goToPage(currentPage - 1);
  }
});

nextBtn.addEventListener("click", () => {
  const totalPages = Math.ceil(allPredictions.length / itemsPerPage);
  if (currentPage < totalPages) {
    goToPage(currentPage + 1);
  }
});
