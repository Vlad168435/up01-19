@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where py.exe >nul 2>nul
if errorlevel 1 goto try_python
py -3 -c "import sys, tkinter; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto try_python
py -3 main.py
goto finished

:try_python
where python.exe >nul 2>nul
if errorlevel 1 goto missing_python
python -c "import sys, tkinter; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if errorlevel 1 goto missing_python
python main.py

:finished
set "APP_EXIT=%ERRORLEVEL%"
if "%APP_EXIT%"=="0" exit /b 0
echo The application could not start or closed with an error.
pause >nul
exit /b %APP_EXIT%

:missing_python
echo Python 3.10 or later with Tkinter is required. Install Python and run start.cmd again.
pause >nul
exit /b 1
