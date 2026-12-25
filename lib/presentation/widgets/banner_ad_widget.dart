import 'dart:async';
import 'dart:io' show Platform;

import 'package:flutter/material.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:provider/provider.dart';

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

class BannerAdWidget extends StatefulWidget {
  final BannerAdPlacement placement;

  const BannerAdWidget({super.key, this.placement = BannerAdPlacement.generic});

  @override
  State<BannerAdWidget> createState() => _BannerAdWidgetState();
}

class _BannerAdWidgetState extends State<BannerAdWidget> {
  BannerAd? _bannerAd;
  bool _isAdLoaded = false;
  bool _isLoading = false;
  bool _loadFailed = false;
  String? _loadedUnitId;
  bool _syncScheduled = false;
  int _retryCount = 0;
  Timer? _retryTimer;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // The AdConfigProvider is loaded asynchronously. Whenever it notifies a
    // change (config arrived, test mode toggled, placement switched off/on),
    // re-evaluate and load/dispose the banner accordingly.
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

  String _resolveUnitId(AdConfigProvider adConfig) {
    return (Platform.isAndroid
            ? adConfig.bannerAdUnitIdAndroid
            : adConfig.bannerAdUnitIdIos)
        .trim();
  }

  void _syncAd() {
    final adConfig = context.read<AdConfigProvider>();
    final bool shouldShow =
        adConfig.bannerEnabled && _isPlacementEnabled(adConfig);
    if (!shouldShow) {
      _disposeAd();
      return;
    }

    final String unitId = _resolveUnitId(adConfig);
    if (unitId.isEmpty) {
      _disposeAd();
      return;
    }

    // Same unit is already loading or loaded — keep it.
    if (_loadedUnitId == unitId && (_bannerAd != null || _isLoading)) {
      return;
    }

    // A load for this unit just failed; wait for the scheduled retry instead
    // of re-requesting on every provider notification.
    if (_loadedUnitId == unitId && _loadFailed) {
      return;
    }

    _loadAd(unitId);
  }

  void _loadAd(String unitId) {
    _retryTimer?.cancel();
    _disposeCurrentAd(keepRetryCount: true);
    _loadedUnitId = unitId;
    _isLoading = true;
    _loadFailed = false;

    final BannerAd banner = BannerAd(
      adUnitId: unitId,
      request: const AdRequest(),
      size: AdSize.banner,
      listener: BannerAdListener(
        onAdLoaded: (Ad ad) {
          if (!mounted) {
            ad.dispose();
            return;
          }
          debugPrint('BannerAd loaded (${widget.placement.name})');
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
          if (!mounted) return;
          if (identical(_bannerAd, ad)) {
            _bannerAd = null;
          }
          setState(() {
            _isAdLoaded = false;
            _isLoading = false;
            _loadFailed = true;
          });
          _scheduleRetry();
        },
      ),
    );
    _bannerAd = banner;
    banner.load();
  }

  void _scheduleRetry() {
    if (_retryCount >= 3) return;
    _retryTimer?.cancel();
    final int delaySeconds = 15 * (_retryCount + 1);
    _retryTimer = Timer(Duration(seconds: delaySeconds), () {
      if (!mounted) return;
      _retryCount += 1;
      final adConfig = context.read<AdConfigProvider>();
      if (!(adConfig.bannerEnabled && _isPlacementEnabled(adConfig))) return;
      final String unitId = _resolveUnitId(adConfig);
      if (unitId.isEmpty) return;
      _loadAd(unitId);
    });
  }

  void _disposeCurrentAd({bool keepRetryCount = false}) {
    _bannerAd?.dispose();
    _bannerAd = null;
    _isAdLoaded = false;
    _isLoading = false;
    _loadFailed = false;
    _loadedUnitId = null;
    if (!keepRetryCount) {
      _retryCount = 0;
    }
  }

  void _disposeAd() {
    _retryTimer?.cancel();
    _retryTimer = null;
    _disposeCurrentAd();
  }

  bool _isPlacementEnabled(AdConfigProvider adConfig) {
    switch (widget.placement) {
      case BannerAdPlacement.homeTop:
        return adConfig.homeTopEnabled;
      case BannerAdPlacement.homeMid:
        return adConfig.homeMidEnabled;
      case BannerAdPlacement.homeBottom:
        return adConfig.homeBottomEnabled;
      case BannerAdPlacement.searchTop:
      case BannerAdPlacement.searchBottom:
        return adConfig.searchBottomEnabled;
      case BannerAdPlacement.drugDetailsTop:
        return adConfig.drugDetailsTopEnabled;
      case BannerAdPlacement.drugDetailsBottom:
        return adConfig.drugDetailsBottomEnabled;
      case BannerAdPlacement.betweenSearchResults:
        return adConfig.betweenSearchResultsEnabled;
      case BannerAdPlacement.betweenAlternatives:
        return adConfig.betweenAlternativesEnabled;
      case BannerAdPlacement.otherBottom:
        return adConfig.otherBottomEnabled;
      case BannerAdPlacement.generic:
        return true;
    }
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
    final bool shouldShow =
        adConfig.bannerEnabled && _isPlacementEnabled(adConfig);
    if (!shouldShow) return const SizedBox.shrink();

    if (_isAdLoaded && _bannerAd != null) {
      return Container(
        alignment: Alignment.center,
        width: _bannerAd!.size.width.toDouble(),
        height: _bannerAd!.size.height.toDouble(),
        child: AdWidget(ad: _bannerAd!),
      );
    }

    // While a test-mode banner is loading (or if Google's test ad failed to
    // load, e.g. no Play Services / offline), show a visible test slot so the
    // placement can still be verified. Never shown for production ads.
    if (adConfig.bannerTestMode) {
      return _TestBannerFallback(
        placement: widget.placement,
        failed: _loadFailed,
      );
    }

    return const SizedBox.shrink();
  }
}

class _TestBannerFallback extends StatelessWidget {
  const _TestBannerFallback({required this.placement, required this.failed});

  final BannerAdPlacement placement;
  final bool failed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool isAr = Localizations.localeOf(context).languageCode == 'ar';
    final String placementLabel = _placementLabel(placement, isAr);
    final String status =
        failed
            ? (isAr
                ? 'تعذر تحميل إعلان Google التجريبي — تحقق من الإنترنت وخدمات Google Play'
                : 'Google test ad failed to load — check internet & Google Play services')
            : (isAr
                ? 'جارٍ تحميل إعلان Google التجريبي…'
                : 'Loading Google test ad…');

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
