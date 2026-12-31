import 'dart:async';

import 'package:applovin_max/applovin_max.dart';
import 'package:flutter/material.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:provider/provider.dart';

import '../../domain/entities/ad_placement_config.dart';
import '../bloc/ad_config_provider.dart';

enum BannerAdPlacement {
  homeTop,
  homeMid,
  homeBottom,
  searchTop,
  searchBottom,
  drugDetailsTop,
  drugDetailsBottom,
  betweenSearchResults,
  betweenAlternatives,
  otherBottom,
  generic,
}

String bannerPlacementKey(BannerAdPlacement placement) {
  switch (placement) {
    case BannerAdPlacement.homeTop:
      return 'app_home_top';
    case BannerAdPlacement.homeMid:
      return 'app_home_mid';
    case BannerAdPlacement.homeBottom:
      return 'app_home_bottom';
    case BannerAdPlacement.searchTop:
      return 'app_search_top';
    case BannerAdPlacement.searchBottom:
      return 'app_search_bottom';
    case BannerAdPlacement.drugDetailsTop:
      return 'app_drug_details_top';
    case BannerAdPlacement.drugDetailsBottom:
      return 'app_drug_details_bottom';
    case BannerAdPlacement.betweenSearchResults:
      return 'app_between_search_results';
    case BannerAdPlacement.betweenAlternatives:
      return 'app_between_alternatives';
    case BannerAdPlacement.otherBottom:
    case BannerAdPlacement.generic:
      return 'app_other_bottom';
  }
}

class BannerAdWidget extends StatefulWidget {
  final BannerAdPlacement placement;

  const BannerAdWidget({super.key, this.placement = BannerAdPlacement.generic});

  @override
  State<BannerAdWidget> createState() => _BannerAdWidgetState();
}

class _BannerAdWidgetState extends State<BannerAdWidget> {
  // AdMob banner
  BannerAd? _bannerAd;

  // Shared state
  bool _isAdLoaded = false;
  bool _isLoading = false;
  bool _loadFailed = false;
  String? _activeSignature;
  bool _syncScheduled = false;
  int _retryCount = 0;
  Timer? _retryTimer;

  // AppLovin widget banner state
  AdFormat _appLovinFormat = AdFormat.banner;

  AdPlacementConfig? _placement(AdConfigProvider adConfig) =>
      adConfig.placementByKey(bannerPlacementKey(widget.placement));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // The AdConfigProvider is loaded asynchronously. Whenever it notifies a
    // change (config arrived, test mode toggled, placement switched off/on,
    // provider changed), re-evaluate and load/dispose the banner accordingly.
    _scheduleSync();
  }

  @override
  void didUpdateWidget(covariant BannerAdWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.placement != widget.placement) {
      _disposeAd();
      _scheduleSync();
    }
  }

  void _scheduleSync() {
    if (_syncScheduled) return;
    _syncScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _syncScheduled = false;
      if (mounted) _syncAd();
    });
  }

  void _syncAd() {
    final adConfig = context.read<AdConfigProvider>();
    final placement = _placement(adConfig);
    if (!adConfig.canDisplayPlacement(placement) || placement == null) {
      _disposeAd();
      return;
    }

    final unitId = adConfig.resolveUnitId(placement);
    if (unitId == null || unitId.isEmpty) {
      _disposeAd();
      return;
    }

    if (placement.provider == 'applovin') {
      final signature = 'applovin|$unitId|${placement.key}';
      if (_activeSignature == signature &&
          (_isAdLoaded || _isLoading || _loadFailed)) {
        return;
      }
      _retryTimer?.cancel();
      _retryTimer = null;
      _disposeCurrentAd();
      _activeSignature = signature;
      _appLovinFormat = _resolveAppLovinFormat(placement);
      _isLoading = true;
      _loadFailed = false;
      _isAdLoaded = false;
      if (mounted) setState(() {});
      return;
    }

    // AdMob (default / only other supported app provider for banners)
    if (placement.provider != 'admob') {
      _disposeAd();
      return;
    }
    final signature = 'admob|$unitId|${placement.key}';
    // Same unit is already loading or loaded — keep it.
    if (_activeSignature == signature &&
        (_bannerAd != null || _isLoading || _loadFailed)) {
      return;
    }
    _loadAdMob(placement, unitId, signature);
  }

  AdFormat _resolveAppLovinFormat(AdPlacementConfig placement) {
    return placement.optionString('adSize', 'banner') == 'mediumRectangle'
        ? AdFormat.mrec
        : AdFormat.banner;
  }

  Future<AdSize> _resolveAdMobSize(AdPlacementConfig placement) async {
    switch (placement.optionString('adSize', 'banner')) {
      case 'largeBanner':
        return AdSize.largeBanner;
      case 'mediumRectangle':
        return AdSize.mediumRectangle;
      case 'adaptive':
        final width = MediaQuery.maybeSizeOf(context)?.width;
        if (width != null && width > 0) {
          try {
            final adaptive = await AdSize
                .getCurrentOrientationAnchoredAdaptiveBannerAdSize(
                  width.truncate(),
                );
            if (adaptive != null) return adaptive;
          } catch (_) {
            // Fall back to standard banner size.
          }
        }
        return AdSize.banner;
      default:
        return AdSize.banner;
    }
  }

  Future<void> _loadAdMob(
    AdPlacementConfig placement,
    String unitId,
    String signature,
  ) async {
    _retryTimer?.cancel();
    _retryTimer = null;
    _disposeCurrentAd();
    _activeSignature = signature;
    _isLoading = true;
    _loadFailed = false;

    final AdSize adSize = await _resolveAdMobSize(placement);
    if (!mounted || _activeSignature != signature) return;

    final BannerAd banner = BannerAd(
      adUnitId: unitId,
      request: const AdRequest(),
      size: adSize,
      listener: BannerAdListener(
        onAdLoaded: (Ad ad) {
          if (!mounted || _activeSignature != signature) {
            ad.dispose();
            return;
          }
          debugPrint('BannerAd loaded (${widget.placement.name})');
          context.read<AdConfigProvider>().recordImpression(placement.key);
          setState(() {
            _isAdLoaded = true;
            _isLoading = false;
            _loadFailed = false;
            _retryCount = 0;
          });
        },
        onAdFailedToLoad: (Ad ad, LoadAdError error) {
          ad.dispose();
          debugPrint(
            'BannerAd failed to load (${widget.placement.name}): $error',
          );
          if (!mounted || _activeSignature != signature) return;
          if (identical(_bannerAd, ad)) {
            _bannerAd = null;
          }
          setState(() {
            _isAdLoaded = false;
            _isLoading = false;
            _loadFailed = true;
          });
          _scheduleRetry(placement, unitId, signature);
        },
      ),
    );
    _bannerAd = banner;
    banner.load();
  }

  void _scheduleRetry(
    AdPlacementConfig placement,
    String unitId,
    String signature,
  ) {
    if (_retryCount >= 3) return;
    _retryTimer?.cancel();
    final int delaySeconds = 15 * (_retryCount + 1);
    _retryTimer = Timer(Duration(seconds: delaySeconds), () {
      if (!mounted || _activeSignature != signature) return;
      _retryCount += 1;
      final adConfig = context.read<AdConfigProvider>();
      final current = _placement(adConfig);
      if (current == null || !adConfig.canDisplayPlacement(current)) return;
      final String? currentUnit = adConfig.resolveUnitId(current);
      if (currentUnit == null || currentUnit != unitId) return;
      _loadAdMob(current, currentUnit, 'admob|$currentUnit|${current.key}');
    });
  }

  void _disposeCurrentAd() {
    _bannerAd?.dispose();
    _bannerAd = null;
    _isAdLoaded = false;
    _isLoading = false;
    _loadFailed = false;
  }

  void _disposeAd() {
    _retryTimer?.cancel();
    _retryTimer = null;
    _activeSignature = null;
    _retryCount = 0;
    _disposeCurrentAd();
  }

  @override
  void dispose() {
    _retryTimer?.cancel();
    _disposeCurrentAd();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Watch so the UI reacts to config changes (e.g. disabling ads in real time).
    final adConfig = context.watch<AdConfigProvider>();
    final placement = _placement(adConfig);
    if (placement == null || !adConfig.canDisplayPlacement(placement)) {
      return const SizedBox.shrink();
    }
    final unitId = adConfig.resolveUnitId(placement);
    if (unitId == null || unitId.isEmpty) {
      return const SizedBox.shrink();
    }

    final double marginTop = placement.optionDouble('marginTop', 0);
    final double marginBottom = placement.optionDouble('marginBottom', 0);

    Widget content;
    if (placement.provider == 'applovin') {
      final bool useMrec = _appLovinFormat == AdFormat.mrec;
      final bool loaded =
          _isAdLoaded && _activeSignature == 'applovin|$unitId|${placement.key}';
      final Widget adView = Center(
        child: MaxAdView(
          key: ValueKey('max_${placement.key}_$unitId'),
          adUnitId: unitId,
          adFormat: _appLovinFormat,
          placement: placement.key,
          isAutoRefreshEnabled: true,
          isAdaptiveBannerEnabled: !useMrec,
          listener: AdViewAdListener(
            onAdLoadedCallback: (ad) {
              if (!mounted) return;
              final current = _placement(context.read<AdConfigProvider>());
              if (current != null) {
                context.read<AdConfigProvider>().recordImpression(
                  current.key,
                );
              }
              setState(() {
                _isAdLoaded = true;
                _isLoading = false;
                _loadFailed = false;
              });
            },
            onAdLoadFailedCallback: (adUnitId, error) {
              debugPrint(
                'AppLovin banner failed (${widget.placement.name}): $error',
              );
              if (!mounted) return;
              setState(() {
                _isAdLoaded = false;
                _isLoading = false;
                _loadFailed = true;
              });
            },
            onAdClickedCallback: (ad) {},
            onAdExpandedCallback: (ad) {},
            onAdCollapsedCallback: (ad) {},
          ),
        ),
      );
      if (placement.testMode && !loaded) {
        // The MaxAdView must stay mounted so it can actually load; show the
        // visible test-mode status card above it until the ad arrives.
        content = Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            _TestBannerFallback(
              placement: widget.placement,
              failed: _loadFailed,
              providerName: 'AppLovin',
            ),
            adView,
          ],
        );
      } else {
        content = adView;
      }
    } else if (_isAdLoaded &&
        _bannerAd != null &&
        _activeSignature == 'admob|$unitId|${placement.key}') {
      content = Container(
        alignment: Alignment.center,
        width: _bannerAd!.size.width.toDouble(),
        height: _bannerAd!.size.height.toDouble(),
        child: AdWidget(ad: _bannerAd!),
      );
    } else if (placement.testMode) {
      // While a test-mode banner is loading (or if the test ad failed to load,
      // e.g. no Play Services / offline), show a visible test slot so the
      // placement can still be verified. Never shown for production ads.
      content = _TestBannerFallback(
        placement: widget.placement,
        failed: _loadFailed,
        providerName: 'Google',
      );
    } else {
      return const SizedBox.shrink();
    }

    if (marginTop == 0 && marginBottom == 0) return content;
    return Padding(
      padding: EdgeInsets.only(top: marginTop, bottom: marginBottom),
      child: content,
    );
  }
}

class _TestBannerFallback extends StatelessWidget {
  const _TestBannerFallback({
    required this.placement,
    required this.failed,
    this.providerName = 'Google',
  });

  final BannerAdPlacement placement;
  final bool failed;
  final String providerName;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool isAr = Localizations.localeOf(context).languageCode == 'ar';
    final String placementLabel = _placementLabel(placement, isAr);
    final String status =
        failed
            ? (isAr
                ? 'تعذر تحميل إعلان $providerName التجريبي — تحقق من الإنترنت'
                : '$providerName test ad failed to load — check your connection')
            : (isAr
                ? 'جارٍ تحميل إعلان $providerName التجريبي…'
                : 'Loading $providerName test ad…');

    return Container(
      width: double.infinity,
      constraints: const BoxConstraints(minHeight: 56),
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: theme.colorScheme.primary.withValues(alpha: 0.45),
        ),
        color: theme.colorScheme.primaryContainer.withValues(alpha: 0.28),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            failed ? Icons.error_outline : Icons.ads_click_rounded,
            size: 18,
            color: theme.colorScheme.primary,
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAr
                      ? 'إعلان تجريبي · TEST AD · $placementLabel'
                      : 'TEST AD · $placementLabel',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.labelMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: theme.colorScheme.primary,
                  ),
                ),
                const SizedBox(height: 1),
                Text(
                  status,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    fontSize: 10,
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  String _placementLabel(BannerAdPlacement p, bool isAr) {
    switch (p) {
      case BannerAdPlacement.homeTop:
        return isAr ? 'أعلى الرئيسية' : 'Home top';
      case BannerAdPlacement.homeMid:
        return isAr ? 'منتصف الرئيسية' : 'Home mid';
      case BannerAdPlacement.homeBottom:
        return isAr ? 'أسفل الرئيسية' : 'Home bottom';
      case BannerAdPlacement.searchTop:
        return isAr ? 'أعلى البحث' : 'Search top';
      case BannerAdPlacement.searchBottom:
        return isAr ? 'أسفل البحث' : 'Search bottom';
      case BannerAdPlacement.drugDetailsTop:
        return isAr ? 'أعلى صفحة الدواء' : 'Drug details top';
      case BannerAdPlacement.drugDetailsBottom:
        return isAr ? 'أسفل صفحة الدواء' : 'Drug details bottom';
      case BannerAdPlacement.betweenSearchResults:
        return isAr ? 'بين نتائج البحث' : 'Between search results';
      case BannerAdPlacement.betweenAlternatives:
        return isAr ? 'بين البدائل' : 'Between alternatives';
      case BannerAdPlacement.otherBottom:
        return isAr ? 'أسفل الصفحة' : 'Bottom banner';
      case BannerAdPlacement.generic:
        return isAr ? 'بنر' : 'Banner';
    }
  }
}
