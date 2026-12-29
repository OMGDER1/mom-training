import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = (relativePath) => readFileSync(path.join(ROOT, relativePath), 'utf8');

function listFiles(relativeDir) {
  const dir = path.join(ROOT, relativeDir);
  return readdirSync(dir).flatMap((name) => {
    const relativePath = path.join(relativeDir, name);
    const absolutePath = path.join(ROOT, relativePath);
    if (statSync(absolutePath).isDirectory()) return listFiles(relativePath);
    return [relativePath.split(path.sep).join('/')];
  });
}

function pngSize(relativePath) {
  const buffer = readFileSync(path.join(ROOT, relativePath));
  assert.equal(buffer.subarray(1, 4).toString('ascii'), 'PNG', `${relativePath} must be PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('manifest 可安装且使用相对路径', () => {
  const manifest = JSON.parse(readText('manifest.webmanifest'));
  assert.equal(manifest.name, '妈妈训练');
  assert.equal(manifest.short_name, '妈妈训练');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.src === './icons/icon-192.png' && icon.type === 'image/png'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.src === './icons/icon-512.png' && icon.type === 'image/png'));
});

test('图标是正确尺寸的本地 PNG', () => {
  assert.deepEqual(pngSize('icons/apple-touch-icon.png'), { width: 180, height: 180 });
  assert.deepEqual(pngSize('icons/icon-192.png'), { width: 192, height: 192 });
  assert.deepEqual(pngSize('icons/icon-512.png'), { width: 512, height: 512 });
});

test('index.html 引用 manifest 与 iOS 图标', () => {
  const html = readText('index.html');
  for (const needle of [
    'rel="manifest"',
    'href="./manifest.webmanifest"',
    'rel="apple-touch-icon"',
    'href="./icons/apple-touch-icon.png"',
    'name="apple-mobile-web-app-capable"',
    'name="mobile-web-app-capable"',
    'name="apple-mobile-web-app-title"',
  ]) {
    assert.ok(html.includes(needle), `index.html missing ${needle}`);
  }
});

test('Service Worker 预缓存完整 app shell 和静态数据', () => {
  const sw = readText('sw.js');
  const assets = [
    'index.html',
    'styles.css',
    'manifest.webmanifest',
    ...listFiles('data').filter((file) => file.endsWith('.json')),
    ...listFiles('src').filter((file) => file.endsWith('.js')),
    'icons/apple-touch-icon.png',
    'icons/icon-192.png',
    'icons/icon-512.png',
  ];
  for (const asset of assets) {
    assert.ok(sw.includes(asset), `sw.js missing ${asset}`);
  }
  assert.match(readText('src/main.js'), /serviceWorker\.register/);
});
