// DYYYLite —— huami1314/DYYY（抖音 UI tweak，MIT）的 jinsb 脚本移植版
// 原项目：https://github.com/huami1314/DYYY （Theos/Logos，适配抖音 41.2.0，版本 3.0.2）
// 目标 App：抖音 com.ss.iphone.ugc.Aweme，以及抖音 Lite com.ss.iphone.ugc.aweme.lite
//          （DYYY.plist 里两个 bundle id 都挂了，jinsb 一个 tweak 只能填一个 app，这里填的是 Aweme）
//
// 原 DYYY 有 268 个 %hook、466 个 hook 方法，另外还有：抖音设置页里的 DYYY 设置界面、下载/保存管理器
// （DYYYManager）、长按面板（DYYYLongPressPanel）、悬浮按钮、ABTest 远程配置注入、一大堆改 frame/颜色/
// 透明度的 UI hook。jinsb 的脚本运行时只有 hook() / always() / filter() / cls()，不能新建类、不能传 block、
// 不能自己画设置界面，所以这里只移植了能用它们表达的“开关型”hook：
//   1) 去广告、去更新提示、去青少年模式弹窗（让对象建不出来 / 返回 nil / NO）
//   2) 隐藏一大票 UI 数据入口（返回 nil / NO / @"" / @[] / @{}，或让 void 方法什么都不做）
//   3) 评论区具体时间、直播间真实人数、评论弹幕常显、投屏 VPN 检测绕过、禁止自动进直播间、详情页自动播放
// 没移植的清单见 README。所有开关的 key 和 DYYY 的 NSUserDefaults key 同名（DYYYNoAds → DYYYNoAds），方便对照。

// ============================ 1. always()：把方法换成返回常量 ============================
// 这些方法在原 DYYY 里都是 `if (DYYYGetBool(@"KEY")) return 常量; return %orig;` 的形状。
// jinsb 的 always() 正是“把方法换成返回常量的函数”：全线程生效、没有脚本开销；开关用 turn() 控制，
// 关掉开关方法就恢复原实现。0 = NO / nil / 空操作，1 = YES（只对返回 BOOL 的方法有效）。
const alwaysTable = [
  // ---- 去广告（DYYYNoAds）----
  ['+TTAdSplashModel', 'alloc', 0, 'DYYYNoAds'],                              // 开屏广告模型不让创建实例
  ['AWEOriginalAdModel', 'init', 0, 'DYYYNoAds'],
  ['AWEOriginalAdModel', 'initWithDictionary:error:', 0, 'DYYYNoAds'],
  ['AWEAwesomeSplashFeedCellOldAccessoryView', 'ddExtraView', 0, 'DYYYNoAds'], // 开屏视频广告挂件

  // ---- 屏蔽版本更新（DYYYNoUpdates）----
  ['AWEVersionUpdateManager', 'workflow', 0, 'DYYYNoUpdates'],
  ['AWEVersionUpdateManager', 'badgeModule', 0, 'DYYYNoUpdates'],

  // ---- 屏蔽青少年模式弹窗（DYYYHideTeenMode）----
  ['AWETeenModeAlertView', 'show', 0, 'DYYYHideTeenMode'],
  ['AWETeenModeSimpleAlertView', 'show', 0, 'DYYYHideTeenMode'],

  // ---- 详情页 / 主页作品自动播放（原 DYYY 直接改成 YES，这里给它一个开关）----
  ['AWEAwemeDetailTableViewController', 'hasIphoneAutoPlaySwitch', 1, 'autoplay'],
  ['AWEAwemeDetailContainerPlayControlConfig', 'enableUserProfilePostAutoPlay', 1, 'autoplay'],
  ['AWEFeedIPhoneAutoPlayManager', 'isAutoPlayOpen', 1, 'autoplay'],
  ['AWEFeedModuleService', 'getFeedIphoneAutoPlayState', 1, 'autoplay'],

  // ---- 关闭不可见水印（原 DYYY 无条件返回 NO）----
  ['AWEHPChannelInvisibleWaterMarkModel', 'isEnter', 0, 'watermark'],
  ['AWEHPChannelInvisibleWaterMarkModel', 'isAppear', 0, 'watermark'],

  // ---- 隐藏幸运猫横幅（原 DYYY 无条件返回 nil）----
  ['AWELuckyCatBannerView', 'init', 0, 'luckycat'],
  ['AWELuckyCatBannerView', 'initWithFrame:', 0, 'luckycat'],

  // ---- 绕过投屏的 VPN 检测（DYYYDisableCastVPNCheck）----
  ['+BDByteCastUtils', 'netVPNStatus', 0, 'DYYYDisableCastVPNCheck'],
  ['BDByteCastNetUtilities', 'getVPNStatus', 0, 'DYYYDisableCastVPNCheck'],
  ['BDByteCastMonitorManager', 'netVPNStatus', 0, 'DYYYDisableCastVPNCheck'],
  ['BDByteCastEnvInfo', 'isVPNActive', 0, 'DYYYDisableCastVPNCheck'],
  ['BDByteScreenCastContext', 'isVPNActive', 0, 'DYYYDisableCastVPNCheck'],

  // ---- 禁止自动进入直播间（DYYYDisableAutoEnterLive）----
  ['AWELiveGuideElement', 'enableAutoEnterRoom', 0, 'DYYYDisableAutoEnterLive'],
  ['AWELiveGuideElement', 'enableNewAutoEnter', 0, 'DYYYDisableAutoEnterLive'],

  // ---- 隐藏热点 / 热榜（DYYYHideHotspot）----
  ['AWEAwemeModel', 'hotSpotRawData', 0, 'DYYYHideHotspot'],
  ['AWEAwemeModel', 'hotSpotListModel', 0, 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'disableDisplay', 1, 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'disableDisplayInner', 1, 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'tipSchema', 0, 'DYYYHideHotspot'],

  // ---- 隐藏视频底部标签 / 锚点（DYYYHideFeedAnchorContainer）----
  ['AWEAwemeModel', 'anchorInfo', 0, 'DYYYHideFeedAnchorContainer'],
  ['AWEAwemeModel', 'localLifeAnchorInfo', 0, 'DYYYHideFeedAnchorContainer'],
  ['AWEAwemeModel', 'nearbyFeedDualAnchorInfo', 0, 'DYYYHideFeedAnchorContainer'],
  ['AWEAwemeModel', 'minorAnchorInfo', 0, 'DYYYHideFeedAnchorContainer'],
  ['AWEAwemeModel', 'commonAnchor', 0, 'DYYYHideFeedAnchorContainer'],

  // ---- 隐藏暂停页“相关推荐词”（DYYYHidePauseVideoRelatedWord）----
  ['AWEFeedPauseRelatedWordComponent', 'updateViewWithModel:', 0, 'DYYYHidePauseVideoRelatedWord'],
  ['AWEFeedPauseRelatedWordComponent', 'pauseContentWithModel:', 0, 'DYYYHidePauseVideoRelatedWord'],
  ['AWEFeedPauseRelatedWordComponent', 'recommendsWords', 0, 'DYYYHidePauseVideoRelatedWord'],
  ['AWEFeedPauseRelatedWordComponent', 'showRelatedRecommendPanelControllerWithSelectedText:', 0, 'DYYYHidePauseVideoRelatedWord'],

  // ---- 隐藏共创信息（DYYYHideGongChuang）----
  ['AWEAwemeModel', 'acceptedCoCreatorsNums', 0, 'DYYYHideGongChuang'],
  ['AWEAwemeModel', 'awe_coCreatorPoster', 0, 'DYYYHideGongChuang'],
  ['AWEAwemeModel', 'awe_coCreatorFromAuthor', 0, 'DYYYHideGongChuang'],

  // ---- 隐藏汽水音乐入口（DYYYHideQuqishuiting）----
  ['AWEAwemeModel', 'relatedMusicAnchor', 0, 'DYYYHideQuqishuiting'],
  ['AWERelatedMusicAnchorModel', 'init', 0, 'DYYYHideQuqishuiting'],
  ['AWERelatedMusicAnchorModel', 'initWithDictionary:error:', 0, 'DYYYHideQuqishuiting'],
  ['AWEMusicExtraModel', 'commentTopBarInfo', 0, 'DYYYHideQuqishuiting'],

  // ---- 隐藏话题贴纸（DYYYHideChallengeStickers）----
  ['AWEInteractionHashtagStickerModel', 'hashtagInfo', 0, 'DYYYHideChallengeStickers'],
  ['AWEInteractionHashtagStickerModel', 'hashtagId', 0, 'DYYYHideChallengeStickers'],
  ['AWEInteractionHashtagStickerModel', 'hashtagName', 0, 'DYYYHideChallengeStickers'],

  // ---- 隐藏底部相关视频（DYYYHideBottomRelated）----
  ['AWEAwemeModel', 'relatedVideoExtra', 0, 'DYYYHideBottomRelated'],
  ['AWEAwemeModel', 'relatedVideo', 0, 'DYYYHideBottomRelated'],

  // ---- 隐藏头像故事环（DYYYHideAvatarRing）----
  ['AWEUserModel', 'storyRing', 0, 'DYYYHideAvatarRing'],

  // ---- 隐藏评论区 POI 入口（DYYYHideCommentViews）----
  ['AWEPOIEntryAnchorView', 'p_addViews', 0, 'DYYYHideCommentViews'],

  // ---- 隐藏发现页搜索入口（DYYYHideInteractionSearch）----
  ['AWEDiscoverFeedEntranceView', 'init', 0, 'DYYYHideInteractionSearch'],

  // ---- 隐藏个人页导航按钮（DYYYHideButton）----
  ['AWEProfileNavigationButton', 'setupUI', 0, 'DYYYHideButton'],

  // ---- 隐藏发布引导（DYYYHidePostView）----
  ['AWEUserProfileUGCTaskCardStyleListCollectionViewCell', 'shouldShowPublishGuide', 0, 'DYYYHidePostView'],

  // ---- 隐藏直播“关注”胶囊（DYYYHideConcernCapsuleView）----
  ['AWELiveSkylightViewModel', 'dataSource', 0, 'DYYYHideConcernCapsuleView'],

  // ---- 隐藏底部互动模板按钮（DYYYHideBottomInteraction）----
  ['AWEPlayInteractionTemplateButton', 'button', 0, 'DYYYHideBottomInteraction'],

  // ---- 隐藏“他的小店”（DYYYHideHisShop）----
  ['AWEAwemeModel', 'ecommerceBelowLabel', 0, 'DYYYHideHisShop'],

  // ---- 隐藏评论区长按搜索锚点（DYYYHideCommentLongPressSearch）----
  ['AWEAwemeModel', 'commonSearchAnchor', 0, 'DYYYHideCommentLongPressSearch'],

  // ---- 隐藏防沉迷提示（DYYYHideAntiAddictedNotice）----
  ['AWEAwemeModel', 'riskInfoModel', 0, 'DYYYHideAntiAddictedNotice'],

  // ---- 隐藏编辑标签（DYYYHideEditTag）----
  ['AWEInteractionEditTagStickerModel', 'editTagInfo', 0, 'DYYYHideEditTag'],

  // ---- 隐藏底部加号按钮（DYYYHidePlusButton）----
  ['+AWENormalModeTabBarGeneralPlusInnerButton', 'buttonWithParams:', 0, 'DYYYHidePlusButton'],

  // ---- 个人页默认进作品页（DYYYDefaultEnterWorks）----
  ['AWEUserTabListModel', 'profileLandingTab', 0, 'DYYYDefaultEnterWorks'],
];

// ============================ 2. 返回空串 / 空数组 / 空字典的（always() 只能返回 0/1/nil，这些用 hook） ============================
// [类名, 选择器, 常量（'' / [] / {}）, 开关 key]
const constHooks = [
  ['AWEAwemeModel', 'templateBarsString', '', 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'hotSpotTipTitleHeader', '', 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'hotSpotTipTitle', '', 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'hotSpotTipTitleFooter', '', 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'hotInfoWord', '', 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'i18NTipTitle', '', 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'extraDictionary', {}, 'DYYYHideHotspot'],
  ['AWEHotSpotListModel', 'relativityExtra', {}, 'DYYYHideHotspot'],
  ['AWEAwemeModel', 'unAcceptedCoCreators', [], 'DYYYHideGongChuang'],
  ['AWECodeGenStoryRingInfoModel', 'storyRingsModelArray', [], 'DYYYHideAvatarRing'],
  ['AWETemplateStaticLabelInfoModel', 'containers', [], 'DYYYHideTemplateLabel'],
];

// ============================ 3. 需要判断的逻辑 ============================

// ---- 搜索广告卡（DYYYNoAds）：+initWithDictionary:error: 创建完再看 commonDynamicPatchModel.is_ad == 1 ----
hook('AWEGeneralSearchModel', 'initWithDictionary:error:', (self, orig, dict, err) => {
  const o = orig();
  if (!o || !pref('DYYYNoAds')) return o;
  try {
    const v = o.valueForKeyPath_('commonDynamicPatchModel.is_ad');
    if (Number(v) === 1) return null;
  } catch (e) {}
  return o;
});

// ---- 信息流广告（DYYYNoAds）：AWEAwemeModel 初始化完，是广告就返回 nil（原 DYYY 的 -contentFilter 里的 shouldFilterAds）----
hook('AWEAwemeModel', 'initWithDictionary:error:', (self, orig, dict, err) => {
  const o = orig();
  if (!o || !pref('DYYYNoAds')) return o;
  let ad = false;
  try { if (o.respondsToSelector_('isAds')) ad = !!o.isAds(); } catch (e) {}
  return ad ? null : o;
});

// ---- 评论区搜索词隐藏（DYYYHideCommentViews 的另一半）：原实现就是直接返回开关值 ----
hook('AWESearchAnchorListModel', 'hideWords', (self, orig) => {
  return !!pref('DYYYHideCommentViews');
});

// ---- 禁用侧边栏滑动手势（DYYYDisableSidebarGesture）：开关打开时直接吞掉手势回调 ----
hook('AWELeftSideBarAddChildTransitionObject', 'handleShowSliderPanGesture:', (self, orig, gr) => {
  if (pref('DYYYDisableSidebarGesture')) return;   // void 方法：不调 orig 就是不执行
  return orig();
});

// ---- 直播间真实人数（DYYYEnableLiveRealCount）：把真实人数同时当两个文本参数传回去 ----
hook('IESLiveUserSeqlistFragment', 'refreshVerticalUserCount:horizontalUserCount:trueValue:', (self, orig, a, b, trueValue) => {
  const v = Number(trueValue);
  if (pref('DYYYEnableLiveRealCount') && v > 0) {
    const s = String(Math.round(v));
    return orig(s, s, v);
  }
  return orig();
});

// ---- 评论具体时间（DYYYCommentExactTime）：时间格式化直接输出时间戳 ----
// 原 DYYY 还有几个 hook（AWERLVirtualLabel / 评论 label 的 setText:、setFrame: 等）负责把“x小时前”替换成时间戳，
// 那些要算 Regex 和 frame，没移植；这里只保留最核心的时间格式化 hook。
hook('+AWEDateTimeFormatter', 'formattedDateForTimestamp:', (self, orig, timestamp) => {
  if (!pref('DYYYCommentExactTime')) return orig();
  const n = Number(timestamp);
  if (!isFinite(n)) return orig();
  return n.toFixed(0) + ' ';
});

// ---- 评论弹幕常显（DYYYCommentShowDanmaku）：置 alpha 为 0 时直接吞掉，不让弹幕被隐藏 ----
for (const cname of ['XIGDanmakuPlayerView', 'DDanmakuPlayerView']) {
  hook(cname, 'setAlpha:', (self, orig, alpha) => {
    if (pref('DYYYCommentShowDanmaku') && Number(alpha) === 0) return;
    return orig();
  });
}

// ============================ 4. 注册与开关 ============================
const turns = [];
for (const [cname, sel, v, key] of alwaysTable) {
  try { turns.push([always(cname, sel, v), key]); } catch (e) { log('always failed: ' + cname + ' ' + sel + ': ' + e); }
}
for (const [cname, sel, val, key] of constHooks) {
  hook(cname, sel, (self, orig) => (pref(key) ? val : orig()));
}

// 跟着 jinsb 的设置开关走：改了开关重新 turn() 一遍；tweak 被关掉时 jinsb 自己会把 always 还原
function apply() {
  for (const [turn, key] of turns) turn(!!pref(key));
}
apply();
onPrefs(apply);

log('DYYYLite loaded');
