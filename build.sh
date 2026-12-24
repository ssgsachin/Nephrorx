#!/bin/sh
# Builds index.html (the stand-alone / home-screen app) from app.html, and sw.js (offline support)
cd "$(dirname "$0")"
{
echo '<!doctype html><html lang="en"><head><meta charset="utf-8">'
echo '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
echo '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
echo '<meta name="apple-mobile-web-app-title" content="NephroRx"><meta name="apple-mobile-web-app-status-bar-style" content="default">'
echo '<meta name="theme-color" content="#8c2f47"><link rel="apple-touch-icon" href="icon-180.png"><link rel="manifest" href="manifest.webmanifest">'
sed -n '1,/<\/style>/p' app.html
echo '</head><body>'
sed -n '/<\/style>/,$p' app.html | tail -n +2
echo '</body></html>'
} > index.html
BUILD=$(cat app.html sw-template.js | cksum | cut -d' ' -f1)
sed "s/__BUILD__/$BUILD/" sw-template.js > sw.js
# version shown in the app (Today screen and Clinic settings): date + short build code
VER="$(date +%d-%m-%Y).$(echo $BUILD | cut -c1-4)"
sed -i "s/__APPVER__/$VER/g" index.html
