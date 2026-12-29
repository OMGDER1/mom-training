import test from 'node:test';
import assert from 'node:assert/strict';
import { detectEnv, needsInstallGate } from '../src/env.js';

test('iPhone Safari 普通标签页需要安装引导', () => {
  const env = detectEnv({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    standalone: false, maxTouchPoints: 5,
  });
  assert.equal(env.isIOS, true);
  assert.equal(env.isWeChat, false);
  assert.equal(needsInstallGate(env), true);
});

test('iPhone 主屏幕独立窗口不需要安装引导', () => {
  const env = detectEnv({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    standalone: true, maxTouchPoints: 5,
  });
  assert.equal(env.isStandalone, true);
  assert.equal(needsInstallGate(env), false);
});

test('微信内始终引导去 Safari', () => {
  const env = detectEnv({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 MicroMessenger/8.0.50',
    standalone: false, maxTouchPoints: 5,
  });
  assert.equal(env.isWeChat, true);
  assert.equal(needsInstallGate(env), true);
});

test('iPad 桌面 UA + 触控点识别为 iOS；桌面浏览器可直接用', () => {
  assert.equal(detectEnv({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
    standalone: false, maxTouchPoints: 5,
  }).isIOS, true);
  const desktop = detectEnv({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36',
    standalone: false, maxTouchPoints: 0,
  });
  assert.equal(desktop.isIOS, false);
  assert.equal(needsInstallGate(desktop), false);
});
