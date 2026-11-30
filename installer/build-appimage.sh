#!/usr/bin/env bash
# Package the same binaries as build-deb.ps1 for a per-user install on Bazzite.
set -euo pipefail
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
mksquashfs . "$stage/filesystem" -noappend -all-root -comp zstd -no-progress >/dev/null
output="$(dirname "$package")/JobManager-$version-x86_64.AppImage"
cat "$stage/runtime" "$stage/filesystem" > "$stage/image"
chmod 755 "$stage/image"
mv "$stage/image" "$output"
echo "$output"
