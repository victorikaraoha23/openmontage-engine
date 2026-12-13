"""Command-line entry point for local engine processes."""

import argparse
import logging

import uvicorn

from openmontage.config import Settings
from openmontage.renderer import RemotionRenderer
from openmontage.store import JobStore
from openmontage.tts import KokoroTTSProvider
from openmontage.worker import LocalWorker, run_worker


def main() -> None:
    parser = argparse.ArgumentParser(prog="openmontage")
    subparsers = parser.add_subparsers(dest="command", required=True)

    subparsers.add_parser("worker", help="Run the local video rendering worker")
    api_parser = subparsers.add_parser("api", help="Run the local HTTP API")
    api_parser.add_argument("--host", default="127.0.0.1")
    api_parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    settings = Settings.from_env()

    if args.command == "worker":
        store = JobStore(settings.database_path)
        renderer = RemotionRenderer(
            renderer_dir=settings.renderer_dir,
            node_executable=settings.node_executable,
            timeout_seconds=settings.render_timeout_seconds,
        )
        run_worker(LocalWorker(store, settings.artifacts_dir, renderer, KokoroTTSProvider()))
    elif args.command == "api":
        uvicorn.run("openmontage.api:app", host=args.host, port=args.port, reload=False)


if __name__ == "__main__":
    main()
