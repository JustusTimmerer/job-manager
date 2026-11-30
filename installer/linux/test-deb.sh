#!/bin/sh
# Runs in a clean ubuntu:24.04 container that installer/test-deb.ps1 starts.
# Installs the package with apt, starts Job Manager on a virtual display, checks the API,
# removes the package and checks that the data stays.
set -eu

version=$1
deb=/pkg/job-manager_${version}_amd64.deb
lib=/usr/lib/x86_64-linux-gnu
api=http://127.0.0.1:47890
data=/root/.local/share/JobManager/jobs.db
export DEBIAN_FRONTEND=noninteractive

failures=0
pass() { echo "PASS $*"; }
fail() {
  echo "FAIL $*"
  failures=$((failures + 1))
}
check() {
  if eval "$1"; then pass "$2"; else fail "$2"; fi
}

# The minimal image leaves out the files in /usr/share/doc. A desktop system keeps them.
rm -f /etc/dpkg/dpkg.cfg.d/excludes
apt-get update -qq
# The package comes first and alone, so that no test tool installs a library that the
# package forgot to declare.
if apt-get install -y -qq "$deb" >/tmp/apt.log 2>&1; then
  pass "apt installs the package and its dependencies"
else
  cat /tmp/apt.log
  echo "FAIL apt could not install the package"
  exit 1
fi

# The .NET runtime loads its LTTng trace provider only where LTTng is installed.
missing=$(find /opt/job-manager -type f \
  \( -name '*.so' -o -name job-manager -o -name JobManager.Server \) \
  ! -name libcoreclrtraceptprovider.so -exec ldd {} \; 2>/dev/null \
  | grep 'not found' | sort -u || true)
if [ -z "$missing" ]; then pass "every linked library is present"; else fail "missing: $missing"; fi
check "ls $lib/libssl.so.3 >/dev/null 2>&1" "OpenSSL is present for SHA-256"
check "ls $lib/libicuuc.so.* >/dev/null 2>&1" "ICU is present"
check "[ -d /usr/share/zoneinfo ]" "the time zone data is present"
check "[ -L /usr/bin/job-manager ]" "the launcher is in /usr/bin"
check "[ -x /usr/bin/xdg-open ]" \
  "apt installs xdg-utils, which opens links and files"
check "[ -f /usr/share/applications/job-manager.desktop ]" "the menu entry is installed"
check "[ -f /usr/share/icons/hicolor/128x128/apps/job-manager.png ]" "the icon is installed"
check "[ -f /usr/share/doc/job-manager/copyright ]" "the license is installed"
check "[ -f /usr/share/doc/job-manager/THIRD-PARTY-NOTICES.md ]" \
  "the third-party notices are installed"
check "[ -f /opt/job-manager/extension/manifest.json ]" "the Chrome extension is installed"

apt-get install -y -qq xvfb dbus dbus-x11 curl >/dev/null 2>&1
export DISPLAY=:99 JOBMANAGER_PORT=47890
# A container has no GPU and no user namespaces for the WebKit sandbox.
export WEBKIT_DISABLE_COMPOSITING_MODE=1 LIBGL_ALWAYS_SOFTWARE=1
export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1
Xvfb :99 -screen 0 1600x1000x24 >/tmp/xvfb.log 2>&1 &
sleep 1
dbus-run-session -- job-manager >/tmp/app.log 2>&1 &

answered=no
for _ in $(seq 1 60); do
  if curl -sf "$api/api/info" >/dev/null; then answered=yes; break; fi
  sleep 1
done
if [ "$answered" = yes ]; then
  pass "Job Manager answers"
else
  fail "Job Manager did not answer within 60 seconds"
  cat /tmp/app.log
fi
# A fresh account has no ~/.local/share yet.
info=$(curl -s "$api/api/info" || true)
case "$info" in
  *"\"databasePath\":\"$data\""*) pass "the database is in the home folder: $info" ;;
  *) fail "the database is in the home folder: $info" ;;
esac
# A Flatpak Chrome cannot read /opt, so the app copies the extension.
copy="/root/Documents/Job Manager/extension"
case "$info" in
  *"\"extensionDirectory\":\"$copy\""*) pass "the app names its copy of the extension" ;;
  *) fail "the app names its copy of the extension: $info" ;;
esac
check "diff -r /opt/job-manager/extension '$copy' >/dev/null" \
  "the copy holds the files of the installed extension"

body='{"company":"Contoso GmbH","title":"Package Test","status":"bookmarked"}'
created=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$api/api/applications" \
  -H 'Content-Type: application/json' -d "$body")
check "[ '$created' = 201 ]" "an application is saved (answer $created)"

# The image has no procps, so the process ID comes from /proc. The server
# ends with the window program.
for p in /proc/[0-9]*; do
  if [ "$(cat "$p/comm" 2>/dev/null)" = job-manager ]; then kill "${p#/proc/}"; fi
done
sleep 3

apt-get remove -y -qq job-manager >/dev/null 2>&1
check "[ ! -e /opt/job-manager ] && [ ! -e /usr/bin/job-manager ]" "apt removes the app"
check "[ -f $data ]" "the data stays after the removal: $data"

if [ "$failures" -gt 0 ]; then
  echo "$failures checks failed."
  exit 1
fi
echo "All checks passed."
