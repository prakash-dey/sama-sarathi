#!/bin/sh
# Fake whisper-cli: checks the WAV argument (-f) exists, remembers its path, prints a transcript.
while [ $# -gt 0 ]; do
  case "$1" in
    -f) wav="$2"; shift ;;
    -l) lang="$2"; shift ;;
  esac
  shift
done
[ -f "$wav" ] || exit 3
echo "$wav" > "$0.wav"
echo "$lang" > "$0.lang"
echo " namaste saarthi"
