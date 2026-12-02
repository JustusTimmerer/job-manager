#!/usr/bin/env bash
# Package the same binaries as build-deb.ps1 for a per-user install on Bazzite.
set -euo pipefail
umask 022
package=$(realpath "${1:?Pass the amd64 .deb produced by installer/build-deb.ps1}")
here=$(cd "$(dirname "$0")" && pwd)
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/AppDir"
ar p "$package" control.tar.zst | tar --zstd -xO ./control > "$stage/control"
grep -qx 'Package: job-manager' "$stage/control"
grep -qx 'Architecture: amd64' "$stage/control"
version=$(sed -n 's/^Version: //p' "$stage/control")
[[ $version =~ ^[0-9]+(\.[0-9]+){3}$ ]]
ar p "$package" data.tar.zst | tar --zstd -x -C "$stage/AppDir" \
    ./opt/job-manager ./usr/share
cd "$stage/AppDir"
cp usr/share/applications/job-manager.desktop .
echo "X-AppImage-Version=$version" >> job-manager.desktop
ln -s usr/share/icons/hicolor/128x128/apps/job-manager.png job-manager.png
ln -s job-manager.png .DirIcon
install -m 755 "$here/linux/AppRun" AppRun

# This upstream asset ID pins the x86-64 type-2 runtime to one release build.
curl -fsSL -H 'Accept: application/octet-stream' \
    https://api.github.com/repos/AppImage/type2-runtime/releases/assets/657374641 \
    -o "$stage/runtime"
(cd "$stage" && echo '617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46  runtime' | sha256sum -c -)
# Include corresponding source and the build recipe beside the static runtime.
sources=usr/share/doc/job-manager/appimage-runtime
mkdir -p "$sources"
cp "$here/linux/appimage/"* "$sources/"
fetch_source() {
    curl -fsSL --retry 3 "$1" -o "$sources/$2"
    echo "$3  $sources/$2" | sha256sum -c -
}
fetch_source https://codeload.github.com/AppImage/type2-runtime/tar.gz/fedfad51acc2860b2916a1eef32ba4a500ff31ef runtime-source.tar.gz e27ea3c837e9c660e1a9a2993b673ae93bbb53077330efba8654031e302d4e8e
fetch_source https://github.com/libfuse/libfuse/releases/download/fuse-3.15.0/fuse-3.15.0.tar.xz fuse-3.15.0.tar.xz 70589cfd5e1cff7ccd6ac91c86c01be340b227285c5e200baa284e401eea2ca0
fetch_source https://codeload.github.com/vasi/squashfuse/tar.gz/refs/tags/0.5.2 squashfuse-0.5.2.tar.gz db0238c5981dabbd80ee09ae15387f390091668ca060a7bc38047912491443d3
mksquashfs . "$stage/filesystem" -noappend -all-root -comp zstd -no-progress >/dev/null
output="$(dirname "$package")/JobManager-$version-x86_64.AppImage"
cat "$stage/runtime" "$stage/filesystem" > "$stage/image"
chmod 755 "$stage/image"
mv "$stage/image" "$output"
echo "$output"
