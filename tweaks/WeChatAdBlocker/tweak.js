// 微信去广告 (WeChat Ad Blocker) — jinsb 移植版
// 改写自 FuckWeChatAdBlocker.dylib v1.1.8-5（作者 abox.plus）的 hook 列表与替换实现。
// 运行在微信 (com.tencent.xin) 进程里；原 dylib 的联网授权校验（SWTools / abox.plus）没有移植。
//
// jinsb 的两条限制决定了这里的写法：
//   * always()  —— 把方法换成"直接返回 0/NO/nil 或 1/YES"的常量函数，所有线程都生效、零开销，优先用。
//   * hook()    —— 需要判断的才会用：只在主线程调用时进入脚本，每次约 1 ms，别挂在高频方法上。
//   * 脚本不能给类新增方法（原 dylib 用 class_addMethod 加了 JSFunctionDef isDisallowedFunction: 和
//     WCFinderDataItem isAd），这里把它们的逻辑内联进了调用方。

// ============================ 通用：广告文本判定（原 ADTools） ============================

// isAdWithText: 原来是一串 containsString: + 两个 isEqualToString:
const AD_SUBSTR = ["getadvert", "getAdPreloadData", "_ads_", "/ads_", "advert_group", "advertisement_", "ad_posid", "custom_event_wxAdDelayReport"];
// matchedAdStringInText: 的正则（原实现用 NSRegularExpressionCaseInsensitive）
const AD_REGEX = /advert_group|getadvert|getAdPreloadData|ad_posid|_ads_|\/ads_|advertisement_/i;

function isAdText(s) {
  if (typeof s !== "string" || !s) return false;
  if (s.indexOf("this.__wxLibrary") === 0) return false;          // hasPrefix:
  if (s === "adDataReport" || s === "shouldShowSplashAd") return true;
  for (const w of AD_SUBSTR) if (s.indexOf(w) >= 0) return true;
  return false;
}

// original: processString: —— 把命中的那一小段换成 "orz"
function cleanString(s) {
  if (typeof s !== "string") return s;
  if (s.indexOf("this.__wxLibrary") === 0) return s;
  const m = s.match(AD_REGEX);
  if (!m) return s;
  return s.split(m[0]).join("orz");
}

// original: processObject: —— 字符串洗净、数组逐项、字典逐值，其余原样
function cleanObject(o) {
  if (typeof o === "string") return cleanString(o);
  if (Array.isArray(o)) return o.map(cleanObject);
  if (o && typeof o === "object" && o.__h === undefined) {         // 普通 JS 对象（由 NSDictionary 拷来）；代理对象带 __h
    const d = {};
    for (const k of Object.keys(o)) d[k] = cleanObject(o[k]);
    return d;
  }
  return o;
}

// 把一个 JS 值摊成文字，用于替代原实现对 [obj description] 的调用
function describe(v) {
  if (typeof v === "string") return v;
  if (v === null || v === undefined) return "";
  try { return JSON.stringify(v); } catch (e) { return ""; }
}

// ============================ 常量开关：always()（原 144 处 MSHookMessageEx 常量替换） ============================
// 每一项 [类名（"+" 开头为类方法）, 选择器, 0 或 1]
const alwaysGroups = {
  // JS 桥接 / WebView 里跟广告相关的事件处理器：整个方法变成空操作 / 返回 NO
  bridge: [
    ["WebviewJSEventHandler_adDataReport", "handleJSEvent:HandlerFacade:ExtraData:", 0],
    ["WebviewJSEventHandler_getAdIdInfo", "handleJSEvent:HandlerFacade:ExtraData:", 0],
    ["WebviewJSEventHandler_getAdIdInfo", "checkUrlValid", 0],
    ["WAJSEventHandler_showSplashAd", "handleJSEvent:", 0],
    ["WAJSEventHandler_showSplashAdMenu", "handleJSEvent:", 0],
    ["WAJSEventHandler_adOperateWXData", "handleJSEvent:", 0],
  ],
  // 朋友圈品牌时刻（BrandTL / MagicAd / Flutter 广告引擎）
  brand: [
    ["BrandTLExptConfig", "isExptNotShowAd", 1],
    ["BrandTLExptConfig", "isExptNotShowRecoFlow", 1],
    ["BrandTLExptConfig", "isExptNotShowFinderLiveBar", 1],
    ["BrandTLExptConfig", "isExptNotShowRecCard", 1],
    ["BrandTLFlutterViewController", "enableAd", 0],
    ["BrandTLFlutterViewController", "reportAdBrandCardOnClick", 0],
    ["_TtC6WeChat28MagicSclBrandAdFlutterPlugin", "onAttachedToViewController:", 0],
    ["_TtC6WeChat28MagicSclBrandAdFlutterPlugin", "onDetachedFromEngine:", 0],
    ["_TtC6WeChat28MagicSclBrandAdFlutterPlugin", "onAttachedToEngine:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "onServiceInit", 0],
    ["_TtC6WeChat19MagicAdBrandService", "recreateBrandServiceBizWithScene:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "createBrandServiceBizWithScene:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "requestPreLayoutWhenExposeWithStrategy:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "notifyAdServerInfoEventWithFeedsType:adInfo:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "notifyFrameSetInfoWithMsgId:frameSetName:frameSetData:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "notifyStateChangeWithEventName:", 0],
    ["_TtC6WeChat19MagicAdBrandService", "getDynamicCardType", 0],
    ["_TtC6WeChat19MagicAdBrandService", "shouldPreLayoutWhenExpose", 0],
    ["_TtC6WeChat19MagicAdBrandService", "isBrandTimelineOpen", 0],
    ["MagicAdPushMgrService", "handleAdMsg:", 0],
    ["MagicAdPushMgrService", "OnGetNewXmlMsg:Type:MsgWrap:", 0],
    ["_TtC6WeChat22MagicAdBrandServiceBiz", "onJSException:msg:extra:", 0],
    ["_TtC6WeChat22MagicAdBrandServiceBiz", "onMainScriptInjected:", 0],
    ["FlutterBrandTLApiImplementation", "createMagicAdBrandServiceScene:error:", 0],
    ["+BrandTLCanvasCardMgr", "isAdRequestOpen", 0],
    ["+BrandTLCanvasCardMgr", "isAdCardOpen", 0],
    ["BrandTLCanvasCardMgr", "handleBizAdNotifyNewXml:", 0],
    ["_TtC6WeChat20MagicAdPublicService", "onJSException:msg:extra:", 0],
    ["_TtC6WeChat20MagicAdPublicService", "onDestroy:", 0],
    ["_TtC6WeChat20MagicAdPublicService", "onMainScriptInjected:", 0],
    ["MBEventHandler_getAdPushMsg", "invoke:", 0],
    ["MBEventHandler_getOldAdInfo", "invoke:", 0],
    ["MBEventHandler_setAdCardRequestInfo", "invoke:", 0],
    ["MBEventHandler_setAdRequestInfo", "invoke:", 0],
    ["MBEventHandler_setFeedsAdRequestInfo", "invoke:", 0],
  ],
  // 广告数据的建库、缓存、上报、XML 解析
  adstore: [
    ["WCAdDB", "createPullRecordTable", 0],
    ["WCAdDB", "createTables", 0],
    ["WCAdDB", "initDB", 0],
    ["AdPushMsgDBMgr", "initDB", 0],
    ["AdPushMsgDBMgr", "insertNewPushMsg:", 0],
    ["WCAdvertiseStatMgr", "logSphereViewWithSphereReportInfo:dataItem:scene:", 0],
    ["WCAdvertiseStatMgr", "logSphereViewInDetailWithWrapInfo:dataItem:", 0],
    ["WCAdvertiseStatMgr", "logSphereViewInTimeLineWithWrapInfo:dataItem:", 0],
    ["WCAdvertiseStatMgr", "logHeadImageH5:", 0],
    ["WCAdvertiseStatMgr", "logADBrandProfile:", 0],
    ["WCAdvertiseStatMgr", "logADFloatView:", 0],
    ["WCAdvertiseStatMgr", "logADPoiH5:", 0],
    ["WCAdvertiseStatMgr", "logADH5:withUserInfo:reportType:", 0],
    ["WCAdvertiseStatMgr", "logADH5:", 0],
    ["WCAdvertiseStatMgr", "logADDetail:dataItem:", 0],
    ["WCAdvertiseStatMgr", "logADCommentLog:", 0],
    ["WCAdvertiseStatMgr", "logADBodyLog:", 0],
    ["WCAdvertiseStatMgr", "reportAllFeedsADLog", 0],
    ["+WCAdvertiseStorage", "initialize", 0],
    ["+WCAdvertiseStorage", "PBArrayAdd_oAdvertiseData", 0],
    ["+WCAdvertiseStorage", "PBArrayAdd_uiAdDisplayTime", 0],
    ["+WCAdvertiseStorage", "PBArrayAdd_uiAdCreateTime", 0],
    ["+WCAdvertiseStorage", "PBArrayAdd_nsUsername", 0],
    ["+WCAdvertiseStorage", "PBArrayAdd_nsAdvertiseID", 0],
    ["WCAdvertiseDataHelper", "m_advertiseList", 0],
    ["WCAdvertiseDataHelper", "m_advertiseMsgXmlList", 0],
    ["WCAdvertiseDataHelper", "m_bLoaded", 0],
    ["WCAdvertiseDataHelper", "saveAdvertiseMsgXmlDatas", 0],
    ["WCAdvertiseDataHelper", "saveAdPullCompareInfo:", 0],
    ["WCAdvertiseDataHelper", "saveAdvertiseDatas", 0],
    ["WCAdvertiseDataHelper", "addAdvertiseDataList:", 0],
    ["WCAdvertiseDataHelper", "addAdvertiseData:needUpdateCreateTime:", 0],
    ["WCAdvertiseDataHelper", "tryLoadAdvertiseData", 0],
    ["WCAdvertiseDataHelper", "IsAdvertiseDataValid:dataItem:", 0],
    ["WCAdvertiseDataHelper", "isAdPreviewExpired:", 1],
    ["WCAdvertisePushService", "handlePushMsg:", 0],
    ["WCAdvertisePushService", "OnGetNewXmlMsg:Type:MsgWrap:", 0],
    ["WCCanvasDynamicDataLoader", "handleAdCanvasInfoResponse:", 0],
    ["+WCAdDynamicCanvasServerData", "initialize", 0],
    ["WCAdDynamicCanvasServerData", "isValid", 0],
    ["+WCAdDynamicCanvasServerData", "fromPBCodingBuffer:", 0],
    ["WCAdDynamicCanvasServerData", "toPBCodingBuffer", 0],
    ["WCAdDynamicCanvasServerData", "getPBPropertyTable", 0],
    ["WCAdDynamicCanvasPageInfo", "fetchRealUxInfo", 0],
    ["WCAdDynamicCanvasPageInfo", "fetchPageInfoExtraDic", 0],
    ["WCAdDynamicCanvasPageInfo", "fetchPageInfoDic", 0],
    ["WCAdDynamicCanvasPageInfo", "fetchLaunchString", 0],
    ["WCADPageWrap", "adID", 0],
    ["WCADPageWrap", "miniShopRequestId", 0],
    ["WCADPageWrap", "uxInfo", 0],
    ["WCADPageWrap", "adType", 0],
    ["WCAdSearchH5Info", "isValid", 0],
    ["WCAdvertiseInfo", "h5PageWrap", 0],
    ["WCAdvertiseInfo", "poiH5PageWrap", 0],
    ["+WCAdvertiseInfo", "setItem:value:forDynamic:", 0],
    ["+WCAdvertiseInfo", "dictionaryFromADDynamicInfo:", 0],
    ["WCAdvertiseInfo", "adType", 0],
    ["WCAdvertiseInfo", "adExpired", 1],
    ["WCAdvertiseInfo", "previewExpiredTime", 0],
    ["BrandAdDataItem", "dicAdInfo", 0],
    ["BrandAdDataItem", "content", 0],
    ["+WCAdXmlParser", "ExtractRecommendAdInfo:ByAdMsgXml:", 0],
    ["+WCAdXmlParser", "setAdCanvasPage:byXmlNode:withSizeType:basicWidth:basicRootFontSize:widthRoundingType:heightRoundingType:", 0],
    ["+WCAdXmlParser", "setAdCanvasInfo:byXmlNode:", 0],
    ["+WCAdXmlParser", "SetAdvertiseXml:ByAdXml:", 0],
    ["+WCAdXmlParser", "setSKAdItems:byXmlNode:", 0],
    ["+WCAdXmlParser", "setAdCanvasExtXml:ByXmlNode:", 0],
    ["+WCAdXmlParser", "SetAdvertiseInfo:ByAdInfoXml:", 0],
    ["+WCAdXmlParser", "SetAdvertiseInfo:ByAdInfo:", 0],
    ["ObjectAdContentH5", "url", 0],
    ["ObjectAdItem", "adDesc", 0],
    ["ObjectAdItem", "adH5", 0],
    ["ObjectAdItem", "adLeadLink", 0],
    ["ObjectAdItem", "adMiniApp", 0],
    // 原来用 objc_release(self) + 返回 nil 的 init，这里统一按常量 nil 处理
    ["WCADCanvasInfo", "init", 0],
    ["WCADBodyWrap", "init", 0],
  ],
  // 视频号广告
  finder: [
    ["WCAdFinderInfo", "isValid", 0],
    ["+_TtC6WeChat31MBJsEventOnFinderMediaAdPreload", "startPreloadAdMedia", 0],
    ["+FinderObjectAdInfo", "initialize", 0],
    ["FinderObjectAdInfo", "adDesc", 0],
    ["FinderObjectAdInfo", "adH5", 0],
    ["FinderObjectAdInfo", "adLeadLink", 0],
    ["FinderObjectAdInfo", "adMiniApp", 0],
    ["FinderObjectAdInfo", "adItems", 0],
    ["+WCFinderRouterHelper", "pushFinderAdPageViewControllerWithEncrytedObjectidTid:nonceId:currentNavController:enterScene:customParam:reportModel:cardType:requestScene:functionalParams:", 0],
  ],
  // 开屏广告
  splash: [
    ["WAAppTask", "isSplashADFinished", 1],
    ["WAAppTaskSplashADConfig", "canShowSplashADWindow", 0],
    ["WAAppTaskSplashADConfig", "canHotStartShowSplashAD", 0],
    ["WAAppTaskSplashADConfig", "splashADHasContent", 0],
  ],
  // 反越狱 / 反调试 / 反 Hook 检测
  stealth: [
    ["+JailBreakHelper", "loadSetting", 0],
    ["+JailBreakHelper", "getJailbreakPath", 0],
    ["+JailBreakHelper", "getJailbreakRootDir", 0],
    ["+JailBreakHelper", "JailBroken", 0],
    ["+JailBreakHelper", "init", 0],
    ["JailBreakHelper", "HasInstallJailbreakPluginInvalidIAPPurchase", 0],
    ["JailBreakHelper", "HasInstallJailbreakPlugin:", 0],
    ["JailBreakHelper", "IsJailBreak", 0],
    ["JailBreakHelper", "isOverADay", 0],
    ["+CUtility", "isBeingDebugged", 0],
    ["+TSEnvironment", "isBeingDebugged", 0],
    ["ClientCheckMgr", "reportAppList:", 0],
    ["ClientCheckMgr", "checkHookWithSeq:", 0],
    ["ClientCheckMgr", "checkHook:", 0],
    ["ClientCheckMgr", "reportFileConsistency:fileName:offset:bufferSize:seq:", 0],
    ["ClientCheckMgr", "checkConsistency:", 0],
  ],
  // 原来 +[MMWebViewConfig isEnableWebDebugFunctions] 被改成返回 YES
  webdebug: [
    ["+MMWebViewConfig", "isEnableWebDebugFunctions", 1],
  ],
};

const switches = {};
for (const key in alwaysGroups) switches[key] = alwaysGroups[key].map(([c, sel, v]) => always(c, sel, v));

// ============================ 需要判断的地方：hook() ============================

// ---- 广告 URL 拦截（+[NSURL URLWithString:]）----
// 原实现：字符串里带下列任一段时，改调 [NSURL URLWithString:@"/t"]，否则照旧。
// 注意：URLWithString: 在微信里每秒会被调很多次，jinsb 的 hook 每次约 1 ms 且只在主线程生效，
// 所以单独放在 "url" 开关里、默认关闭（原 dylib 是原生代码，没有这个代价）。
const AD_URLS = ["mp.weixin.qq.com/mp/getappmsgad", "wxsnsdy.wxs.qq.com", "wxsnsdy.tc.qq.com", "wxsnsdy.video.qq.com", "wxsnsdythumb.wxs.qq.com",
  "ad_data", "/wxfile://usr/ad/", "/ad.wx.com", "lib/WASplashadWorker.js", "lib/WAAppAd.js"];
hook("+NSURL", "URLWithString:", (self, orig, str) => {
  if (pref("url") && typeof str === "string") {
    for (const w of AD_URLS) if (str.indexOf(w) >= 0) return orig("/t");
  }
  return orig();
});

// ---- -[JSEvent initWithDelegate:parameters:] ----
// reqUrl 带 appmsgad / appmsgreport / wapcommreport，或 msg 里带广告标记：直接返回 nil 丢掉这个事件。
hook("JSEvent", "initWithDelegate:parameters:", (self, orig, delegate, params) => {
  if (pref("bridge") && params && typeof params === "object" && params.__h === undefined) {
    const reqUrl = typeof params.reqUrl === "string" ? params.reqUrl : "";
    const msg = typeof params.msg === "string" ? params.msg : "";
    const byUrl = reqUrl.indexOf("mp/getappmsgad") >= 0 || reqUrl.indexOf("mp/appmsgreport") >= 0 || reqUrl.indexOf("mp/wapcommreport") >= 0;
    const byMsg = msg.indexOf("ad_slot_data") >= 0 || msg.indexOf("adData:") >= 0 || msg.indexOf("advertisement") >= 0 || msg.indexOf("/mp/getappmsgad") >= 0;
    if (byUrl || byMsg) return null;
  }
  return orig();
});

// ---- +[JSFunctionDef FuncDefWithFunc:...] 四个重载 ----
// 原实现先 class_addMethod 一个 isDisallowedFunction:（在常量数组里查 Func 名），命中就返回 nil。
// 脚本加不了方法，这里直接把数组和判断写进四个 hook。
const NO_JS_FUNCS = ["getAdIdInfo", "adDataReport", "openADCanvas", "handleAdAction", "writeLog"];
for (const sel of ["FuncDefWithFunc:Selector:FuncType:PermissionByteIndex:RunInWebViewType:",
  "FuncDefWithFunc:Selector:FuncType:PermissionBitSet3:RunInWebViewType:",
  "FuncDefWithFunc:Selector:FuncType:PermissionBitSet2:RunInWebViewType:",
  "FuncDefWithFunc:Selector:FuncType:PermissionBitSet:RunInWebViewType:"]) {
  hook("+JSFunctionDef", sel, (self, orig, func) => {
    if (pref("bridge")) {
      let name = "";
      try { name = typeof func === "string" ? func : String(func); } catch (e) { name = ""; }
      if (NO_JS_FUNCS.indexOf(name) >= 0) return null;
    }
    return orig();
  });
}

// ---- -[WCAdFormWebViewJSLogic initWithWebView:pageInfo:componentId:qrExtInfo:] ----
// 四个参数全置 nil 再交给原方法。
hook("WCAdFormWebViewJSLogic", "initWithWebView:pageInfo:componentId:qrExtInfo:", (self, orig) => {
  if (pref("bridge")) return orig(null, null, null, null);
  return orig();
});

// ---- -[BrandTLFlutterViewController initWithExptConfig:] ----
// 先把 exptConfig 的动态卡片 / 提示两个开关关掉，再交给原方法。
hook("BrandTLFlutterViewController", "initWithExptConfig:", (self, orig, config) => {
  if (pref("brand") && config) {
    try { config.setShowDynamicCard_(false); } catch (e) {}
    try { config.setShowDynamicCardToast_(false); } catch (e) {}
  }
  return orig();
});

// ---- -[BrandTLFlutterViewController getMagicBrushFlutterPlugins] ----
// 原方法的结果里去掉类名含 MagicSclBrandAdFlutterPlugin 的插件。
hook("BrandTLFlutterViewController", "getMagicBrushFlutterPlugins", (self, orig) => {
  const list = orig();
  if (!pref("brand") || !Array.isArray(list)) return list;
  return list.filter(p => { try { return String(p).indexOf("MagicSclBrandAdFlutterPlugin") < 0; } catch (e) { return true; } });
});

// ---- MagicAd 三处：把入参改成 nil 再调原方法 ----
hook("_TtC6WeChat33MagicAdPublicServicePkgManagement", "initWithInstanceName:", (self, orig) => pref("brand") ? orig(null) : orig());
hook("_TtC6WeChat19MagicAdBrandService", "getAppConfigWithBizName:", (self, orig) => pref("brand") ? orig(null) : orig());
hook("_TtC6WeChat20MagicAdPublicService", "provideConfig:", (self, orig) => pref("brand") ? orig(null) : orig());

// ---- 广告数据：取广告信息时传 nil；oAdvertiseData 改成返回空 NSData；画布参数四个 getter 返回 @"a" ----
hook("WCAdvertiseStatMgr", "getAdvertiseInfoForItem:", (self, orig) => pref("adstore") ? orig(null) : orig());

hook("WCAdvertiseStorage", "oAdvertiseData", (self, orig) => {
  if (!pref("adstore")) return orig();
  const d = cls("NSData");
  return d ? d.alloc().init() : null;
});

for (const sel of ["cacheKey", "canvasId", "canvasDynamicInfo", "dynamicCanvasLibVersion"]) {
  hook("WCAdCanvasLoadParams", sel, (self, orig) => pref("adstore") ? "a" : orig());
}

// ---- 广告 XML 解析入口：+[WCAdSearchH5Info fromXML:] 与 +[BrandAdDataParser ...] 六处，一律传 nil ----
hook("+WCAdSearchH5Info", "fromXML:", (self, orig) => pref("adstore") ? orig(null) : orig());
for (const sel of ["adInfoDicForContent:", "adInfoDicForMsgWrap:", "adDataItemForContent:", "adDataItemForMsgWrap:", "bizTypeForAdInfoDic:", "traceIdForAdInfoDic:"]) {
  hook("+BrandAdDataParser", sel, (self, orig) => pref("adstore") ? orig(null) : orig());
}

// ---- 视频号：WCFinderDataItem 的"是不是广告" ----
// 原 dylib 用 class_addMethod 给 WCFinderDataItem 加了 -isAd：
//   adFlag == 0 或 4  -> NO
//   adFlag == 8/12/14/20 -> YES
//   adFlag > 7        -> YES
//   否则 isAdsLive ? YES : (adsParams != nil)
// 如果微信自己已经有 -isAd（那样原 dylib 的 class_addMethod 也会失败），就沿用微信的。
function finderIsAd(item) {
  if (!item) return false;
  try { if (item.respondsToSelector_("isAd")) return !!item.isAd(); } catch (e) {}
  try {
    const f = Number(item.adFlag());
    if (f === 0 || f === 4) return false;
    if (f === 8 || f === 12 || f === 14 || f === 20) return true;
    if (f > 7) return true;
    if (item.isAdsLive()) return true;
    return !!item.adsParams();
  } catch (e) { return false; }
}

hook("+WCFinderDataItem", "finderDataItemFromObject:", (self, orig, obj) => {
  if (!pref("finder")) return orig();
  const item = orig();
  if (item && finderIsAd(item)) return orig(null);
  return item;
});

for (const sel of ["initWithDataItem:scene:dataScene:sessionExtraKey:", "initWithDataItem:scene:dataScene:isFinderIdentity:", "initWithDataItem:scene:dataScene:"]) {
  hook("WCFinderFeedContentVM", sel, (self, orig, item) => {
    if (pref("finder") && finderIsAd(item)) return null;
    return orig();
  });
}

// ---- 公众号 / WebView 的 JS 调用：WAJSInvoker ----
// 正在执行的 JS 参数里只要有一个的 description 命中广告文本，就把入参换成 nil 再调原方法。
hook("WAJSInvoker", "invokeInJsContext:", (self, orig, arg) => {
  if (!pref("bridge")) return orig();
  let pass = arg;
  try {
    const JSC = cls("JSContext");
    if (JSC) {
      const cur = JSC.currentArguments();
      let list = [];
      if (Array.isArray(cur)) list = cur;
      else if (cur && typeof cur.array === "function") { try { list = cur.array(); } catch (e) {} }
      for (const a of list) {
        if (!a) continue;
        let hit = false;
        try {
          if (a.respondsToSelector_("description")) hit = isAdText(String(a.description()));
        } catch (e) {}
        if (hit) { pass = null; break; }
      }
    }
  } catch (e) { log("invokeInJsContext: " + e); }
  return orig(pass);
});

// ---- 公众号 / WebView 的 JS 调用：WCJSInvoker ----
// initWithObj:Func:Args: —— Args 里每个字符串把广告词洗成 "orz"（原 ADTools processObject:）
hook("WCJSInvoker", "initWithObj:Func:Args:", (self, orig, obj, func, args) => {
  if (!pref("bridge")) return orig();
  return orig(obj, func, args ? cleanObject(args) : null);
});
// initWithJavascript: —— 整段脚本文本命中广告文本就传 nil
hook("WCJSInvoker", "initWithJavascript:", (self, orig, js) => {
  if (pref("bridge") && isAdText(js)) return orig(null);
  return orig();
});

// ---- 搜一搜：functionCall:withParams:withCallbackID: ----
// 这几个函数名直接吞掉不往下走；其余原样。
hook("WXSearchJSLogicImpl", "functionCall:withParams:withCallbackID:", (self, orig, name) => {
  if (pref("bridge")) {
    let n = "";
    try { n = typeof name === "string" ? name : String(name); } catch (e) { n = ""; }
    if (n === "log" || n === "adDataReport" || n === "getAdIdInfo" || n === "reportSearchStatistics" || n === "reportSearchRealTimeStatistics") return null;
  }
  return orig();
});

// ---- 搜一搜 / 通用 JS 事件：LocalJSEventHandler_WebAPIBridge initWithEvent:context: ----
// 三个广告事件把参数全置 nil 再交给原方法。
hook("LocalJSEventHandler_WebAPIBridge", "initWithEvent:context:", (self, orig, event) => {
  if (pref("bridge")) {
    let e = "";
    try { e = typeof event === "string" ? event : String(event); } catch (err) { e = ""; }
    if (e === "getAdIdInfo" || e === "adDataReport" || e === "openADCanvas") return orig(null, null);
  }
  return orig();
});

// ---- 搜一搜：LocalJSLogicBase sendEvent:handler:result: ----
// 只有 event 是 onSearchDataReady / onSearchWebQueryReady、handler.description 与 result.description 命中广告文本时才动手：
//   1) onSearchWebQueryReady 且 handler.description 含 querySearchWeb：
//      cgiName == "SearchGuide"、data[0].items 是数组且个数 >= 4 时，去掉 items 的前 3 项，重新写出 json。
//   2) onSearchDataReady 且 handler.description 含 getSearchData：
//      data 里逐项看 description：不像广告的留下；像广告的把它各个数组字段里也像广告的元素删掉，
//      删掉过至少一个才保留该项，否则整项丢掉。最后重新写出 json。
// result 在这里已经是拷进脚本的普通对象，改完按原样传回（运行时会把普通对象转回 NSDictionary）。
hook("LocalJSLogicBase", "sendEvent:handler:result:", (self, orig, event, handler, result) => {
  if (!pref("bridge")) return orig();
  try {
    const ev = typeof event === "string" ? event : "";
    if ((ev === "onSearchDataReady" || ev === "onSearchWebQueryReady")
      && handler && typeof handler === "object" && handler.__h !== undefined && handler.respondsToSelector_("description")
      && result && typeof result === "object" && !Array.isArray(result) && result.__h === undefined) {
      if (isAdText(describe(result))) {
        const hdesc = String(handler.description());
        const jsonStr = result.json;
        if (typeof jsonStr === "string" && (hdesc.indexOf("querySearchWeb") >= 0 || hdesc.indexOf("getSearchData") >= 0)) {
          const json = JSON.parse(jsonStr);
          const out = Object.assign({}, result);

          if (ev === "onSearchWebQueryReady" && hdesc.indexOf("querySearchWeb") >= 0) {
            const data = json && json.data;
            if (json && json.cgiName === "SearchGuide" && Array.isArray(data) && data[0] && Array.isArray(data[0].items) && data[0].items.length >= 4) {
              const items = data[0].items.slice();
              items.splice(2, 1); items.splice(1, 1); items.splice(0, 1);   // 原实现按 2,1,0 的顺序删
              data[0].items = items;
              out.json = JSON.stringify(json);
              return orig(event, handler, out);
            }
            return orig();
          }

          if (ev === "onSearchDataReady" && hdesc.indexOf("getSearchData") >= 0) {
            if (Array.isArray(json && json.data)) {
              const kept = [];
              for (const item of json.data) {
                if (!isAdText(describe(item))) { kept.push(item); continue; }
                let removed = 0;
                if (item && typeof item === "object" && !Array.isArray(item)) {
                  for (const k of Object.keys(item)) {
                    const v = item[k];
                    if (Array.isArray(v)) {
                      const arr = [];
                      for (const el of v) { if (isAdText(describe(el))) removed++; else arr.push(el); }
                      item[k] = arr;
                    }
                  }
                }
                if (removed >= 1) kept.push(item);
              }
              json.data = kept;
              out.json = JSON.stringify(json);
              return orig(event, handler, out);
            }
          }
        }
      }
    }
  } catch (e) { log("sendEvent:handler:result: " + e); }
  return orig();
});

// ============================ 开关生效 / 变更 ============================
function apply() { for (const key in switches) for (const turn of switches[key]) turn(!!pref(key)); }
apply();
onPrefs(apply);

log("WeChatAdBlocker loaded");
