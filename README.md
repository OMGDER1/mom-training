# 妈妈训练

一个安装在 iPhone 主屏幕上的 8 周训练、打卡和饮食记录应用。它是纯静态 PWA：不需要账号，没有后端，个人记录只保存在当前设备的浏览器存储里。

## 功能

- 8 周 A/B/C 力量课、快走、休息、居家核心和拉伸
- 动作要点与在线视频
- 每组重量/次数记录、休息计时、每日打卡
- 饮食热量与蛋白质记录（常见食物 + 自定义食物）
- 历史日历、体重/腰围/血压、备份导出与导入
- 不做 AI 拍照识别，也不向任何第三方上传记录

## 本地运行

需要 Node.js 24 用来运行测试。

```powershell
npm test
python -m http.server 8080
```

打开 `http://localhost:8080`。没有 Python 时，用任意静态文件服务器指向仓库根目录即可。

## 安装到 iPhone 主屏幕

1. 用 iPhone 的 **Safari** 打开部署后的 HTTPS 地址。
2. 点分享按钮，选择「添加到主屏幕」，再点「添加」。
3. 从主屏幕上的「妈妈训练」图标打开。Safari 与主屏幕应用的数据存储是分开的，第一次使用请直接在主屏幕应用里补填开始日期和身体情况。
4. 在微信内打开不能安装；请点右上角用 Safari 打开。

## 数据与备份

- 数据只在本机浏览器存储中；清除网站数据、删除主屏幕图标或换手机都可能丢失。
- 记录页可以导出 JSON 文件或复制文本备份。导入会**整体替换**当前数据，导入前先导出当前数据。
- 备份是明文文件，包含训练、饮食和身体记录，请自己保存，不要发到群聊或提交到仓库。
- 主屏幕图标和 Safari 页面不是同一份数据；这是本应用的已知行为。

## 部署到 GitHub Pages

1. 在 GitHub 新建公开仓库（建议名 `mom-training`）。先在本地关联远程仓库并推送 `main`：`git remote add origin <你的仓库地址>`，`git push -u origin main`。
   - 如果实现还在分支上，先合并进 `main`（`git switch main` 后 `git merge feat/mom-training`），再推送 `main`。
   - 也可以不合并：直接把实现分支推送到远程（`git push -u origin feat/mom-training`），只是下面 Pages 的分支要相应选成 `feat/mom-training`。
2. 仓库 **Settings** → **Pages** → **Build and deployment**：Source 选 **Deploy from a branch**，分支选 `main`（或上面选择的分支），目录选 `/(root)`，保存。
3. 等待 Pages 构建完成，访问 `https://<GitHub 用户名>.github.io/mom-training/`。
4. 该仓库是公开的：不要提交任何个人备份、训练日志或带个人信息的配置。`.gitignore` 已忽略 `mom-training-backup-*.json`、`妈妈训练备份-*.json` 和 `backups/`。
5. 静态资源更新后同步修改 `sw.js` 的 `CACHE_NAME` 版本号，避免手机继续读旧缓存。

## 图标

图标由 `scripts/generate-icons.py` 生成，需要 Python 3 和 Pillow。重新生成后运行 `npm test` 检查尺寸。

## 隐私说明

- 静态计划、食物库和视频链接本身不含个人资料。
- 训练、饮食、体重、腰围、血压和打卡记录只保存在当前设备的 `localStorage`。
- 页面不加载第三方脚本、字体、统计或广告；只有你主动点击“加载视频”或外部链接时，才会加载外部视频页面。
- AI 拍照识别没有实现；页面只给出手动估算的提示。

## 说明

视频链接和食物库已包含在当前版本中；如发现链接失效，请按视频数据中的搜索关键词自行查找替代视频，不要改训练计划。
