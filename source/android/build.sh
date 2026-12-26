#!/bin/bash
# Also needs DUNE_DB, DUNE_KEY, DUNE_PROJECT and FIREBASE: see ../game/pack.py
# Usage: R8=<r8.jar> BT=<build-tools dir> JAR=<android.jar> THREE=<three.min.js> FONTS=<dir with woff2 files> ./build.sh
set -e; cd "$(dirname "$0")"; G=../game; O=$(mktemp -d)
rm -rf assets; python3 $G/pack.py app assets
$BT/aapt2 compile --dir res -o $O/res.zip
$BT/aapt2 link -o $O/u.apk -I "$JAR" --manifest AndroidManifest.xml -A assets $O/res.zip
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d $O/c $(find src -name '*.java') 2>&1 | grep -v -e warning -e JAVA_TOOL || true
java -cp "$R8" com.android.tools.r8.D8 --release --min-api 24 --lib "$JAR" --output $O $(find $O/c -name '*.class')
(cd $O && zip -qj u.apk classes.dex); $BT/zipalign -f 4 $O/u.apk $O/a.apk
[ -f key.jks ] || keytool -genkeypair -keystore key.jks -storepass ${KEYPASS:?} -alias k -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Dune Breakers" 2>/dev/null
$BT/apksigner sign --ks key.jks --ks-pass pass:${KEYPASS:?} --out Dune-Breakers.apk $O/a.apk; rm -f Dune-Breakers.apk.idsig
