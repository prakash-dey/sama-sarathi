#!/bin/sh
# Fake Piper: records its arguments next to itself, swallows stdin and writes 0.1 s of a
# 440 Hz sine as raw 16-bit little-endian PCM at 22050 Hz.
echo "$@" > "$0.args"
cat > "$0.stdin"
exec python3 -c '
import math, struct, sys
sys.stdout.buffer.write(b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * n / 22050))) for n in range(2205)))
'
