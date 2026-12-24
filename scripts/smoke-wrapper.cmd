@echo off
REM --- Snapgrid pipeline smoke test wrapper ---
REM The smoke script imports libs guarded by 'import "server-only"'. Running it
REM outside Next.js resolution picks the throwing default export, so we force
REM the React-server condition which resolves to the no-op module.
set NODE_OPTIONS=--conditions=react-server
tsx scripts\smoke.ts