@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"
set "EXIT_CODE=0"

echo.
echo ==> AlmaEsami Cloudflare one-click deploy
echo.

call :ensure_node
if errorlevel 1 (
  set "EXIT_CODE=1"
  goto :finish
)

call :ensure_env_file
if errorlevel 1 (
  set "EXIT_CODE=1"
  goto :finish
)

echo.
echo ==> Installing npm dependencies (includes Wrangler)
call npm install
if errorlevel 1 (
  set "EXIT_CODE=1"
  goto :finish
)

call :ensure_cloudflare_login
if errorlevel 1 (
  set "EXIT_CODE=1"
  goto :finish
)

echo.
echo ==> Preparing KV namespace and uploading secrets from .env
call node scripts\deploy-setup.js --prepare
if errorlevel 1 (
  set "EXIT_CODE=1"
  goto :finish
)

echo.
echo ==> Deploying Worker to Cloudflare
set "DEPLOY_LOG=%TEMP%\almaesami-deploy.log"
call npx wrangler deploy > "%DEPLOY_LOG%" 2>&1
set "DEPLOY_EXIT=%ERRORLEVEL%"
type "%DEPLOY_LOG%"
if not "%DEPLOY_EXIT%"=="0" (
  set "EXIT_CODE=%DEPLOY_EXIT%"
  goto :finish
)

set "DEPLOYED_WORKER_URL="
for /f "usebackq tokens=* delims=" %%u in (`findstr /R "https://.*\.workers\.dev" "%DEPLOY_LOG%"`) do (
  set "line=%%u"
  set "line=!line: =!"
  for /f "tokens=* delims= " %%x in ("!line!") do set "DEPLOYED_WORKER_URL=%%x"
)

echo.
echo ==> Registering Telegram webhook
call node scripts\deploy-setup.js --register-webhook
if errorlevel 1 (
  set "EXIT_CODE=1"
  goto :finish
)

del "%DEPLOY_LOG%" >nul 2>&1

echo.
echo All done. Try /start in Telegram to confirm the bot responds.
goto :finish

:ensure_node
where node >nul 2>&1
if not errorlevel 1 goto :node_ok

echo Node.js was not found. Attempting install with winget...
where winget >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 18+ from https://nodejs.org/ and run deploy.bat again.
  exit /b 1
)

winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
if errorlevel 1 (
  echo Install Node.js 18+ from https://nodejs.org/ and run deploy.bat again.
  exit /b 1
)

echo Restart this script after Node.js installation finishes.
exit /b 1

:node_ok
for /f "delims=" %%v in ('node -p "process.versions.node"') do set "NODE_VERSION=%%v"
echo Using Node !NODE_VERSION!
where npm >nul 2>&1
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js from https://nodejs.org/
  exit /b 1
)
exit /b 0

:ensure_env_file
if exist ".env" exit /b 0
if exist ".dev.vars" exit /b 0

if exist "..\almaesami-exam-free-checker\.env" (
  echo.
  echo ==> Copying credentials from ..\almaesami-exam-free-checker\.env
  copy /Y "..\almaesami-exam-free-checker\.env" ".env" >nul
  exit /b 0
)

if not exist ".dev.vars.example" (
  echo Missing .dev.vars.example
  exit /b 1
)

echo.
echo ==> Creating .env from .dev.vars.example
copy /Y ".dev.vars.example" ".env" >nul
echo.
echo Created .env - edit it with your credentials, then run deploy.bat again.
exit /b 1

:ensure_cloudflare_login
echo.
echo ==> Checking Cloudflare authentication
call npx wrangler whoami >nul 2>&1
if not errorlevel 1 (
  call npx wrangler whoami
  exit /b 0
)

echo.
echo You need to log in to Cloudflare once.
echo Wrangler will open your browser for OAuth login.
echo.
call npx wrangler login
if errorlevel 1 exit /b 1
call npx wrangler whoami
exit /b 0

:finish
if not "%EXIT_CODE%"=="0" (
  echo.
  echo Deploy failed with exit code %EXIT_CODE%.
)
echo.
pause
exit /b %EXIT_CODE%
