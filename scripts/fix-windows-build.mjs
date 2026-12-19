import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Recursively flattens files inside a Windows `__next.*` static-export segment directory
 * (`out/auth/login/__next.auth/login/__PAGE__.txt` -> `out/auth/login/__next.auth.login.__PAGE__.txt`)
 * and removes empty directories bottom-up.
 *
 * @param {string} targetParentDir
 * @param {string} currentDir
 * @param {string[]} prefixSegments
 */
function flattenNextSegmentDirectory(targetParentDir, currentDir, prefixSegments) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const childPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      flattenNextSegmentDirectory(targetParentDir, childPath, [...prefixSegments, entry.name]);
    } else if (entry.isFile()) {
      const flattenedFilename = [...prefixSegments, entry.name].join('.');
      const targetFilePath = path.join(targetParentDir, flattenedFilename);
      console.log(`Fixing Windows build bug: Moving ${childPath} to ${targetFilePath}`);
      if (fs.existsSync(targetFilePath)) {
        fs.rmSync(targetFilePath, { force: true });
      }
      fs.renameSync(childPath, targetFilePath);
    }
  }

  if (fs.readdirSync(currentDir).length === 0) {
    fs.rmdirSync(currentDir);
  }
}

/** @param {string} dir */
export function fixWindowsBuild(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('__next.')) {
        flattenNextSegmentDirectory(dir, fullPath, [entry.name]);
        continue;
      }
      fixWindowsBuild(fullPath);
    }
  }
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const outDir = path.join(process.cwd(), 'out');
  if (fs.existsSync(outDir)) {
    console.log('Running Windows build fix on out directory...');
    fixWindowsBuild(outDir);
    console.log('Build fix complete.');
  }
}
