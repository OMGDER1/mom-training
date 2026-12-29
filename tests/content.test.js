import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url)));
const foods = read('foods.json');
const videos = read('videos.json');
const plan = read('plan-data.json');

test('食物库至少 100 种，字段完整且 id/name 唯一', () => {
  assert.ok(foods.length >= 100);
  const ids = new Set();
  const names = new Set();
  for (const food of foods) {
    assert.equal(typeof food.id, 'string');
    assert.equal(typeof food.name, 'string');
    assert.ok(food.name.length > 0);
    assert.ok(food.kcalPer100g > 0);
    assert.ok(food.proteinPer100g >= 0);
    assert.ok(Array.isArray(food.aliases));
    assert.ok(Array.isArray(food.portions));
    assert.ok(food.portions.length > 0);
    for (const portion of food.portions) {
      assert.ok(portion.label);
      assert.ok(portion.grams > 0);
    }
    assert.ok(!ids.has(food.id));
    assert.ok(!names.has(food.name));
    ids.add(food.id);
    names.add(food.name);
  }
});

test('常见食物类别都有覆盖，食物名保留中文', () => {
  const names = foods.map((food) => food.name).join('|');
  for (const keyword of ['米饭', '鸡蛋', '鸡胸', '豆腐', '牛奶', '西兰花', '苹果', '香蕉', '杏仁', '番茄炒蛋', '清蒸鱼']) {
    assert.ok(names.includes(keyword), `缺少 ${keyword}`);
  }
});

test('每个动作都有可打开的视频或外部页面，外加 B 站精确搜索', () => {
  for (const id of Object.keys(plan.exercises)) {
    const item = videos[id];
    assert.ok(item, `缺少 ${id} 的视频数据`);
    assert.ok(item.searchUrl.startsWith('https://search.bilibili.com/all?keyword='));
    assert.ok(
      (typeof item.embedUrl === 'string' && item.embedUrl.startsWith('https://'))
      || (typeof item.externalUrl === 'string' && item.externalUrl.startsWith('https://')),
      `${id} 既没有 embedUrl 也没有 externalUrl`,
    );
  }
});
