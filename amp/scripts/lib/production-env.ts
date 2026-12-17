// Imported first by scripts/build-prerender.ts: React picks its build by
// NODE_ENV when first loaded, and Vite sets it to production partway through
// its build. Set before anything loads React, so every React module the
// prerender loads is the same build.
process.env.NODE_ENV = "production";
