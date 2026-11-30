#!/bin/sh
# Runs inside the container: starts Job Manager on a virtual display, adds sample data,
# checks the API and the link opening, and saves a screenshot of the window to /out.
# It checks the shell around the server: one instance, the end of both processes, the
# start-up errors, and the folder of the WebKit data. Then it runs tools/start-dev.ps1 in
# PowerShell 7.
set -eu

API=http://127.0.0.1:47890
export DISPLAY=:99
export JOBMANAGER_DATA_DIR=/tmp/data JOBMANAGER_PORT=47890
# A container has no GPU and no user namespaces for the WebKit sandbox.
export WEBKIT_DISABLE_COMPOSITING_MODE=1 LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1

mkdir -p /tmp/data /out
Xvfb :99 -screen 0 1600x1000x24 >/tmp/xvfb.log 2>&1 &
sleep 1

start_app() {
  dbus-run-session -- /app/job-manager >>/out/app.log 2>&1 &
  for _ in $(seq 1 60); do
    if curl -sf "$API/api/info" >/dev/null; then return 0; fi
    sleep 1
  done
  echo "FAIL the API did not answer within 60 seconds" >&2
  exit 1
}

# The image has no procps, so the process IDs come from /proc. The kernel cuts
# the name of the server to 15 characters. A process that has ended but is not
# reaped yet (state Z) counts as gone.
pids_of() {
  for p in /proc/[0-9]*; do
    if [ "$(cat "$p/comm" 2>/dev/null)" = "$1" ] \
      && [ "$(cut -d' ' -f3 "$p/stat" 2>/dev/null)" != Z ]; then
      echo "${p#/proc/}"
    fi
  done
}
shell_pid() { pids_of job-manager | head -n 1 | grep .; }
server_pid() { pids_of JobManager.Serv | head -n 1 | grep .; }

# Waits up to $1 seconds until neither the shell nor its server runs.
wait_until_gone() {
  for _ in $(seq 1 "$1"); do
    if ! shell_pid >/dev/null && ! server_pid >/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}

# Sends SIGTERM to the shell, not to dbus-run-session, and waits until the
# shell and its server have ended.
stop_app() {
  pid=$(shell_pid) || return 0
  kill "$pid"
  wait_until_gone 15
}

post() {
  curl -sf -X POST "$API$1" -H 'Content-Type: application/json' -d "$2" >/dev/null
}

# A failed check lets the later checks run, and the script then ends with exit code 1.
failures=0
fail() {
  echo "FAIL $*"
  failures=$((failures + 1))
}

start_app
echo "PASS API answers: $(curl -s "$API/api/info")"

read_status="(Invoke-WebRequest $API/api/info -SkipHttpErrorCheck).StatusCode"
code=$(pwsh -NoProfile -Command "$read_status" 2>&1) || true
if [ "$code" = 200 ]; then
  echo "PASS a .NET client of the own user gets an answer"
else
  fail "a .NET client of the own user got $code"
fi

post /api/applications '{"company":"Contoso GmbH","title":"Senior .NET Developer","location":"Hamburg / Berlin","status":"inprogress","stage":"interview2","url":"https://jobs.example/contoso"}'
post /api/applications '{"company":"Fabrikam AG","title":"Backend Engineer (C#)","location":"München","status":"inprogress","stage":"applied"}'
post /api/applications '{"company":"Woodgrove Bank","title":"Software Architect","location":"Hamburg","status":"rejected","stage":"assessment"}'
post /api/applications '{"company":"Adventure Works","title":"Platform Engineer","location":"Köln","status":"accepted","stage":"offer"}'
post /api/applications '{"company":"Northwind Traders","title":"Fullstack Developer","status":"bookmarked"}'
echo "PASS sample data saved"

code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/open-external" -H 'Content-Type: application/json' -d '{"url":"https://jobs.example/contoso"}')
if [ "$code" = 204 ] && grep -q 'https://jobs.example/contoso' /tmp/xdg-open.log; then
  echo "PASS a web link opens through xdg-open"
else
  fail "open-external returned $code"
fi
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/open-external" -H 'Content-Type: application/json' -d '{"url":"file:///etc/passwd"}')
if [ "$code" = 422 ]; then
  echo "PASS a file link is refused"
else
  fail "a file link returned $code"
fi

# The stand-in xdg-open has no program for .eml files and ends with exit code 4.
file_id=$(printf 'From: anna@contoso.example\r\nSubject: Termin\r\nMessage-ID: <linux-open@contoso.example>\r\n\r\nHallo\r\n' \
  | curl -s -X POST "$API/api/mail-imports?applicationId=1" -H 'Content-Type: application/octet-stream' \
      -H 'X-File-Name: Termin.eml' --data-binary @- \
  | sed -n 's/.*"files":\[{"id":\([0-9]*\).*/\1/p')
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/activity-files/$file_id/open")
if [ "$code" = 503 ]; then
  echo "PASS a mail file without a program is refused"
else
  fail "a mail file without a program returned $code"
fi

# The window loaded before the sample data existed. A restart shows the list with data.
if stop_app; then
  echo "PASS the shell and its server end on SIGTERM"
else
  echo "FAIL the shell or its server still runs 15 seconds after SIGTERM"
  exit 1
fi
start_app
sleep 10
import -window root /out/linux-window.png
echo "PASS screenshot saved"

# A download of the page asks where to save it, can replace a file after a
# question, and is cancelled with the dialog. The offsets fit the sample data:
# the mail of Contoso GmbH, the last row, and its button "Save .eml".
save_mail() {
  xdotool mousemove $((X + 300)) $((Y + 400)) click 1
  sleep 2
  xdotool mousemove $((X + 314)) $((Y + 92)) click 1
  sleep 2
  xdotool mousemove $((X + 413)) $((Y + 530)) click 1
  sleep 3
}
save_dialog_open() {
  xdotool search --onlyvisible --name '^Save As$' >/dev/null 2>&1
}
if geometry=$(xdotool search --name '^Job Manager$' getwindowgeometry --shell); then
  eval "$geometry"
  mkdir -p /tmp/downloads
  save_mail
  import -window root /out/save-as.png
  if save_dialog_open; then
    xdotool key ctrl+a
    xdotool type --delay 20 /tmp/downloads/Termin.eml
    xdotool key Return
    sleep 3
  fi
  if grep -q '^Subject: Termin' /tmp/downloads/Termin.eml 2>/dev/null; then
    echo "PASS a download asks for its place and saves there"
  else
    fail "the download was not saved where the dialog said. Read output/save-as.png."
  fi
  # The question of GTK asks before the file is replaced. Its buttons are
  # Cancel and Replace.
  ask_to_replace() {
    xdotool key Escape
    sleep 1
    save_mail
    xdotool key ctrl+a
    xdotool type --delay 20 /tmp/downloads/Termin.eml
    xdotool key Return
    sleep 2
    import -window root "/out/save-as-$1.png"
    if [ "$(cat /tmp/downloads/Termin.eml)" = old ]; then
      echo "PASS the file stays while the question is open ($1)"
    else
      fail "the file changed before the question was answered ($1)"
    fi
  }
  echo old >/tmp/downloads/Termin.eml
  ask_to_replace keep
  xdotool mousemove $((X + 511)) $((Y + 486)) click 1
  sleep 1
  # Back in the Save As dialog, which is closed without saving.
  xdotool key Escape
  sleep 3
  if [ "$(cat /tmp/downloads/Termin.eml)" = old ] && ! save_dialog_open; then
    echo "PASS a refused question keeps the file"
  else
    fail "a refused question changed the file or left the dialog open"
  fi
  ask_to_replace replace
  xdotool mousemove $((X + 807)) $((Y + 486)) click 1
  sleep 3
  if grep -q '^Subject: Termin' /tmp/downloads/Termin.eml; then
    echo "PASS a download replaces a file after the question"
  else
    fail "the download did not replace the file. Read output/save-as-replace.png."
  fi
  xdotool key Escape
  sleep 1
  before=$(find / -xdev -name 'Termin*.eml' 2>/dev/null | sort)
  save_mail
  xdotool key Escape
  sleep 2
  after=$(find / -xdev -name 'Termin*.eml' 2>/dev/null | sort)
  if ! save_dialog_open && [ "$before" = "$after" ]; then
    echo "PASS a closed Save As dialog cancels the download"
  else
    fail "the cancelled download left a file or a dialog: '$after'"
  fi
  xdotool key Escape
else
  fail "no window of Job Manager for the download"
fi

# The export of the database needs the key that only the window hands to its
# page, so a request with the origin of the UI and no key is refused.
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/database-exports" -H "Origin: $API")
if [ "$code" = 403 ]; then
  echo "PASS an export without the key of the window is refused"
else
  fail "an export without the key of the window returned $code"
fi

# The export in Settings asks where to save the database, can replace a file
# after a question, and is cancelled with the dialog. Database is the last
# section of Settings, so its buttons sit above the footer.
export_database() {
  xdotool mousemove $((X + 417)) $((Y + 742)) click 1
  sleep 3
}
if geometry=$(xdotool search --name '^Job Manager$' getwindowgeometry --shell); then
  eval "$geometry"
  mkdir -p /tmp/downloads
  xdotool key Escape
  sleep 1
  xdotool key Escape
  sleep 1
  xdotool mousemove $((X + 1103)) $((Y + 30)) click 1
  sleep 2
  xdotool mousemove $((X + 660)) $((Y + 430))
  for _ in $(seq 1 15); do xdotool click 5; done
  sleep 1
  export_database
  import -window root /out/export-save-as.png
  if save_dialog_open; then
    xdotool key ctrl+a
    xdotool type --delay 20 /tmp/downloads/jobs-export.db
    xdotool key Return
    sleep 3
  fi
  if [ "$(head -c 15 /tmp/downloads/jobs-export.db 2>/dev/null)" = "SQLite format 3" ]; then
    echo "PASS the export asks for its place and saves the database there"
  else
    fail "the export was not saved where the dialog said. Read output/export-save-as.png."
  fi
  ask_to_replace_export() {
    export_database
    xdotool key ctrl+a
    xdotool type --delay 20 /tmp/downloads/jobs-export.db
    xdotool key Return
    sleep 2
    import -window root "/out/export-save-as-$1.png"
    if [ "$(cat /tmp/downloads/jobs-export.db)" = old ]; then
      echo "PASS the database file stays while the question is open ($1)"
    else
      fail "the database file changed before the question was answered ($1)"
    fi
  }
  echo old >/tmp/downloads/jobs-export.db
  ask_to_replace_export keep
  xdotool mousemove $((X + 511)) $((Y + 486)) click 1
  sleep 1
  xdotool key Escape
  sleep 3
  if [ "$(cat /tmp/downloads/jobs-export.db)" = old ] && ! save_dialog_open; then
    echo "PASS a refused question keeps the database file"
  else
    fail "a refused question changed the database file or left the dialog open"
  fi
  ask_to_replace_export replace
  xdotool mousemove $((X + 807)) $((Y + 486)) click 1
  sleep 3
  if [ "$(head -c 15 /tmp/downloads/jobs-export.db)" = "SQLite format 3" ]; then
    echo "PASS the export replaces a file after the question"
  else
    fail "the export did not replace the file. Read output/export-save-as-replace.png."
  fi
  before=$(find / -xdev -name 'jobs-*.db' 2>/dev/null | sort)
  export_database
  xdotool key Escape
  sleep 2
  after=$(find / -xdev -name 'jobs-*.db' 2>/dev/null | sort)
  if ! save_dialog_open && [ "$before" = "$after" ]; then
    echo "PASS a closed Save As dialog cancels the export"
  else
    fail "the cancelled export left a file or a dialog: '$after'"
  fi
  xdotool key Escape
  sleep 1
else
  fail "no window of Job Manager for the export"
fi

# A second start on the same port brings the first window to the front and
# ends. A window manager makes the window minimizable, and the check reads its
# state and the active window. The first instance keeps running.
openbox >/tmp/openbox.log 2>&1 &
window_manager=$!
sleep 2
window=$(xdotool search --onlyvisible --name '^Job Manager$' | head -n 1)
window_state() {
  xprop -id "$window" WM_STATE 2>/dev/null | sed -n 's/.*window state: //p'
}
xdotool windowminimize --sync "$window"
before=$(window_state)
first_shell=$(shell_pid)
first_server=$(server_pid)
status=0
timeout 20 dbus-run-session -- /app/job-manager >/out/second-instance.log 2>&1 || status=$?
sleep 2
after=$(window_state)
active=$(xdotool getactivewindow 2>/dev/null || true)
import -window root /out/second-instance.png
if [ "$status" = 0 ] && [ "$(pids_of job-manager)" = "$first_shell" ] \
  && [ "$(pids_of JobManager.Serv)" = "$first_server" ]; then
  echo "PASS a second start ends and leaves the first instance running"
else
  fail "a second start ended with $status; shells '$(pids_of job-manager)', servers '$(pids_of JobManager.Serv)'"
fi
if [ "$before" = Iconic ] && [ "$after" = Normal ] && [ "$active" = "$window" ]; then
  echo "PASS a second start restores and focuses the minimized window"
else
  fail "the window was $before, then $after, and the active window is '$active', not '$window'"
fi
kill "$window_manager"
wait "$window_manager" 2>/dev/null || true

# WebKit keeps its data in the data folder of the instance, never in the
# folder of the real data or in another folder of the account.
if [ -d /tmp/data/WebView ] && [ -n "$(ls -A /tmp/data/WebView)" ]; then
  echo "PASS WebKit keeps its data in the data folder: $(ls /tmp/data/WebView | tr '\n' ' ')"
else
  fail "WebKit wrote nothing into /tmp/data/WebView"
fi
stray=$(find "$HOME/.local/share" "$HOME/.cache" -maxdepth 1 \
  \( -iname '*jobmanager*' -o -iname 'job-manager*' \) 2>/dev/null || true)
if [ -z "$stray" ]; then
  echo "PASS WebKit writes no data folder of its own into the account"
else
  fail "folders of the app outside the data folder: $stray"
fi

set_theme() {
  curl -sf -X PUT "$API/api/settings/theme" \
    -H 'Content-Type: application/json' -d "\"$1\"" >/dev/null \
    || fail "the theme setting $1 was refused"
}

# A start of a second instance ends at once and leaves the old one answering,
# so a stop that fails ends the script.
restart_app() {
  if ! stop_app; then
    echo "FAIL Job Manager still runs 15 seconds after SIGTERM"
    exit 1
  fi
  start_app
  sleep 10
}

# Opens the status list of the first row and measures the open list. The
# click point and the crop are offsets from the window corner that fit the
# sample data. If the table layout changes, the check reports that the list
# did not open.
check_list() {
  expected=$1
  case_name=$2
  geometry=$(xdotool search --name '^Job Manager$' getwindowgeometry --shell) \
    || { fail "no window of Job Manager ($case_name)"; return 0; }
  eval "$geometry"
  area="120x100+$((X + 805))+$((Y + 215))"
  import -window root -crop "$area" +repage /tmp/list-closed.png
  xdotool mousemove $((X + 865)) $((Y + 183)) click 1
  sleep 2
  import -window root "/out/list-$case_name.png"
  xdotool key Escape
  sleep 1
  convert "/out/list-$case_name.png" -crop "$area" +repage /tmp/list-open.png
  changed=$(compare -fuzz 2% -metric AE /tmp/list-closed.png \
    /tmp/list-open.png null: 2>&1 | awk '{ print int($1) }')
  brightness=$(convert /tmp/list-open.png -colorspace Gray \
    -format '%[fx:mean]' info:)
  measured="$case_name, brightness $brightness"
  if [ "$changed" -lt 300 ]; then
    fail "the status list did not open ($case_name, $changed pixels changed)"
    return 0
  fi
  case $expected in
    light) awk -v b="$brightness" 'BEGIN { exit !(b > 0.6) }' ;;
    dark) awk -v b="$brightness" 'BEGIN { exit !(b < 0.4) }' ;;
  esac && echo "PASS the status list is $expected ($measured)" \
    || fail "the status list is not $expected ($measured)"
}

check_system_dark() {
  expected=$1
  case_name=$2
  reported=$(curl -sf "$API/api/info" \
    | sed -n 's/.*"systemDark":\([a-z]*\).*/\1/p')
  if [ "$reported" = "$expected" ]; then
    echo "PASS the app reports systemDark $expected ($case_name)"
  else
    fail "the app reports systemDark '$reported', not $expected ($case_name)"
  fi
}

# A dark desktop in settings.ini. GTK reads the file when the app starts. The
# dark preference alone leaves the list light in this image.
set_theme light
mkdir -p "$HOME/.config/gtk-3.0"
printf '%s\n' '[Settings]' 'gtk-theme-name=Adwaita' \
  'gtk-application-prefer-dark-theme=1' >"$HOME/.config/gtk-3.0/settings.ini"
restart_app
check_list light light-at-start
check_system_dark true light-on-a-dark-desktop
set_theme system
sleep 3
check_list dark switch-from-light-to-system
check_system_dark null system
set_theme light
check_system_dark true right-after-a-save
sleep 3
check_list light switch-to-light
set_theme dark
sleep 3
check_list dark switch-to-dark
rm "$HOME/.config/gtk-3.0/settings.ini"

# A desktop that changes its theme while the app runs. xsettingsd sends the
# theme name, as the settings daemon of a desktop on X11 does.
printf 'Net/ThemeName "Adwaita"\n' >/tmp/xsettingsd.conf
xsettingsd -c /tmp/xsettingsd.conf >/tmp/xsettingsd.log 2>&1 &
xsettings_pid=$!
desktop_theme() {
  printf 'Net/ThemeName "%s"\n' "$1" >/tmp/xsettingsd.conf
  kill -HUP "$xsettings_pid"
  sleep 3
}

# System from the start follows the desktop, also after a save of Settings.
set_theme system
restart_app
check_list light live-system-at-start
desktop_theme Adwaita-dark
check_list dark live-system-follows-the-desktop
set_theme system
sleep 3
check_list dark live-system-after-a-save

# Light keeps its list light when the desktop turns dark later, also if the
# desktop was light at the start.
set_theme light
desktop_theme Adwaita
restart_app
check_list light live-light-at-start
check_system_dark false live-light-on-a-light-desktop
desktop_theme Adwaita-dark
check_list light live-light-after-the-desktop-turns-dark

# A switch back to System takes the current desktop theme and follows it again.
set_theme system
sleep 3
check_list dark live-switch-back-to-system
desktop_theme Adwaita
check_list light live-system-follows-again
kill "$xsettings_pid"

# GTK lets a GTK_THEME of the user win over every setting of the app, so the
# list is dark in the light app. This shows the order of GTK. The rule of the
# app is pinned in GtkThemeSettingsTests.
set_theme light
export GTK_THEME=Adwaita:dark
restart_app
unset GTK_THEME
check_list dark user-gtk-theme-in-the-light-app

# A killed shell cannot stop its server, so the server ends by itself when
# its standard input closes.
kill -KILL "$(shell_pid)"
if wait_until_gone 10; then
  echo "PASS the server ends by itself when the shell is killed"
else
  fail "the server still runs 10 seconds after the shell was killed"
fi
stop_app || true

# Waits for the message box of a start-up error and saves it as $1.png. The
# shell writes the same message to standard error.
check_start_error() {
  case_name=$1
  expected=$2
  log=/out/start-error-$case_name.log
  found=""
  for _ in $(seq 1 30); do
    found=$(xdotool search --onlyvisible --name '^Job Manager$' 2>/dev/null) && break
    sleep 1
  done
  sleep 1
  import -window root "/out/start-error-$case_name.png"
  if [ -n "$found" ] && grep -qF "$expected" "$log"; then
    echo "PASS a start-up error is shown ($case_name)"
  else
    fail "no message box with '$expected' ($case_name). Read output/start-error-$case_name.log."
  fi
  pid=$(shell_pid) && kill "$pid"
  for _ in $(seq 1 10); do
    shell_pid >/dev/null || return 0
    sleep 1
  done
  fail "the shell did not end after the start-up error ($case_name)"
}

# A port that another program holds: the server refuses to start, and the
# shell shows its message. The holder is a server without a window.
mkdir -p /tmp/holder
JOBMANAGER_DATA_DIR=/tmp/holder JOBMANAGER_PORT=47897 /app/JobManager.Server \
  >/out/port-holder.log 2>&1 &
holder=$!
for _ in $(seq 1 30); do
  curl -sf http://127.0.0.1:47897/api/info >/dev/null && break
  sleep 1
done
JOBMANAGER_DATA_DIR=/tmp/held JOBMANAGER_PORT=47897 dbus-run-session -- /app/job-manager \
  >/out/start-error-port-held.log 2>&1 &
check_start_error port-held 'Failed to bind to address http://127.0.0.1:47897'
kill "$holder"
wait "$holder" 2>/dev/null || true
wait_until_gone 10 || fail "a server still runs after the start-up error (port-held)"

# A server that ends before it is ready.
JOBMANAGER_SERVER_PATH=/bin/false JOBMANAGER_PORT=47898 dbus-run-session -- /app/job-manager \
  >/out/start-error-server-ended.log 2>&1 &
check_start_error server-ended 'The server ended before it was ready (exit status: 1).'

# A lock of a running instance whose server does not answer.
lock_file="/tmp/JobManager-${USER:-}-47899.lock"
flock "$lock_file" sleep 60 &
locker=$!
sleep 1
JOBMANAGER_PORT=47899 dbus-run-session -- /app/job-manager \
  >/out/start-error-silent-instance.log 2>&1 &
check_start_error silent-instance 'The running instance does not answer.'
kill "$locker" 2>/dev/null || true

# tools/start-dev.ps1 in PowerShell 7. run.ps1 mounts the tools folder at /repo/tools.
dev_script() {
  pwsh -NoProfile -Command "try { & /repo/tools/start-dev.ps1 $* } catch { \$_.Exception.Message; exit 1 }"
}

answer=$(dev_script -DataDir /tmp/dev -Port 47811 2>&1) || true
case "$answer" in
  *"Port 47811 belongs to the real app"*) echo "PASS start-dev.ps1 in pwsh refuses port 47811" ;;
  *) fail "start-dev.ps1 in pwsh accepted port 47811: $answer" ;;
esac
answer=$(dev_script -DataDir "${XDG_DATA_HOME:-$HOME/.local/share}/JobManager/dev" 2>&1) || true
case "$answer" in
  *"This is the real data folder"*) echo "PASS start-dev.ps1 in pwsh refuses the real data folder" ;;
  *) fail "start-dev.ps1 in pwsh accepted the real data folder: $answer" ;;
esac
share=${XDG_DATA_HOME:-$HOME/.local/share}
mkdir -p "$share"
ln -s "$share" /tmp/share-link
answer=$(dev_script -DataDir /tmp/share-link/JobManager/dev 2>&1) || true
case "$answer" in
  *"This is the real data folder"*)
    echo "PASS start-dev.ps1 in pwsh refuses the real data folder behind a symbolic link" ;;
  *) fail "start-dev.ps1 in pwsh accepted the real data folder behind a symbolic link: $answer" ;;
esac
# The script must stop at its own first error, also if the caller asks to go
# on. No try around the call, because a try ends the script by itself.
check_stop() {
  arguments=$1
  first_error=$2
  later_text=$3
  for caller_choice in '' '-ErrorAction SilentlyContinue'; do
    case_name="$arguments, ${caller_choice:-no option}"
    status=0
    answer=$(timeout 60 pwsh -NoProfile -Command "& /repo/tools/start-dev.ps1 \
      $arguments -Port 47893 $caller_choice" 2>&1) || status=$?
    if [ "$status" = 124 ]; then
      fail "start-dev.ps1 in pwsh did not end within 60 seconds ($case_name)"
    elif ! printf '%s' "$answer" | grep -qF "$first_error"; then
      fail "start-dev.ps1 in pwsh did not report '$first_error'" \
        "($case_name): $answer"
    elif printf '%s' "$answer" | grep -qF -e "$later_text" -e 'Dev instance:'
    then
      fail "start-dev.ps1 in pwsh went on after an error ($case_name): $answer"
    else
      echo "PASS start-dev.ps1 in pwsh stops at its first error ($case_name)"
    fi
  done
}
echo 'not a program' >/tmp/not-a-program
check_stop '-DataDir nodrive:/dev -ExePath /bin/true' \
  'Cannot find drive' 'No part of'
check_stop '-DataDir /tmp/dev-start -ExePath /tmp/not-a-program' \
  'Permission denied' 'Dev instance:'
start_and_read='$env:JOBMANAGER_PORT = "caller"
$env:JOBMANAGER_UI_URL = "caller-ui"
Remove-Item Env:JOBMANAGER_DATA_DIR
& /repo/tools/start-dev.ps1 -DataDir /tmp/dev-caller -Port 47896 `
  -UiUrl http://localhost:5173 -ExePath /bin/true | Out-Null
$port = $env:JOBMANAGER_PORT
$ui = $env:JOBMANAGER_UI_URL
"port=$port data=$env:JOBMANAGER_DATA_DIR ui=$ui."'
answer=$(pwsh -NoProfile -Command "$start_and_read" 2>&1) || true
case "$answer" in
  "port=caller data= ui=caller-ui.")
    echo "PASS start-dev.ps1 in pwsh gives the caller its own variables back" ;;
  *) fail "start-dev.ps1 in pwsh changed the variables of the caller: $answer" ;;
esac
answer=$(dev_script -DataDir /tmp/dev 2>&1) || true
case "$answer" in
  *"/repo/tools/../shell/target/debug/job-manager. Build it first."*)
    echo "PASS start-dev.ps1 in pwsh looks for the Linux executable" ;;
  *) fail "start-dev.ps1 in pwsh looked for another executable: $answer" ;;
esac
mkdir -p /tmp/start-folder /tmp/current-folder
answer=$(cd /tmp/start-folder && pwsh -NoProfile -Command \
  "Set-Location /tmp/current-folder; & /repo/tools/start-dev.ps1 -DataDir relative-data -Port 47896 -ExePath /bin/true" 2>&1) || true
case "$answer" in
  *"data=/tmp/current-folder/relative-data"*)
    echo "PASS start-dev.ps1 in pwsh puts a relative data folder in the current location" ;;
  *) fail "start-dev.ps1 in pwsh put a relative data folder elsewhere: $answer" ;;
esac

# The app of this check gets its own D-Bus session, as start_app does through dbus-run-session.
eval "$(dbus-launch --sh-syntax)"
dev_script -DataDir /tmp/devdata -Port 47895 -ExePath /app/job-manager >/out/dev-instance.log 2>&1 || true
dev_pid=$(sed -n 's/^Dev instance: pid=\([0-9]*\) running=True.*/\1/p' /out/dev-instance.log)
info=""
for _ in $(seq 1 60); do
  info=$(curl -sf http://127.0.0.1:47895/api/info) && break
  sleep 1
done
if [ -n "$dev_pid" ] && printf '%s' "$info" | grep -qF '"databasePath":"/tmp/devdata/jobs.db"'; then
  echo "PASS start-dev.ps1 in pwsh starts an instance on its port and data folder: $info"
else
  fail "start-dev.ps1 in pwsh: pid '$dev_pid', info '$info'. Read output/dev-instance.log."
fi
# The instance is an orphan of this script, so after its end it can stay as a zombie (state Z).
alive() {
  state=$(cut -d' ' -f3 "/proc/$1/stat" 2>/dev/null) && [ "$state" != Z ]
}
if [ -n "$dev_pid" ]; then
  kill "$dev_pid"
  for _ in $(seq 1 15); do
    alive "$dev_pid" || break
    sleep 1
  done
  if alive "$dev_pid" || ! wait_until_gone 10; then
    fail "the development instance still runs 15 seconds after SIGTERM"
  else
    echo "PASS the development instance ends on SIGTERM"
  fi
fi

mkdir -p /tmp/fresh-home
env -u JOBMANAGER_DATA_DIR -u XDG_DATA_HOME HOME=/tmp/fresh-home JOBMANAGER_PORT=47894 \
  dbus-run-session -- /app/job-manager >/out/app-fresh-home.log 2>&1 &
info=""
for _ in $(seq 1 60); do
  info=$(curl -sf http://127.0.0.1:47894/api/info) && break
  sleep 1
done
if printf '%s' "$info" | grep -qF '"databasePath":"/tmp/fresh-home/.local/share/JobManager/jobs.db"'; then
  echo "PASS an account without ~/.local/share keeps its data in its home folder"
else
  fail "an account without ~/.local/share put its data elsewhere: '$info'"
fi
pid=$(shell_pid) && kill "$pid"
wait_until_gone 15 || fail "the instance of the fresh account did not end on SIGTERM"

if [ "$failures" -gt 0 ]; then
  echo "Failed checks: $failures." >&2
  exit 1
fi
