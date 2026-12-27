#!/usr/bin/env bash
# Builds Ninewell.apk with the tools of Android Studio, without Gradle: bash android/build.sh
set -euo pipefail
cd "$(dirname "$0")"
SDK="$(cygpath -m "$LOCALAPPDATA")/Android/Sdk"; T="$SDK/build-tools/36.1.0"; LIB="$SDK/platforms/android-36.1/android.jar"; JBR="C:/Program Files/Android/Android Studio/jbr/bin"
rm -rf out; mkdir -p out/classes out/gen
"$T/aapt2" compile --dir res -o out/res.zip
"$T/aapt2" link -o out/raw.apk -I "$LIB" --manifest AndroidManifest.xml --java out/gen out/res.zip
"$JBR/javac" -nowarn -encoding UTF-8 --release 11 -cp "$LIB" -d out/classes $(find src out/gen -name '*.java')
"$JBR/jar" cf out/classes.jar -C out/classes .
"$JBR/java" -cp "$T/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$LIB" --output out out/classes.jar
"$JBR/jar" uf out/raw.apk -C out classes.dex
"$T/zipalign" -f 4 out/raw.apk out/aligned.apk
# The same key must sign each new version, or the phone refuses the update. Keep ninewell.keystore.
[ -f ninewell.keystore ] || "$JBR/keytool" -genkeypair -keystore ninewell.keystore -storepass android -alias ninewell -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Ninewell"
"$JBR/java" -jar "$T/lib/apksigner.jar" sign --ks ninewell.keystore --ks-pass pass:android --out ../Ninewell.apk out/aligned.apk
"$JBR/java" -jar "$T/lib/apksigner.jar" verify --print-certs ../Ninewell.apk | head -1
rm -rf out ../Ninewell.apk.idsig; ls -l ../Ninewell.apk
