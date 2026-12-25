import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Shared backend code lives in ../src during the migration (the existing
  // Drizzle repositories are reused as-is), so Turbopack's root must be the
  // repository root for those cross-directory imports to resolve.
  turbopack: { root: path.resolve(process.cwd(), '..') },
  // pg must stay external (native-ish driver) instead of being bundled.
  serverExternalPackages: ['pg'],
};

export default nextConfig;
