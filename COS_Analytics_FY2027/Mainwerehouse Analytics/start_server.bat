@echo off
cd /d "%~dp0"
echo COS Analytics FY 2027
 echo Abre no navegador: http://localhost:8000
python -m http.server 8000
pause
