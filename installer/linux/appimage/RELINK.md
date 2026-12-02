# Rebuild or replace the AppImage runtime

The runtime is the executable prefix of the AppImage. The SquashFS filesystem after it contains Job Manager. The source archives next to this file contain the runtime, its build scripts, the libfuse source and the squashfuse source. The upstream runtime uses a patched, statically linked libfuse. You may modify and relink this runtime, including for debugging changes to the library.

On Linux x86-64, copy the contents of this folder to a writable directory and run the following there. The container build downloads the build tools from Alpine. Podman can also run the two Docker commands.

    mkdir runtime fuse squashfuse
    tar -xf runtime-source.tar.gz -C runtime --strip-components=1
    tar -xf fuse-3.15.0.tar.xz -C fuse --strip-components=1
    tar -xf squashfuse-0.5.2.tar.gz -C squashfuse --strip-components=1
    (cd fuse && patch -p1 < ../runtime/patches/libfuse/mount.c.diff)

Make your changes in the extracted directories, then build:

    docker build -t job-manager-appimage-runtime .
    docker run --rm job-manager-appimage-runtime cat /build/out/runtime-x86_64 > runtime-x86_64

To combine your runtime with the filesystem from a trusted copy of the original AppImage, set INPUT to the path to that original file and run:

    offset=$("$INPUT" --appimage-offset)
    cat runtime-x86_64 > rebuilt.AppImage
    tail -c "+$((offset + 1))" "$INPUT" >> rebuilt.AppImage
    chmod +x rebuilt.AppImage
    ./rebuilt.AppImage --appimage-version

The rebuilt image has its own checksum. Its runtime and libraries retain the terms in LICENSES.txt.
