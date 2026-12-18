# 制作工坊独立站点 / Standalone Studio hosting

只发布工坊编辑器和公开示例，无需服务器端 Node.js、数据库或博客发布任务。默认虚拟主机为 `snow-letter.slblog.online`。根路径是完整版，`/lite/` 是轻量版，`/licenses.txt` 和 `/README.txt` 提供许可与说明。此配置不发布私人独立站点内容、用户导出的礼物或录像。

## 安装和更新

1. 在本机准备干净的 Git 工作区，执行 `npm ci`。用 SSH 别名连接已信任的 Linux 主机。发布脚本需要 Bash、Node、gzip、tar 和 SSH。服务器需要 Bash、GNU coreutils、gzip、tar、Nginx（含 gzip_static）及安装目录所需的非交互 sudo 权限。
2. 在仓库根目录执行 `bash deploy/studio/publish.sh SSH_ALIAS`。脚本只上传两份 HTML 的 gzip 文件、说明与许可。远端依次解压、核对 SHA-256、写入 `/var/www/snow-letter/releases/<commit>`，最后原子切换 `/var/www/snow-letter/current`。请勿并发发布。同版本内容冲突时校验会失败。
3. 初次部署时检查服务器上没有同名站点。按实际域名调整 [nginx.conf](nginx.conf)，安装至 `/etc/nginx/sites-available/snow-letter`，在 `sites-enabled` 下建立同名链接。先运行 `sudo nginx -t`，通过后运行 `sudo systemctl reload nginx`。更新静态文件不需要重载 Nginx。
4. 解析生效前可在服务器用 `curl -I -H 'Host: snow-letter.slblog.online' http://127.0.0.1/` 和 `/lite/` 验证 HTTP。将 DNS 指向源站。确认 HTTP 可从公网访问后，使用现有证书管理流程为该域名签发证书并启用 HTTPS 跳转。模板只用于首次安装，不要覆盖已启用 TLS 的站点配置。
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

Build and deploy the editor independently of the blog. Start from a clean checkout and run `npm ci`, then `bash deploy/studio/publish.sh SSH_ALIAS`. Use a trusted SSH host with noninteractive sudo for release installation. The script checks both HTML files and the documentation before switching the current symlink. It never uploads the standalone site's private content.

Install the Nginx HTTP template once with your hostname. Check the configuration with `nginx -t` before reloading. Point DNS to the server and enable TLS through your certificate manager before sharing the URL. Keep the server's TLS configuration on future updates. Test both `/` and `/lite/`. Roll back by switching the symlink to a verified earlier release.
