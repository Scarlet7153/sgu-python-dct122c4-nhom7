import argparse
from pathlib import Path

from src.pipeline import ShelfProductIdentifier


def main() -> None:
    parser = argparse.ArgumentParser(description="Identify shelf products")
    parser.add_argument(
        "--input",
        required=True,
        help="Path to the shelf image that will be processed",
    )
    args = parser.parse_args()

    identifier = ShelfProductIdentifier()
    result = identifier.run_inference(args.input)

    predictions_file = result.get("predictions_file")
    output_dir: Path = result["output_dir"]

    if predictions_file:
        print(f"Predictions saved to {predictions_file}")
    else:
        print("No crops detected, nothing to classify.")

    print(f"Full session artifacts available under: {output_dir}")


if __name__ == "__main__":
    main()