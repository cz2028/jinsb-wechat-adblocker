# 微信去广告 · jinsb 自定义源

由 `FuckWeChatAdBlocker.dylib`（v1.1.8-5）逐条逆向并改写成的 jinsb 脚本 tweak：jinsb 不加载 dylib，而是在微信 (com.tencent.xin) 进程内用 JavaScript 运行 `tweak.js`，通过 `hook()` / `always()` 替换 Objective-C 方法。原 dylib 的联网授权校验没有移植。

## 在 jinsb 里添加

1. jinsb → **Sources** 标签页 → 添加地址：

   `https://raw.githubusercontent.com/cz2028/jinsb-wechat-adblocker/main/public/repo.json`

   如果 raw.githubusercontent.com 访问不了，换 jsDelivr 镜像：

   `https://cdn.jsdelivr.net/gh/cz2028/jinsb-wechat-adblocker@main/public/repo.json`

2. **Apps** 标签页 → 选微信 → 注入「微信去广告 (WeChat Ad Blocker)」。
3. 需要微调时在 tweak 设置里开关模块。

## 仓库结构

| 路径 | 说明 |
| --- | --- |
| `source.json` | source 名称/描述 |
| `tweaks/WeChatAdBlocker/package.json` | tweak 元数据、8 个开关 |
| `tweaks/WeChatAdBlocker/tweak.js` | 全部逻辑（带中文注释） |
| `tools/make_source.py` | 构建脚本（来自 34306/jinsb，GPL-3.0） |
| `.github/workflows/build.yml` | 推送到 main 后自动构建 `public/` |
| `public/` | 构建产物：`repo.json`、`packages/com.abox.wechatadblocker-1.1.8.json`（由 Actions 生成，改源码不要改这里） |

## 设置项

| key | 默认 | 作用 |
| --- | --- | --- |
| `bridge` | 开 | JS 桥接层：JSEvent、JSFunctionDef（禁 getAdIdInfo/adDataReport/openADCanvas/handleAdAction/writeLog）、WAJSInvoker、WCJSInvoker、WXSearchJSLogicImpl、WebAPIBridge、LocalJSLogicBase 搜索结果清洗 |
| `brand` | 开 | 朋友圈品牌时刻：BrandTLFlutterViewController / MagicAd 系列 / BrandAdDataParser / WCAdSearchH5Info |
| `adstore` | 开 | 广告数据缓存、统计与 XML 解析（常量替换的大头） |
| `finder` | 开 | 视频号广告：WCFinderDataItem（内联原 dylib 新增的 isAd）、WCFinderFeedContentVM 等 |
| `splash` | 开 | 开屏广告 |
| `stealth` | 开 | 绕过越狱 / 调试 / Hook 检测 |
| `webdebug` | 开 | 启用 WebView 调试功能 |
| `url` | 关 | 拦截广告 URL（+[NSURL URLWithString:] 命中则改成 /t）。触发极频繁、jinsb 每次进 JS 约 1 ms，默认关闭 |

## 移植对照

- 147 处常量替换 → `always(cls, sel, 0|1)`
- 35 处带逻辑的 hook → `hook(...)` 回调（含广告文本判定 ADTools、JS 桥接拦截、SearchGuide / getSearchData 搜索结果清洗、视频号广告判定、品牌时刻等）
- 2 处 `class_addMethod`（+JSFunctionDef isDisallowedFunction:、-WCFinderDataItem isAd）→ 逻辑内联进调用方
- 11 处原样转发（orig(...) 透传）无需移植；原 SWTools / abox.plus 授权校验逻辑丢弃

## 本地重新构建

```
python tools/make_source.py . -o public
```

## 限制

- jinsb 的 hook 只在目标 App 主线程进入 JS，非主线程调用会走原方法；always 全线程生效。
- 未在真机 jinsb 上验证过，实际效果随微信版本可能变化；类/方法不存在时 jinsb 记日志跳过该条。
