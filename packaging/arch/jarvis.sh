#!/bin/sh
# jarvis           open him
# jarvis --listen  make him listen (bind this to a key)
# jarvis --stop    stop everything he is doing
exec /opt/jarvis/jarvis "$@"
