@echo off
rem Cai AI-CV len VPS tu PowerShell hoac CMD (chay deploy/remote-install.sh bang Git Bash; lenh "bash" tren Windows thuong la WSL, khong dung duoc).
rem   .\scripts\install-vps.cmd deploy@IP_VPS
rem   .\scripts\install-vps.cmd deploy@IP_VPS --dry-run
rem Tham so giong remote-install.sh (xem: .\scripts\install-vps.cmd --help).
setlocal
set "GITBASH="
if exist "%ProgramFiles%\Git\bin\bash.exe" set "GITBASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined GITBASH if exist "%ProgramFiles(x86)%\Git\bin\bash.exe" set "GITBASH=%ProgramFiles(x86)%\Git\bin\bash.exe"
if not defined GITBASH if exist "%LocalAppData%\Programs\Git\bin\bash.exe" set "GITBASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not defined GITBASH (
  echo Khong tim thay Git Bash. Cai Git for Windows: https://git-scm.com/download/win
  exit /b 1
)
rem Duong dan dang C:/.../deploy/remote-install.sh (dau gach xuoi) de dirname trong script hoat dong
for %%I in ("%~dp0..") do set "ROOT=%%~fI"
set "SCRIPT=%ROOT:\=/%/deploy/remote-install.sh"
"%GITBASH%" "%SCRIPT%" %*
exit /b %ERRORLEVEL%
