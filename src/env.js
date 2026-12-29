export function detectEnv({ userAgent = '', standalone = false, maxTouchPoints = 0 } = {}) {
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  const isWeChat = /MicroMessenger/i.test(userAgent);
  return { isIOS, isWeChat, isStandalone: Boolean(standalone) };
}

export function needsInstallGate(env) {
  return env.isWeChat || (env.isIOS && !env.isStandalone);
}
