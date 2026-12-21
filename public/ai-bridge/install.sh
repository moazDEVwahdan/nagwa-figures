#!/usr/bin/env bash
# Figure Studio AI: installs what is missing (Node, Claude CLI), logs you in to Claude, starts the local bridge.
# Mac / Linux:  curl -fsSL https://moazdevwahdan.github.io/nagwa-figures/ai-bridge/install.sh | bash
set -u
SITE="${FIGURE_STUDIO_SITE:-https://moazdevwahdan.github.io/nagwa-figures}"
HOME_DIR="$HOME/.figure-studio"
mkdir -p "$HOME_DIR"
export PATH="$HOME/.local/bin:$HOME/.claude/local:$HOME_DIR/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
say() { printf '\n== %s\n' "$*"; }

# 1. Node 18+
need_node=1
if command -v node >/dev/null 2>&1; then
  major=$(node -v | sed 's/^v//; s/\..*//')
  [ "${major:-0}" -ge 18 ] && need_node=0
fi
if [ "$need_node" = 1 ]; then
  say "Installing Node.js (private copy in $HOME_DIR/node)"
  os=$(uname -s | tr A-Z a-z); arch=$(uname -m)
  case "$arch" in x86_64) arch=x64;; arm64|aarch64) arch=arm64;; esac
  ver="v22.11.0"
  url="https://nodejs.org/dist/$ver/node-$ver-$os-$arch.tar.gz"
  rm -rf "$HOME_DIR/node"; mkdir -p "$HOME_DIR/node"
  if ! curl -fsSL "$url" | tar -xz -C "$HOME_DIR/node" --strip-components=1; then
    echo "Could not download Node.js. Install it from https://nodejs.org and run this line again."; exit 1
  fi
fi

# 2. Claude CLI
if ! command -v claude >/dev/null 2>&1; then
  say "Installing the Claude CLI"
  curl -fsSL https://claude.ai/install.sh | bash || { echo "Claude CLI install failed. See https://docs.claude.com/en/docs/claude-code/setup"; exit 1; }
  export PATH="$HOME/.local/bin:$PATH"
  command -v claude >/dev/null 2>&1 || { echo "Claude CLI installed but not found. Close this window, open a new one and run the line again."; exit 1; }
fi

# 3. Log in (opens your browser). Reads from the keyboard even though this script is piped.
if ! claude auth status --json 2>/dev/null | grep -q '"loggedIn": *true'; then
  say "Log in to your Claude account (a browser window will open)"
  claude auth login < /dev/tty || { echo "Login did not finish. Run the line again."; exit 1; }
fi

# 4. Fetch the newest bridge and run it
say "Starting the Figure Studio AI bridge"
curl -fsSL "$SITE/ai-bridge/studio-bridge.mjs" -o "$HOME_DIR/studio-bridge.mjs" || { echo "Could not download the bridge from $SITE"; exit 1; }
exec node "$HOME_DIR/studio-bridge.mjs"
