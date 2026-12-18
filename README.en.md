# Snow Letter

[简体中文](README.md) · English · [繁體中文・日本語・한국어](docs/start.md)

Make an interactive Christmas letter to open on Christmas Eve or Christmas morning. Break the wax seal, watch the words turn to snow, explore a photo album on the tree and open a gift delivered by sleigh. Play it on a phone, laptop or living-room projector.

**[Open Studio · International (Cloudflare)](https://snow-letter-studio-51n.pages.dev/)** | **[Mainland China (Tencent Cloud)](https://snow-letter.slblog.online/)** | [Lite](https://snow-letter.slblog.online/lite/)

Both regions offer the full editor. To resume a draft, use the same browser and site where you started it.

Use the music button to preview the Snow Letter soundtrack in either editor. The standalone site and exported gifts loop the song when the letter opens. Playback pauses in standby, in a hidden tab or while a gift plays sound, then resumes where it stopped. The song is bundled for offline playback.

| The album | The tree |
| --- | --- |
| ![A portrait in the stars](docs/gestures/album.webp) | ![A tree decorated with memories](docs/gestures/tree.webp) |

## Make a gift

1. Open Studio above or unzip an offline build and open `index.html`. Choose the editor language in the top bar and the recipient's language above the preview. The two settings are independent.
2. Write the letter, replace the example album and add gifts. Gifts can include a photo, animated image, MP4, MP3 or note. To import a Live Photo, select a matching JPEG or HEIC and MOV together. Use the full editor for built-in HEIC decoding. Check video compatibility on the playback device.
3. Export a ZIP. In the full editor, select camera gestures if desired. The recipient unzips the gift and opens `index.html` in desktop Chrome. Even gesture-enabled gifts work offline with no server. Allow camera access when prompted. If the browser blocks local files from using the camera, try localhost or HTTPS.
4. For a surprise, open the scene you want, hide hints with the eye button, then choose **Blackout standby**. Tap or press Space to resume. Standby stops rendering and releases the camera. Stop recording before entering standby.

Drafts stay in the browser. The exported files are unencrypted. Share them privately. Sample photos and gesture illustrations were generated with AI. Uploaded media is never committed by the editor.

## Gestures

In Distance mode, pause with both hands close together at chest height and spread them apart to advance. In the album this toggles zoom. Raise your left hand up and out to go back, or your right to go forward. Lower it before repeating. Sweep both hands down together from above the shoulders to return to the tree. At close range, guide the light onto the wax seal, snowflake, star or bow for a second. [See the four illustrated gestures](README.md#动作与效果).

## Build from source

Run these commands at the repository root with Node.js 26 and npm 11.

```sh
npm ci
npm test
npm run preview
```

- [Standalone](http://127.0.0.1:4173/) reads a separate story file and needs a static server. Use `?lang=en`, `?lang=zh-CN`, `?lang=zh-TW`, `?lang=ja` or `?lang=ko` for the demo. For a private site, copy `examples/winter` to `apps/standalone/content` and edit the copy. The build publishes every file in that folder.
- [Studio](http://127.0.0.1:4174/) embeds the shared player at build time. `npm run build` creates the site, full Studio and Lite Studio ZIPs under `releases/`. Lite omits gesture models and the HEIC decoder.
- [Player](packages/player/) is the only implementation of playback, camera gestures and recording. [Examples](examples/) contains shared media and localized copy. Only untouched template text changes when switching languages.
- `npm run check:browser` runs the offline Chrome tests with a temporary profile and a simulated camera. Set `CHROME` to your browser executable outside macOS.

## License

Original code is covered by [MPL-2.0](LICENSE). When distributing builds, retain the notices and give recipients access to the corresponding source of the covered files, including your changes. For forks, update the source links in [NOTICE](NOTICE) and the HTML templates. Users retain their rights to personal letters and media. Third-party components retain their own licenses.

## Host Studio on its own domain

See the [Nginx configuration and deployment guide](deploy/studio/README.md). Serve the full editor at `/` and Lite at `/lite/`. Exported gifts still open offline.
