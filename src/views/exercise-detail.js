import { escapeHtml } from '../ui.js';

function linkHtml(url, label) {
  if (!url) return '';
  return `<p><a class="text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a></p>`;
}

export function renderVideo(video, online, exerciseName) {
  const parts = [];
  if (!online) {
    parts.push('<p class="muted">当前没有网络，视频需要联网后播放；按上面的要点练习</p>');
    parts.push(linkHtml(video.searchUrl, '在 B 站搜索这个动作'));
    return parts.join('');
  }
  if (video.embedUrl) {
    // 不在打开动作详情时自动加载 iframe，必须由用户点击“加载视频”才联网。
    parts.push(`<div class="video-placeholder">
      <p class="muted">视频不会自动加载；点下面的按钮才会联网播放。</p>
      <button type="button" class="btn btn-block" data-load-video>加载视频</button>
    </div>`);
    if (video.externalUrl) {
      parts.push(linkHtml(video.externalUrl, '去 B 站看'));
    }
  } else if (video.externalUrl) {
    parts.push(linkHtml(video.externalUrl, '去 B 站看'));
  } else {
    parts.push('<p class="muted">暂时没有可用视频，请按要点练习</p>');
  }
  if (video.searchUrl) {
    parts.push(linkHtml(video.searchUrl, '在 B 站搜索这个动作'));
  }
  return parts.join('');
}

export function buildVideoFrame(embedUrl, exerciseName) {
  return `<div class="video-frame">
      <iframe src="${escapeHtml(embedUrl)}" title="${escapeHtml(exerciseName)} 视频" loading="lazy" allowfullscreen referrerpolicy="no-referrer"></iframe>
    </div>`;
}

export function mountVideoPlaceholder(root, { embedUrl, exerciseName } = {}) {
  if (!root || !embedUrl) return;
  root.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-load-video]');
    if (!button) return;
    const holder = button.closest?.('.video-placeholder');
    if (!holder || holder.querySelector('iframe')) return;
    holder.innerHTML = buildVideoFrame(embedUrl, exerciseName);
  });
}

function renderExtra(exercise) {
  const parts = [];
  const alternatives = Array.isArray(exercise.alternatives)
    ? exercise.alternatives
    : (exercise.alternatives ? [exercise.alternatives] : []);
  if (alternatives.length > 0) {
    parts.push(`<h3>替代动作</h3><ul class="steps">${alternatives
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('')}</ul>`);
  } else if (exercise.alternative) {
    parts.push(`<h3>替代动作</h3><p>${escapeHtml(exercise.alternative)}</p>`);
  }
  for (const [key, label] of [['notes', '注意事项'], ['caution', '注意事项']]) {
    if (exercise[key]) parts.push(`<h3>${label}</h3><p>${escapeHtml(exercise[key])}</p>`);
  }
  return parts.join('');
}

export function openExerciseDetail(app, exerciseId) {
  const plan = app.data?.plan ?? {};
  const exercise = plan.exercises?.[exerciseId];
  if (!exercise) {
    app.showSheet({
      title: '动作详情',
      content: '<p>找不到这个动作。</p>',
    });
    return;
  }
  const video = app.data?.videos?.[exerciseId] ?? {};
  const exerciseName = exercise.name ?? '动作';
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const cues = Array.isArray(exercise.cues)
    ? exercise.cues
    : [exercise.cues].filter(Boolean);
  const cueList = cues.length > 0
    ? `<ul class="steps">${cues.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
    : '<p class="muted">暂时没有动作要点。</p>';

  app.showSheet({
    title: exercise.name ?? '动作详情',
    content: `
      <div class="exercise-detail">
        <h3>要点</h3>
        ${cueList}
        ${renderExtra(exercise)}
        <section class="exercise-media">
          <h3>视频</h3>
          ${renderVideo(video, online, exerciseName)}
          <p class="muted">视频来自外部公开链接，打开时才联网。</p>
        </section>
      </div>`,
    onMount(body) {
      mountVideoPlaceholder(body, { embedUrl: video.embedUrl, exerciseName });
    },
  });
}
