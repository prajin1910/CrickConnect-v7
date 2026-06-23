#!/bin/bash
set -e

# Ensure MongoDB data directory exists
mkdir -p /home/runner/workspace/data/db

# Start MongoDB if not already running
if ! pgrep -x "mongod" > /dev/null; then
  echo "Starting MongoDB..."
  mongod --dbpath /home/runner/workspace/data/db --port 27017 --fork --logpath /tmp/mongod.log --bind_ip 127.0.0.1
  sleep 2
  echo "MongoDB started."
else
  echo "MongoDB already running."
fi

# Run both backend and frontend concurrently
exec npx concurrently \
  --names "API,WEB" \
  --prefix-colors "green,blue" \
  "PORT=3001 node server.js" \
  "vite --host 0.0.0.0 --port 5000"
