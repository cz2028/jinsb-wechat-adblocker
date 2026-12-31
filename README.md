# cz2028 的 jinsb 自定义源

这个仓库里有俩 tweak（jinsb 的源里可以放多个 tweak，导入一次两个都有）：

| tweak | 目标 App | 说明 |
| --- | --- | --- |
| 微信去广告 (WeChat Ad Blocker) | 微信 `com.tencent.xin` | 由 FuckWeChatAdBlocker.dylib v1.1.8-5 逐条逆向移植 |
| DYYY Lite (抖音) | 抖音 `com.ss.iphone.ugc.Aweme` | 由 huami1314/DYYY v3.0.2 精简移植（MIT） |

## 在 jinsb 里添加

1. jinsb → **Sources** 标签页 → 添加地址（优先用 `gh-pages` 分支，根目录就是构建产物）：

   ```
   https://raw.githubusercontent.com/cz2028/jinsb-wechat-adblocker/gh-pages/repo.json
   ```

   raw.githubusercontent.com 访问不了时，换 jsDelivr 镜像（同一个 `gh-pages` 分支）：

   ```
   https://cdn.jsdelivr.net/gh/cz2028/jinsb-wechat-adblocker@gh-pages/repo.json
   https://fastly.jsdelivr.net/gh/cz2028/jinsb-wechat-adblocker@gh-pages/repo.json
   https://gcore.jsdelivr.net/gh/cz2028/jinsb-wechat-adblocker@gh-pages/repo.json
   ```

   备选（`main` 分支的 `public/` 目录，注意 jsDelivr 的 `@main` 有缓存，刚更新完可能还是旧内容）：

   ```
   https://raw.githubusercontent.com/cz2028/jinsb-wechat-adblocker/main/public/repo.json
   https://cdn.jsdelivr.net/gh/cz2028/jinsb-wechat-adblocker@main/public/repo.json
   ```

2. **Apps** 标签页 → 选对应 App → 注入对应 tweak（注入时 App 会被弹到前台，别关 jinsb，等 20 秒左右看结果）。
3. 需要微调时在 tweak 设置里开关模块。

> 同一个地址重复添加会提示 already in the list；更新 tweak 后直接在 Sources 页下拉刷新即可。

## 仓库结构

| 路径 | 说明 |
| --- | --- |
| `source.json` | source 名称/描述 |
| `tweaks/WeChatAdBlocker/package.json` | 微信去广告：tweak 元数据、8 个开关 |
| `tweaks/WeChatAdBlocker/tweak.js` | 微信去广告：全部逻辑（带中文注释） |
| `tweaks/DYYYLite/package.json` | DYYY Lite（抖音）：tweak 元数据、33 个开关 |
| `tweaks/DYYYLite/tweak.js` | DYYY Lite（抖音）：全部逻辑（带中文注释） |
| `tools/make_source.py` | 构建脚本（来自 34306/jinsb，GPL-3.0） |
| `.github/workflows/build.yml` | 推送到 main 后自动构建 `public/`，并同步发布到 `gh-pages` 分支 |
| `public/` | 构建产物：`repo.json`、`packages/*.json`（由 Actions 生成，改源码不要改这里） |
| `gh-pages` 分支 | 构建产物在根目录的镜像（`repo.json`、`packages/*.json`），由 Actions 在每次构建后自动发布 |

## 微信去广告

由 `FuckWeChatAdBlocker.dylib`（v1.1.8-5）逐条逆向并改写成的 jinsb 脚本 tweak：jinsb 不加载 dylib，而是在微信 (com.tencent.xin) 进程内用 JavaScript 运行 `tweak.js`，通过 `hook()` / `always()` 替换 Objective-C 方法。原 dylib 的联网授权校验没有移植。

### 设置项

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

### 移植对照

- 147 处常量替换 → `always(cls, sel, 0|1)`
- 35 处带逻辑的 hook → `hook(...)` 回调（含广告文本判定 ADTools、JS 桥接拦截、SearchGuide / getSearchData 搜索结果清洗、视频号广告判定、品牌时刻等）
- 2 处 `class_addMethod`（+JSFunctionDef isDisallowedFunction:、-WCFinderDataItem isAd）→ 逻辑内联进调用方
- 11 处原样转发（orig(...) 透传）无需移植；原 SWTools / abox.plus 授权校验逻辑丢弃

## DYYY Lite（抖音）说明

原项目 [huami1314/DYYY](https://github.com/huami1314/DYYY)（MIT）是 Theos/Logos 的抖音 UI tweak：`DYYY.xm` 里有 268 个 `%hook`、466 个 hook 方法，另有 `DYYYSettings.xm`（抖音设置页里的 DYYY 设置界面）、`DYYYLongPressPanel.xm`、`DYYYManager.m`（下载/保存）、`DYYYFloatClearButton/FloatSpeedButton`（悬浮按钮）、`DYYYABTestHook.xm`（ABTest 注入）。

jinsb 的 tweak 只能是 JavaScript，运行时只有 `hook()` / `always()` / `filter()` / `cls()`，不能新增类/方法、不能传 block、不能自己构建界面（设置项用 package.json 的 prefs 开关代替）。所以只移植了能用它们表达的「开关型」hook：**62 个 `always()` + 19 个 `hook()`，共 81 处方法**。

- 每个开关的 key 与原 DYYY 的 `NSUserDefaults` key 同名（`DYYYNoAds` 等），方便对照原源码；
- 原 DYYY 有三处无条件生效的 hook，用新 key：`autoplay`（详情页/主页自动播放）、`watermark`（不可见水印）、`luckycat`（幸运猫横幅）；
- 原 DYYY 里所有 `DYYYGetBool` 默认是 NO；这里把「去广告 / 隐藏类」默认设为开，把改变显示/交互的（具体时间、真实人数、弹幕常显、默认进作品页、禁用侧边栏手势）默认设为关，可自行调整。

### 已移植的开关

| key | 默认 | 说明 |
| --- | --- | --- |
| `DYYYNoAds` | 开 | 去广告：开屏 `+TTAdSplashModel alloc`、`AWEOriginalAdModel init*` 返回 nil；`AWEGeneralSearchModel initWithDictionary:error:` 判 `commonDynamicPatchModel.is_ad == 1` 返回 nil；`AWEAwemeModel initWithDictionary:error:` 判 `isAds` 返回 nil；`AWEAwesomeSplashFeedCellOldAccessoryView ddExtraView` 返回 nil |
| `DYYYNoUpdates` | 开 | `AWEVersionUpdateManager workflow / badgeModule` 返回 nil |
| `DYYYHideTeenMode` | 开 | `AWETeenModeAlertView / AWETeenModeSimpleAlertView show` 返回 NO |
| `autoplay` | 开 | 详情页/主页作品自动播放：4 处 BOOL 方法改成 YES（原 DYYY 无条件） |
| `watermark` | 开 | `AWEHPChannelInvisibleWaterMarkModel isEnter/isAppear` 返回 NO |
| `luckycat` | 开 | `AWELuckyCatBannerView init / initWithFrame:` 返回 nil |
| `DYYYDisableCastVPNCheck` | 开 | 投屏 VPN 检测 5 处返回 NO |
| `DYYYDisableAutoEnterLive` | 开 | `AWELiveGuideElement enableAutoEnterRoom / enableNewAutoEnter` 返回 NO |
| `DYYYHideHotspot` | 开 | 隐藏热点/热榜，13 处：`AWEAwemeModel hotSpotRawData / hotSpotListModel` 返回 nil；`AWEHotSpotListModel` 的 `disableDisplay / disableDisplayInner` 返回 YES，`tipSchema` 返回 nil，`hotSpotTipTitleHeader / hotSpotTipTitle / hotSpotTipTitleFooter / hotInfoWord / i18NTipTitle` 返回 `@""`，`extraDictionary / relativityExtra` 返回 `@{}`，`AWEAwemeModel templateBarsString` 返回 `@""` |
| `DYYYHideFeedAnchorContainer` | 开 | `AWEAwemeModel` 5 个 anchor getter 返回 nil |
| `DYYYHidePauseVideoRelatedWord` | 开 | `AWEFeedPauseRelatedWordComponent` 4 个方法置空 |
| `DYYYHideGongChuang` | 开 | 共创信息：`AWEAwemeModel acceptedCoCreatorsNums / awe_coCreatorPoster / awe_coCreatorFromAuthor` 返回 nil，`unAcceptedCoCreators` 返回 `@[]` |
| `DYYYHideQuqishuiting` | 开 | 汽水音乐入口：`relatedMusicAnchor`、`AWERelatedMusicAnchorModel init*`、`AWEMusicExtraModel commentTopBarInfo` 返回 nil |
| `DYYYHideChallengeStickers` | 开 | 话题贴纸 3 个 getter 返回 nil |
| `DYYYHideBottomRelated` | 开 | 底部相关视频 2 个 getter 返回 nil |
| `DYYYHideAvatarRing` | 开 | 头像故事环：`AWEUserModel storyRing` 返回 nil、`AWECodeGenStoryRingInfoModel storyRingsModelArray` 返回 `@[]` |
| `DYYYHideCommentViews` | 开 | `AWEPOIEntryAnchorView p_addViews` 不执行；`AWESearchAnchorListModel hideWords` 返回开关值 |
| `DYYYHideInteractionSearch` | 开 | `AWEDiscoverFeedEntranceView init` 返回 nil |
| `DYYYHideButton` | 开 | `AWEProfileNavigationButton setupUI` 不执行 |
| `DYYYHidePostView` | 开 | `AWEUserProfileUGCTaskCardStyleListCollectionViewCell shouldShowPublishGuide` 返回 NO |
| `DYYYHideConcernCapsuleView` | 开 | `AWELiveSkylightViewModel dataSource` 返回 nil |
| `DYYYHideBottomInteraction` | 开 | `AWEPlayInteractionTemplateButton button` 返回 nil |
| `DYYYHideHisShop` | 开 | `AWEAwemeModel ecommerceBelowLabel` 返回 nil |
| `DYYYHideCommentLongPressSearch` | 开 | `AWEAwemeModel commonSearchAnchor` 返回 nil |
| `DYYYHideAntiAddictedNotice` | 开 | `AWEAwemeModel riskInfoModel` 返回 nil |
| `DYYYHideEditTag` | 开 | `AWEInteractionEditTagStickerModel editTagInfo` 返回 nil |
| `DYYYHideTemplateLabel` | 开 | `AWETemplateStaticLabelInfoModel containers` 返回 `@[]` |
| `DYYYHidePlusButton` | 开 | `+AWENormalModeTabBarGeneralPlusInnerButton buttonWithParams:` 返回 nil |
| `DYYYDefaultEnterWorks` | 关 | `AWEUserTabListModel profileLandingTab` 返回 0 |
| `DYYYDisableSidebarGesture` | 关 | `AWELeftSideBarAddChildTransitionObject handleShowSliderPanGesture:` 不执行 |
| `DYYYEnableLiveRealCount` | 关 | `IESLiveUserSeqlistFragment refreshVerticalUserCount:horizontalUserCount:trueValue:` 把真实人数当文本参数一起传回 |
| `DYYYCommentExactTime` | 关 | `+AWEDateTimeFormatter formattedDateForTimestamp:` 直接返回时间戳字符串（原 DYYY 另有几个 label hook 配合，未移植，可能显示不完整） |
| `DYYYCommentShowDanmaku` | 关 | `XIGDanmakuPlayerView / DDanmakuPlayerView setAlpha:` 在 alpha==0 时不执行 |

### 没移植的部分

- 设置界面：`DYYYSettings.xm`、`DYYYSettingViewController.m`、各弹窗/列表视图（改用 jinsb 的 tweak 设置 prefs 开关）
- 下载 / 保存：`DYYYManager.m`、`DYYYUtils.m`、`CityManager.m`
- 长按面板：`DYYYLongPressPanel.xm`
- 悬浮按钮：`DYYYFloatClearButton.xm`、`DYYYFloatSpeedButton.m`
- ABTest / 远程配置：`DYYYABTestHook.xm`（AWEABTestManager）
- 颜色 / 透明度 / 字号 / 位置 / frame 等要算几何的 hook（`DYYYEnableFullScreen`、`DYYYHideStatusbar`、`DYYYEnableCommentBlur`、`DYYYHideAvatarButton`、`DYYYHideLive*`、`DYYYVideoGesture` 等）
- 滤镜/关键词/低赞/HDR/直播过滤（`AWEAwemeModel contentFilter` 里除 `isAds` 外的其它条件）
- 评论具体时间除 `+AWEDateTimeFormatter` 外的 label hook
- 抖音 Lite（`com.ss.iphone.ugc.aweme.lite`）：jinsb 的 `app` 字段只能填一个 bundle id，要用于 Lite 需自行复制一份把 `app` 改掉

### 验证状态

- `node --check` 通过；模拟 jinsb 运行时的 Node 桩 164 条断言通过（开关默认值、注册数量、去广告三条路径、真实人数、时间戳、弹幕 alpha、`@""`/`@[]`/`@{}` 常量、开关切换）；
- 逐条对照 DYYY 源码校验了 `always`/`hook` 表里的类名、选择器、开关名；
- 未在真机跑过（没有 iOS 环境）。抖音版本不同时类/方法可能不存在，jinsb 会在日志里跳过该条，不影响其它 hook。

## 本地重新构建

```
python tools/make_source.py . -o public
```

## 限制

- jinsb 的 hook 只在目标 App 主线程进入 JS，非主线程调用会走原方法；always 全线程生效。
- 未在真机 jinsb 上验证过，实际效果随 App 版本可能变化；类/方法不存在时 jinsb 记日志跳过该条。
- 部分机型上 jinsb 注入微信本身会失败（日志 `call channel FAILED` / `无法连接到该应用`），这是注入器与微信之间的问题，与 tweak 无关。
