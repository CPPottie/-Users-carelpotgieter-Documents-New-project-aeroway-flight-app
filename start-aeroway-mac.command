#!/bin/zsh
cd "$(dirname "$0")"

APP_URL="http://127.0.0.1:5174"

if ! command -v node >/dev/null 2>&1; then
  echo "AeroWay needs Node.js before it can start."
  echo

  if command -v brew >/dev/null 2>&1; then
    echo "Homebrew was found. Installing Node.js now..."
    brew install node
  else
    echo "Opening the official Node.js download page."
    echo "Please install the LTS version, then double-click this AeroWay launcher again."
    open "https://nodejs.org/en/download"
  fi

  if ! command -v node >/dev/null 2>&1; then
    echo
    echo "Node.js is still not available yet."
    echo "After installing Node.js, double-click this launcher again."
    read "?Press Enter to close."
    exit 1
  fi
fi

echo "Starting AeroWay..."
HOST=0.0.0.0 PORT=5174 node server.js &
SERVER_PID=$!

sleep 2
open "$APP_URL"

echo
echo "AeroWay is running at $APP_URL"
echo "Keep this window open while using the app."
echo "Press Control+C to stop AeroWay."

wait "$SERVER_PID"
