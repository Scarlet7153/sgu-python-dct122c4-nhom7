from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
from PIL import Image
from sklearn.neighbors import NearestNeighbors
from ultralytics import YOLO

from src.img2vec_resnet18 import Img2VecResnet18


class ShelfProductIdentifier:
    """
    High-level helper that combines the YOLO detector and the embedding-based
    nearest-neighbor classifier used to label each detected SKU.
    """

    def __init__(
        self,
        model_path: str | Path = "models/best.pt",
        data_path: str | Path = "data",
        knowledge_base_subdir: str | Path = "knowledge_base/crops/object",
        n_neighbors: int = 5,
        conf_threshold: float = 0.5,
    ) -> None:
        self.model = YOLO(model_path)
        self.img2vec = Img2VecResnet18()
        self.data_path = Path(data_path)
        self.knowledge_base_dir = self.data_path / knowledge_base_subdir
        self.n_neighbors = n_neighbors
        self.conf_threshold = conf_threshold
        self.output_base = self.data_path / "web"

        self.classes: List[str] = []
        self.knn: Optional[NearestNeighbors] = None
        self.embeddings: Optional[np.ndarray] = None

        self._load_knowledge_base()

    def _load_knowledge_base(self) -> None:
        """Load embeddings for every crop stored in the knowledge base."""
        if not self.knowledge_base_dir.exists():
            msg = (
                "Knowledge base directory not found. "
                f"Expected at: {self.knowledge_base_dir}"
            )
            raise FileNotFoundError(msg)

        embeddings: List[np.ndarray] = []
        classes: List[str] = []
        image_paths = sorted(self.knowledge_base_dir.rglob("*.jpg"))

        if not image_paths:
            msg = (
                "No images found inside the knowledge base directory. "
                f"Please add reference crops under {self.knowledge_base_dir}"
            )
            raise FileNotFoundError(msg)

        for path in image_paths:
            with Image.open(path) as image:
                vec = self.img2vec.getVec(image)

            embeddings.append(vec)
            classes.append(path.parent.name)

        self.embeddings = np.stack(embeddings, axis=0)
        self.classes = classes

        self.knn = NearestNeighbors(metric="cosine", n_neighbors=self.n_neighbors)
        self.knn.fit(self.embeddings)

    def run_inference(
        self,
        image_path: str | Path,
        session_id: Optional[str] = None,
    ) -> Dict[str, object]:
        """
        Run the detection + classification pipeline on a single image.

        Returns a dictionary with metadata to be consumed either by the CLI
        entry point or the web application.
        """
        if self.knn is None:
            raise RuntimeError("Knowledge base has not been initialized.")

        image_path = Path(image_path)

        if not image_path.exists():
            raise FileNotFoundError(f"Input image not found: {image_path}")

        session_id = session_id or image_path.stem

        self.output_base.mkdir(parents=True, exist_ok=True)

        results = self.model.predict(
            source=str(image_path),
            save=True,
            save_crop=True,
            conf=self.conf_threshold,
            project=str(self.output_base),
            name=session_id,
        )

        session_dir = self.output_base / session_id
        crops_dir = session_dir / "crops" / "object"

        predictions = self._predict_crops(crops_dir)

        predictions_file = session_dir / "predictions.txt"
        if predictions:
            with predictions_file.open("w", encoding="utf-8") as handle:
                for prediction in predictions:
                    line = (
                        f"the crop image {prediction['crop_name']} "
                        f"is predicted as {prediction['label']} "
                        f"with a {prediction['confidence']:.0%} probability\n"
                    )
                    handle.write(line)

        annotated_image = self._find_annotated_image(results, image_path)

        return {
            "session_id": session_id,
            "output_dir": session_dir,
            "annotated_image": annotated_image,
            "predictions": predictions,
            "predictions_file": predictions_file if predictions else None,
        }

    def _predict_crops(self, crops_dir: Path) -> List[Dict[str, object]]:
        predictions: List[Dict[str, object]] = []

        if not crops_dir.exists():
            return predictions

        crop_paths = sorted(crops_dir.glob("*.jpg"))

        for crop_path in crop_paths:
            with Image.open(crop_path) as image:
                vec = self.img2vec.getVec(image)

            dists, idx = self.knn.kneighbors([vec])
            neighbor_classes = [self.classes[i] for i in idx[0]]
            product, votes = Counter(neighbor_classes).most_common(1)[0]

            predictions.append(
                {
                    "crop_name": crop_path.stem,
                    "label": product,
                    "confidence": votes / self.n_neighbors,
                    "neighbor_classes": neighbor_classes,
                    "crop_path": crop_path,
                }
            )

        return predictions

    @staticmethod
    def _find_annotated_image(results, image_path: Path) -> Optional[Path]:
        if not results:
            return None

        save_dir = Path(results[0].save_dir)
        annotated_candidate = save_dir / image_path.name

        if annotated_candidate.exists():
            return annotated_candidate

        saved_images = sorted(
            path for path in save_dir.glob("*") if path.is_file()
        )

        return saved_images[0] if saved_images else None


