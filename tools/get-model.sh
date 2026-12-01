#!/usr/bin/env sh
# Downloads the MediaPipe hand model so gestures work fully offline afterwards.
cd "$(dirname "$0")/.." || exit 1
mkdir -p models
curl -L -o models/hand_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
echo "Saved models/hand_landmarker.task"
