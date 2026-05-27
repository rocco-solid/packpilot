@echo off
cd /d "%~dp0"
node_modules\.bin\tsx.cmd script\build.ts
