# 制作工坊独立站点 / Standalone Studio hosting

只发布工坊编辑器和公开示例，无需服务器端 Node.js、数据库或博客发布任务。默认虚拟主机为 `snow-letter.slblog.online`。根路径是完整版，`/lite/` 是轻量版，`/licenses.txt` 和 `/README.txt` 提供许可与说明。此配置不发布私人独立站点内容、用户导出的礼物或录像。

## 安装和更新

1. 在本机准备干净的 Git 工作区，执行 `npm ci`。用 SSH 别名连接已信任的 Linux 主机。发布脚本需要 Bash、Node、gzip、tar 和 SSH。服务器需要 Bash、GNU coreutils、gzip、tar、Nginx（含 gzip_static）及安装目录所需的非交互 sudo 权限。
2. 在仓库根目录执行 `bash deploy/studio/publish.sh SSH_ALIAS`。完整版复用 Cloudflare Pages 的首页和按需加载资源。脚本上传压缩页面、静态资源、说明与许可。只更新完整版可用 `bash deploy/studio/publish.sh SSH_ALIAS --keep-lite`，此时从当前版本复用轻量版并校验原有文件。远端依次解压、核对 SHA-256、写入 `/var/www/snow-letter/releases/<commit>`，最后原子切换 `/var/www/snow-letter/current`。请勿并发发布。同版本内容冲突时校验会失败。
3. 初次部署时检查服务器上没有同名站点。按实际域名调整 [nginx.conf](nginx.conf)，安装至 `/etc/nginx/sites-available/snow-letter`，在 `sites-enabled` 下建立同名链接。先运行 `sudo nginx -t`，通过后运行 `sudo systemctl reload nginx`。更新静态文件不需要重载 Nginx。
4. 解析生效前可在服务器用 `curl -I -H 'Host: snow-letter.slblog.online' http://127.0.0.1/` 和 `/lite/` 验证 HTTP。将 DNS 指向源站。确认 HTTP 可从公网访问后，使用现有证书管理流程为该域名签发证书并启用 HTTPS 跳转。模板只用于首次安装，不要覆盖已启用 TLS 的站点配置。旧站升级时仅将模板的 `location /static/` 段合并到 HTTPS 虚拟主机，给带内容哈希的文件开启长期缓存。
5. 发布后检查两个入口、解压后的 HTML 哈希、许可文件和离线导出。正式编辑请使用 HTTPS，HTTP 与 HTTPS 的浏览器草稿相互独立。摄像头在解压后的成品里启用，编辑器无需相机权限。

## 回滚

读取发布日志中的上一个版本目录，确认该目录存在并校验文件。以下命令在服务器执行，将 `VERSION` 替换为已验证的旧版本目录名。

```sh
cd /var/www/snow-letter
test -s releases/VERSION/index.html && test -s releases/VERSION/lite/index.html &&
  sudo ln -s "$PWD/releases/VERSION" .rollback &&
  sudo mv -Tf .rollback current
```

## English

Build and deploy the editor independently of the blog. Start from a clean checkout and run `npm ci`, then `bash deploy/studio/publish.sh SSH_ALIAS`. Use a trusted SSH host with noninteractive sudo for release installation. The full editor uses the same build as Pages. Pass `--keep-lite` after the SSH alias to retain the live Lite build. The script checks both HTML files, hashed static assets and documentation before switching the current symlink. It never uploads the standalone site's private content.

Install the Nginx HTTP template once with your hostname. Check the configuration with `nginx -t` before reloading. Point DNS to the server and enable TLS through your certificate manager before sharing the URL. Keep the server's TLS configuration on future updates. Test both `/` and `/lite/`. Roll back by switching the symlink to a verified earlier release.

## Cloudflare Pages 完整版

[打开 Pages 工坊](https://snow-letter-studio-51n.pages.dev/)。这个项目使用 Direct Upload。推送 GitHub 后需另行发布。它和腾讯云上的工坊地址不同，浏览器保存的草稿不会跨域同步。

1. 在仓库根目录执行 `npm ci` 和 `npm run build:pages`。构建会对照完整离线版校验播放器、音乐和手势模型。
2. 将 `releases/snow-letter-pages.zip` 解压到空目录。进入 Pages 项目，创建生产部署，选择 **folder** 上传解压出的文件夹。确保 `index.html`、`_headers` 和 `static/` 直接位于所选目录下。整个 ZIP 超过控制台的单文件限制，请按文件夹上传。
3. 首次打开后验证信封预览、音乐、普通导出与手势导出。检查解压后的礼物断网可拆信。仅在需要时下载字体、配乐、HEIF 解码器和手势资源。编辑器在本地打包，制作时请保持联网。

需要断网制作时，请使用 `npm run build` 生成的独立工坊 ZIP。不要将包含私人作品的目录、整个仓库或整个 `releases/` 上传到 Pages。

### Cloudflare Pages in English

Build with `npm ci` and `npm run build:pages`. Extract `releases/snow-letter-pages.zip` to an empty directory. In the Direct Upload project, upload that directory with `index.html` at its root. Git pushes do not trigger deployment. The online editor downloads packaged assets on demand. Exported gifts work offline. Drafts stay in the browser under the origin where they were created.
