#!/bin/sh
# Runs in a clean ubuntu:24.04 container that installer/test-deb.ps1 -PreviousPackage starts.
# Installs the older package, saves data with it, installs the new package over it, and
# checks that the update keeps the data and replaces the program.
set -eu

previous=/previous/$1
version=$2
deb=/pkg/job-manager_${version}_amd64.deb
api=http://127.0.0.1:47890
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
installed_version() {
  dpkg-query -W -f='${Version}' job-manager
}

start_app() {
  dbus-run-session -- job-manager >>/tmp/app.log 2>&1 &
  for _ in $(seq 1 60); do
    if curl -sf "$api/api/info" >/dev/null; then return 0; fi
    sleep 1
  done
  cat /tmp/app.log
  return 1
}

# The image has no procps, so the process ID comes from /proc. Up to 1.0.4
# the program is JobManager. Since then it is job-manager, and the server
# ends with it.
stop_app() {
  for p in /proc/[0-9]*; do
    case "$(cat "$p/comm" 2>/dev/null)" in
      JobManager | job-manager) kill "${p#/proc/}" ;;
    esac
  done
  sleep 3
}

apt-get update -qq
if apt-get install -y -qq "$previous" >/tmp/apt.log 2>&1; then
  pass "apt installs the older package $(installed_version)"
else
  cat /tmp/apt.log
  echo "FAIL apt could not install the older package"
  exit 1
fi

apt-get install -y -qq xvfb dbus dbus-x11 curl >/dev/null 2>&1
export DISPLAY=:99 JOBMANAGER_PORT=47890
# A container has no GPU and no user namespaces for the WebKit sandbox.
export WEBKIT_DISABLE_COMPOSITING_MODE=1 LIBGL_ALWAYS_SOFTWARE=1
export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1
Xvfb :99 -screen 0 1600x1000x24 >/tmp/xvfb.log 2>&1 &
sleep 1

if start_app; then pass "the older version answers"; else fail "the older version did not answer"; fi
body='{"company":"Contoso GmbH","title":"Update Test","status":"bookmarked"}'
created=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$api/api/applications" \
  -H 'Content-Type: application/json' -d "$body")
check "[ '$created' = 201 ]" "the older version saves an application (answer $created)"
stop_app

if apt-get install -y -qq "$deb" >/tmp/apt-update.log 2>&1; then
  pass "apt installs the new package over the older one"
else
  cat /tmp/apt-update.log
  fail "apt could not install the new package over the older one"
fi
check "[ '$(installed_version)' = '$version' ]" "dpkg reports version $(installed_version)"
# A desktop release can reuse the same native launcher. Compare the installed
# payload with the package under test, including the licenses added by an update.
reference=$(mktemp -d)
dpkg-deb -x "$deb" "$reference"
if diff -qr "$reference/opt/job-manager" /opt/job-manager; then
  pass "installed program and license files match the release package"
else
  fail "installed program or license files differ from the release package"
fi
check "cmp $reference/usr/share/doc/job-manager/copyright /usr/share/doc/job-manager/copyright" "the project license matches the release package"

if start_app; then pass "the new version answers"; else fail "the new version did not answer"; fi
list=$(curl -s "$api/api/applications" || true)
case "$list" in
  *'"title":"Update Test"'*) pass "the new version shows the data of the older one" ;;
  *) fail "the data of the older version is missing: $list" ;;
esac
stop_app

if [ "$failures" -gt 0 ]; then
  echo "$failures checks failed."
  exit 1
fi
echo "All checks passed."
