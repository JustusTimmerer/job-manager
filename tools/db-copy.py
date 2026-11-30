"""Copies a Job Manager database without changing it, also while the app runs.

The target must be a new file outside the real data folder, so a swapped pair of arguments
cannot overwrite the real database.

Usage: python tools/db-copy.py <source jobs.db> <new target file>
"""
import os
import pathlib
import sqlite3
import sys


def real_data_folder():
    if os.name == "nt":
        base = os.environ.get("LOCALAPPDATA") or os.path.expanduser(r"~\AppData\Local")
    else:
        base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return os.path.normcase(os.path.realpath(os.path.join(base, "JobManager")))


def refuse(message):
    sys.exit(f"db-copy.py: {message}")


if len(sys.argv) != 3:
    refuse("usage: python tools/db-copy.py <source jobs.db> <new target file>")

source, target = sys.argv[1], sys.argv[2]
source_path = os.path.normcase(os.path.realpath(source))
target_path = os.path.normcase(os.path.realpath(target))
real = real_data_folder()

if not os.path.isfile(source_path):
    refuse(f"the source {source} does not exist.")
if source_path == target_path:
    refuse("the source and the target are the same file.")
if target_path == real or target_path.startswith(real + os.sep):
    refuse(f"the target {target} is in the real data folder {real}. Use another folder.")
if os.path.exists(target_path):
    refuse(f"the target {target} already exists. Choose a new file name.")

os.makedirs(os.path.dirname(target_path), exist_ok=True)
src = sqlite3.connect(pathlib.Path(source).resolve().as_uri() + "?mode=ro", uri=True)
dst = sqlite3.connect(target)
src.backup(dst)
dst.close()
src.close()
print(f"Copied {source} to {target}")
