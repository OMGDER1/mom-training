import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = (file) => readFileSync(path.join(ROOT, file), 'utf8');
const trackedFiles = () => execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean);

test('公开的静态计划不包含用户记录字段', () => {
  const plan = JSON.parse(readText('data/plan-data.json'));
  for (const key of [
    'settings', 'activeSession', 'sessions', 'checkins', 'foodLogs',
    'walks', 'weights', 'waists', 'bpLogs', 'customFoods', 'lastBackupAt',
  ]) {
    assert.equal(Object.hasOwn(plan, key), false, `plan-data.json 不应包含 ${key}`);
  }
});

test('仓库不包含备份或额外的 JSON 个人记录', () => {
  const files = trackedFiles();
  assert.equal(
    files.some((file) => /(^|\/)(mom-training-backup-|妈妈训练备份-).*\.json$|(^|\/)backups\//.test(file)),
    false,
    '备份文件不能进入公开仓库',
  );
  assert.deepEqual(
    files.filter((file) => file.endsWith('.json')).sort(),
    ['data/foods.json', 'data/plan-data.json', 'data/videos.json', 'package.json'].sort(),
  );
});

test('.gitignore 忽略英文和中文命名的备份文件及备份目录', () => {
  const ignored = readText('.gitignore').split(/\r?\n/).map((line) => line.trim());
  for (const pattern of ['mom-training-backup-*.json', '妈妈训练备份-*.json', 'backups/']) {
    assert.ok(ignored.includes(pattern), `.gitignore 应包含 ${pattern}`);
  }
});

test('git 实际忽略中英文命名的备份文件', () => {
  for (const name of ['mom-training-backup-2026-12-29.json', '妈妈训练备份-2026-12-29.json']) {
    assert.doesNotThrow(
      () => execFileSync('git', ['check-ignore', '-q', name], { cwd: ROOT }),
      `${name} 应被 .gitignore 忽略`,
    );
  }
});

test('页面和源码不加载外部脚本/字体/统计，也不上传数据', () => {
  const html = readText('index.html');
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:\/\//i);
  assert.doesNotMatch(html, /<link[^>]+href=["']https?:\/\//i);
  const sources = trackedFiles().filter((file) => file.startsWith('src/') || file === 'index.html' || file === 'styles.css');
  for (const file of sources) {
    assert.doesNotMatch(readText(file), /https?:\/\//i, `${file} 不应包含外部地址`);
  }
  const fetchUsers = trackedFiles().filter((file) => file.startsWith('src/') && /fetch\s*\(/.test(readText(file)));
  assert.deepEqual(fetchUsers, ['src/main.js']);
});

test('README 说明安装、备份和 GitHub Pages', () => {
  const readme = readText('README.md');
  for (const word of ['主屏幕', '备份', 'GitHub Pages']) {
    assert.ok(readme.includes(word), `README 缺少 ${word}`);
  }
});
