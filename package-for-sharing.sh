#!/bin/zsh
set -e

cd "$(dirname "$0")"

PACKAGE_NAME="aeroway-flight-app.zip"
rm -f "$PACKAGE_NAME"

zip -r "$PACKAGE_NAME" \
  . \
  -x "$PACKAGE_NAME" \
  -x "*.git*" \
  -x "certs/*" \
  -x "aeroway-flight-app*" \
  -x "node_modules/*" \
  -x ".DS_Store"

echo "Created $PACKAGE_NAME"
