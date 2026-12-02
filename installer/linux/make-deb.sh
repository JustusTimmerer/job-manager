#!/bin/sh
# Runs in an ubuntu:24.04 container that installer/build-deb.ps1 starts.
# Builds /out/job-manager_<version>_amd64.deb from the files in /stage.
set -eu

version=$1
pkg=/tmp/job-manager
app=$pkg/opt/job-manager
doc=$pkg/usr/share/doc/job-manager

rm -rf "$pkg"
mkdir -p "$pkg/DEBIAN" "$pkg/opt" "$pkg/usr/bin" "$pkg/usr/share/applications" \
  "$pkg/usr/share/icons/hicolor/128x128/apps" "$doc"

cp -r /stage/app "$app"
cp -r /stage/extension "$app/extension"
# Minimal Ubuntu images exclude most of /usr/share/doc during installation.
cp -r /stage/licenses "$app/licenses"
install -m 644 /stage/THIRD-PARTY-NOTICES.md "$app/THIRD-PARTY-NOTICES.md"
ln -s ../../../../opt/job-manager/licenses "$doc/licenses"
ln -s ../../../../opt/job-manager/THIRD-PARTY-NOTICES.md "$doc/THIRD-PARTY-NOTICES.md"
find "$app" -type d -exec chmod 755 {} +
find "$app" -type f -exec chmod 644 {} +
chmod 755 "$app/job-manager" "$app/JobManager.Server" "$app/createdump"
ln -s /opt/job-manager/job-manager "$pkg/usr/bin/job-manager"

install -m 644 /stage/icon.png "$pkg/usr/share/icons/hicolor/128x128/apps/job-manager.png"

cat > "$pkg/usr/share/applications/job-manager.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Job Manager
Comment=Keep track of your job applications
Exec=job-manager
Icon=job-manager
Terminal=false
Categories=Office;
EOF

# The Debian copyright format: the license text indented, empty lines as " .".
{
  echo 'Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/'
  echo 'Upstream-Name: Job Manager'
  echo
  echo 'Files: *'
  echo 'Copyright: 2026 Justus Timmerer'
  echo 'License: PolyForm-Noncommercial-1.0.0 with Job-Search exception'
  sed -e 's/^$/./' -e 's/^/ /' /stage/LICENSE
} > "$doc/copyright"
chmod 644 "$pkg/usr/share/applications/job-manager.desktop" "$doc/copyright"

size=$(du -sk "$pkg" | cut -f1)
cat > "$pkg/DEBIAN/control" <<EOF
Package: job-manager
Version: $version
Architecture: amd64
Maintainer: Justus Timmerer
Installed-Size: $size
Depends: libc6, libgcc-s1, libstdc++6,
 libwebkit2gtk-4.1-0, libgtk-3-0t64 | libgtk-3-0,
 libicu78 | libicu77 | libicu76 | libicu74 | libicu72 | libicu70,
 libssl3t64 | libssl3, tzdata
Recommends: xdg-utils
Section: utils
Priority: optional
Description: Keep track of your job applications
 Job Manager stores job ads, applications, mails and appointments in a local
 database and shows them in a desktop window.
EOF

dpkg-deb --root-owner-group --build "$pkg" "/out/job-manager_${version}_amd64.deb"
