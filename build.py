#!/usr/bin/env python3
"""Package the self-contained extension directory for Chrome."""

import argparse
import json
import os
from pathlib import Path
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'extension'


def package(output):
    manifest = json.loads((SOURCE / 'manifest.json').read_text(encoding='utf-8'))
    required = [manifest['background']['service_worker'], *manifest['icons'].values()]
    for script in manifest['content_scripts']:
        required.extend(script.get('js', []))
        required.extend(script.get('css', []))
    for filename in required:
        target = (SOURCE / filename).resolve()
        if not target.is_relative_to(SOURCE) or not target.is_file():
            raise ValueError(f'Missing extension file: {filename}')

    output = output.resolve()
    if output.is_relative_to(SOURCE):
        raise ValueError('Choose an output directory outside extension/.')
    output.mkdir(parents=True, exist_ok=True)
    destination = output / f'douyin-video-downloader-{manifest["version"]}.zip'
    files = [(file, file.relative_to(SOURCE).as_posix()) for file in sorted(SOURCE.rglob('*'))
             if file.is_file() and file.name != '.DS_Store']
    files.extend((ROOT / name, name) for name in ('LICENSE', 'NOTICE.md'))
    with tempfile.NamedTemporaryFile(dir=output, suffix='.zip', delete=False) as temporary:
        temporary_name = Path(temporary.name)
    try:
        with ZipFile(temporary_name, 'w', compression=ZIP_DEFLATED) as archive:
            for file, filename in files:
                if file.is_symlink():
                    raise ValueError(f'Unexpected symlink: {file}')
                entry = ZipInfo(filename)
                entry.compress_type = ZIP_DEFLATED
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, file.read_bytes())
        os.replace(temporary_name, destination)
    finally:
        temporary_name.unlink(missing_ok=True)
    return destination, len(files)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'dist', help='output directory, defaults to dist/')
    arguments = parser.parse_args()
    try:
        filename, count = package(arguments.output)
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f'{error}\n')
    print(f'Packaged {count} files: {filename}')


if __name__ == '__main__':
    main()
