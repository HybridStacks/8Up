// Snapgrid pipeline smoke test wrapper
// Runs the smoke test with NODE_OPTIONS=--conditions=react-server so that
// the 'import "server-only"' modules resolve to the no-op default export
// instead of throwing.

process.env.NODE_OPTIONS = '--conditions=react-server';

const { execSync } = require('child_process');
execSync('npx tsx scripts/smoke.ts', { stdio: 'inherit' });