from __future__ import annotations

import uuid
from pathlib import Path

from flask import (
    Flask,
    jsonify,
    render_template,
    request,
    send_from_directory,
    url_for,
)
from werkzeug.utils import secure_filename

from src.pipeline import ShelfProductIdentifier

# Tự động tìm thư mục gốc dự án (thư mục chứa app/)
PROJECT_ROOT = Path(__file__).parent.parent
UPLOAD_DIR = PROJECT_ROOT / "data" / "uploads"
RESULTS_DIR = PROJECT_ROOT / "data" / "web"

app = Flask(__name__, static_folder="static", template_folder="templates")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Đảm bảo working directory là thư mục gốc dự án
import os
os.chdir(PROJECT_ROOT)

identifier = ShelfProductIdentifier(
    model_path=PROJECT_ROOT / "models" / "best.pt",
    data_path=PROJECT_ROOT / "data",
)


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/predict")
def predict():
    if "image" not in request.files:
        return jsonify({"error": "Thiếu tệp ảnh để xử lý."}), 400

    file = request.files["image"]

    if not file or file.filename == "":
        return jsonify({"error": "Tên tệp không hợp lệ."}), 400

    filename = secure_filename(file.filename) or "upload.jpg"
    session_id = uuid.uuid4().hex
    upload_path = UPLOAD_DIR / f"{session_id}_{filename}"
    file.save(upload_path)

    try:
        result = identifier.run_inference(upload_path, session_id=session_id)
    except FileNotFoundError as exc:
        return jsonify({"error": str(exc)}), 400
    except RuntimeError as exc:
        return jsonify({"error": str(exc)}), 500

    annotated_path = result.get("annotated_image")
    if annotated_path:
        annotated_path = Path(annotated_path)  # Đảm bảo là Path object
        relative_image = annotated_path.relative_to(RESULTS_DIR)
        # Chuyển backslash thành forward slash cho URL (Windows compatibility)
        path_str = str(relative_image).replace("\\", "/")
        image_url = url_for("serve_result", path=path_str)
    else:
        image_url = None

    predictions_payload = []
    for prediction in result.get("predictions", []):
        crop_path = prediction.get("crop_path")
        crop_url = None
        if crop_path:
            crop_path = Path(crop_path)  # Đảm bảo là Path object
            relative_crop = crop_path.relative_to(RESULTS_DIR)
            # Chuyển backslash thành forward slash cho URL (Windows compatibility)
            path_str = str(relative_crop).replace("\\", "/")
            crop_url = url_for("serve_result", path=path_str)

        predictions_payload.append(
            {
                "cropName": prediction["crop_name"],
                "label": prediction["label"],
                "confidence": round(float(prediction["confidence"]), 2),
                "cropUrl": crop_url,
            }
        )

    return jsonify(
        {
            "imageUrl": image_url,
            "predictions": predictions_payload,
            "sessionId": result.get("session_id"),
        }
    )


@app.get("/results/<path:path>")
def serve_result(path: str):
    # Normalize path: chuyển tất cả separator thành forward slash
    # Flask's send_from_directory sẽ tự xử lý
    normalized = path.replace("\\", "/")
    return send_from_directory(str(RESULTS_DIR), normalized)


def main() -> None:
    app.run(host="0.0.0.0", port=8000, debug=True)


if __name__ == "__main__":
    main()


