#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

step() {
  echo ""
  echo "==> $1"
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    return 1
  fi
}

install_node_linux() {
  step "Node.js not found — installing Node.js 22.x"

  if require_command apt-get; then
    if ! require_command curl; then
      sudo apt-get update
      sudo apt-get install -y curl ca-certificates
    fi

    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
    return
  fi

  if require_command dnf; then
    curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
    sudo dnf install -y nodejs
    return
  fi

  if require_command pacman; then
    sudo pacman -Sy --noconfirm nodejs npm
    return
  fi

  echo "Could not auto-install Node.js on this Linux distribution."
  echo "Install Node.js 18+ manually from https://nodejs.org/ and re-run ./deploy.sh"
  exit 1
}

ensure_node() {
  if require_command node && require_command npm; then
    local version
    version="$(node -p "process.versions.node.split('.')[0]")"
    if [ "$version" -lt 18 ]; then
      echo "Node.js 18+ is required. Found $(node -v)."
      exit 1
    fi
    step "Using Node $(node -v) and npm $(npm -v)"
    return
  fi

  case "$(uname -s)" in
    Linux) install_node_linux ;;
    Darwin)
      if require_command brew; then
        step "Installing Node.js with Homebrew"
        brew install node
      else
        echo "Install Node.js 18+ from https://nodejs.org/ or install Homebrew first."
        exit 1
      fi
      ;;
    *)
      echo "Install Node.js 18+ from https://nodejs.org/ and re-run ./deploy.sh"
      exit 1
      ;;
  esac
}

ensure_env_file() {
  if [ -f "$ROOT/.env" ] || [ -f "$ROOT/.dev.vars" ]; then
    return
  fi

  if [ -f "$ROOT/../almaesami-exam-free-checker/.env" ]; then
    step "Copying credentials from ../almaesami-exam-free-checker/.env"
    cp "$ROOT/../almaesami-exam-free-checker/.env" "$ROOT/.env"
    return
  fi

  step "Creating .env from .dev.vars.example"
  cp "$ROOT/.dev.vars.example" "$ROOT/.env"
  echo ""
  echo "Created .env — edit it with your Telegram and AlmaEsami credentials, then run ./deploy.sh again."
  exit 0
}

ensure_cloudflare_login() {
  step "Checking Cloudflare authentication"
  if npx wrangler whoami >/dev/null 2>&1; then
    npx wrangler whoami
    return
  fi

  echo ""
  echo "You need to log in to Cloudflare once."
  echo "Wrangler will open your browser for OAuth login."
  echo ""
  npx wrangler login
  npx wrangler whoami
}

pause_if_needed() {
  if [ -n "${DEPLOY_NO_PAUSE:-}" ]; then
    return
  fi
  if [ -t 0 ] && [ -t 1 ]; then
    echo ""
    read -r -p "Press Enter to close..." _
  fi
}

main() {
  local exit_code=0

  step "AlmaEsami Cloudflare one-click deploy"

  ensure_node
  ensure_env_file

  step "Installing npm dependencies (includes Wrangler)"
  npm install

  ensure_cloudflare_login

  step "Preparing KV namespace and uploading secrets from .env"
  node scripts/deploy-setup.js --prepare

  step "Deploying Worker to Cloudflare"
  DEPLOY_OUTPUT="$(npx wrangler deploy 2>&1 | tee /dev/stderr)" || exit_code=$?
  if [ "$exit_code" -ne 0 ]; then
    echo ""
    echo "Deploy failed with exit code $exit_code."
    pause_if_needed
    exit "$exit_code"
  fi

  DEPLOYED_WORKER_URL="$(echo "$DEPLOY_OUTPUT" | grep -Eo 'https://[a-zA-Z0-9._-]+\.workers\.dev' | head -n 1 || true)"
  export DEPLOYED_WORKER_URL

  step "Registering Telegram webhook"
  node scripts/deploy-setup.js --register-webhook

  echo ""
  echo "All done. Try /start in Telegram to confirm the bot responds."
  pause_if_needed
}

main "$@"
