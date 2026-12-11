#!/bin/sh
# exec so the process that gets killed is the sleeper itself (no orphan holding the pipe open).
echo $$ > "$0.pid"
exec sleep 30
