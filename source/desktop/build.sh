#!/bin/bash
# Run after the Android build, which prepares the game files.
# Usage: EL=<dir with electron zips, nm/ico.mjs and rcs/rcodesign> OUT=<output dir> ./build.sh
set -e; W=$(cd "$(dirname "$0")"; pwd); mkdir -p "$OUT"; rm -rf "$W/game"; cp -r "$W/../android/assets" "$W/game"; cd "$EL"
app() { mkdir -p "$1/app"; cp -r $W/main.js $W/package.json $W/icon.png $W/game "$1/app/"; rm -f "$1/default_app.asar"; }
win() { rm -rf w; mkdir -p "w/Dune Breakers"; unzip -qo win32-x64.zip -d "w/Dune Breakers"; app "w/Dune Breakers/resources"; mv "w/Dune Breakers/electron.exe" "w/Dune Breakers/Dune Breakers.exe"; node nm/ico.mjs "w/Dune Breakers/Dune Breakers.exe" $W/icon.ico; find "w/Dune Breakers/locales" -name '*.pak' ! -name en-US.pak -delete; rm -f $OUT/Dune-Breakers-Windows.zip; (cd w; zip -qr $OUT/Dune-Breakers-Windows.zip "Dune Breakers"); }
lin() { rm -rf l; mkdir -p l/Dune-Breakers; unzip -qo linux-x64.zip -d l/Dune-Breakers; app l/Dune-Breakers/resources; mv l/Dune-Breakers/electron l/Dune-Breakers/dune-breakers; find l/Dune-Breakers/locales -name '*.pak' ! -name en-US.pak -delete; tar czf $OUT/Dune-Breakers-Linux.tar.gz -C l Dune-Breakers; }
mac() { rm -rf m$1; mkdir m$1; unzip -qo darwin-$1.zip -d m$1; mv m$1/Electron.app "m$1/Dune Breakers.app"; local C="m$1/Dune Breakers.app/Contents"; app "$C/Resources"; cp $W/icon.icns "$C/Resources/electron.icns"
  python3 -c "import plistlib,sys;f=sys.argv[1];p=plistlib.load(open(f,'rb'));p.update(CFBundleName='Dune Breakers',CFBundleDisplayName='Dune Breakers',CFBundleIdentifier='com.dunebreakers.game',CFBundleShortVersionString='1.2.0',CFBundleVersion='3');p.pop('ElectronAsarIntegrity',None);plistlib.dump(p,open(f,'wb'))" "$C/Info.plist"
  rcs/rcodesign sign "m$1/Dune Breakers.app" > m$1/log 2>&1; rm -f $OUT/Dune-Breakers-Mac-$2.zip; (cd m$1; zip -qry $OUT/Dune-Breakers-Mac-$2.zip "Dune Breakers.app"); }
P=(); win & P+=($!); lin & P+=($!); mac arm64 Apple-Silicon & P+=($!); mac x64 Intel & P+=($!); for p in "${P[@]}"; do wait $p; done
