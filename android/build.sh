#!/bin/sh
# Makes the Android app: KEY=foldr.jks KEY_PASS=... sh android/build.sh foldr.apk
# Needs Node.js, Java, and on Ubuntu: apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# An update must be signed with the same KEY. With another key the phone refuses it, and removing the old app erases the records.
set -eu
cd "$(dirname "$0")"; out=$(realpath -m "$OLDPWD/$1"); case $1 in /*) out=$1;; esac
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
n=$(git rev-list --count HEAD)
VERSION=1.$n node ../phone/build.js "$T/assets/app"; rm "$T/assets/app/sw.js" "$T/assets/app/manifest.webmanifest"
mkdir "$T/classes"; javac -nowarn --release 8 -cp "$SDK" -d "$T/classes" src/app/foldr/shop/Main.java
dalvik-exchange --dex --min-sdk-version=24 --output="$T/classes.dex" "$T/classes"
aapt package -f -0 arsc -M AndroidManifest.xml -S res -A "$T/assets" -I "$SDK" -F "$T/a.apk" --min-sdk-version 24 --target-sdk-version 34 --version-code "$n" --version-name "1.$n"
(cd "$T" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$T/a.apk" "$T/b.apk"
apksigner sign --ks "$KEY" --ks-pass env:KEY_PASS --min-sdk-version 24 --out "$out" "$T/b.apk"
rm -f "$out.idsig"; apksigner verify --min-sdk-version 24 "$out"; echo "$out version 1.$n"
