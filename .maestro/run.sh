#!/usr/bin/env bash
# Runs every flow on the connected device and checks the files that the app exports.
set -uo pipefail

export MAESTRO_CLI_NO_ANALYTICS=true MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
export MAESTRO_DRIVER_STARTUP_TIMEOUT=180000

flows=$(cd "$(dirname "$0")" && pwd)
mkdir -p results && cd results || exit 1
failed=()

adb root && adb wait-for-device
# In Spanish, as on the owner's phone: the numeric keyboard follows the language.
adb shell "setprop persist.sys.locale es-ES; setprop sys.boot_completed 0; stop; start"
timeout 180 adb shell 'until [ "$(getprop sys.boot_completed)" = 1 ]; do sleep 1; done' || exit 1
adb shell getprop persist.sys.locale
adb install -r ../app-release.apk || exit 1
adb logcat -c

for flow in "$flows"/*.yaml; do
  name=$(basename "$flow" .yaml)
  # Android removes the old task about a second after the clear. That kills an app
  # that starts in the meantime, as it can with the clearState option of Maestro.
  adb shell pm clear "$APP_ID" && sleep 3
  maestro test --env APP_ID="$APP_ID" --debug-output "debug/$name" "$flow" || failed+=("$name")
  adb exec-out screencap -p > "$name-end.png"
  # The app keeps only its newest export.
  if [[ $name == export-* ]]; then
    adb pull "/data/data/$APP_ID/cache/exportaciones/." "$name/" || failed+=("$name: no file")
  fi
done

adb logcat -d > logcat.txt
python3 "$flows/check_exports.py" . || failed+=("exported files")

if ((${#failed[@]})); then
  printf 'FAILED: %s\n' "${failed[@]}"
  exit 1
fi
