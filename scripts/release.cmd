@echo off
rem Chay scripts/release.sh bang Git Bash tu PowerShell hoac CMD (lenh "bash" tren Windows thuong la WSL, khong dung duoc).
rem   .\scripts\release.cmd --minor --deploy root@IP_VPS
rem   .\scripts\release.cmd --dry-run
rem Tham so giong release.sh (xem: .\scripts\release.cmd --help).
setlocal
set "GITBASH="
if exist "%ProgramFiles%\Git\bin\bash.exe" set "GITBASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined GITBASH if exist "%ProgramFiles(x86)%\Git\bin\bash.exe" set "GITBASH=%ProgramFiles(x86)%\Git\bin\bash.exe"
if not defined GITBASH if exist "%LocalAppData%\Programs\Git\bin\bash.exe" set "GITBASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not defined GITBASH (
  echo Khong tim thay Git Bash. Cai Git for Windows: https://git-scm.com/download/win
  exit /b 1
)
"%GITBASH%" "%~dp0release.sh" %*
exit /b %ERRORLEVEL%
