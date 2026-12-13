"""Headless Blender entry point used by openmontage.blender.BlenderRenderer."""
import argparse
import sys
from pathlib import Path

import bpy


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-prefix", required=True)
    parser.add_argument("--frame-start", type=int, required=True)
    parser.add_argument("--frame-end", type=int, required=True)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--width", type=int, default=1080)
    parser.add_argument("--height", type=int, default=1920)
    parser.add_argument("--transparent", choices=("true", "false"), default="true")
    return parser.parse_args(argv)


def main():
    args = parse_args()
    scene = bpy.context.scene
    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.height
    scene.render.resolution_percentage = 100
    scene.render.fps = args.fps
    scene.frame_start = args.frame_start
    scene.frame_end = args.frame_end
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if args.transparent == "true" else "RGB"
    scene.render.film_transparent = args.transparent == "true"
    scene.render.filepath = str(Path(args.output_prefix))
    scene.render.use_file_extension = True
    bpy.ops.render.render(animation=True)


if __name__ == "__main__":
    main()
