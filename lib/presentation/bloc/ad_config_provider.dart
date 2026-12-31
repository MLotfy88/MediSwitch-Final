import 'dart:async';

import 'package:applovin_max/applovin_max.dart';
import 'package:flutter/foundation.dart';
import 'package:mediswitch/core/di/locator.dart';
import 'package:mediswitch/core/usecases/usecase.dart';
import 'package:mediswitch/domain/entities/ad_placement_config.dart';
import 'package:mediswitch/domain/entities/admob_config_entity.dart';
import 'package:mediswitch/domain/usecases/get_admob_config.dart';

/// Provider for managing ad configuration state.
///
/// Fetches `/api/ads/public?surface=app` (with legacy `/api/config` fallback),
/// exposes rich per-placement provider/unit/schedule/frequency rules, and
/// initialises the AppLovin MAX SDK when an AppLovin provider with an SDK key
/// is enabled in the admin dashboard.
class AdConfigProvider extends ChangeNotifier {
  final GetAdMobConfig _getAdMobConfig;

  AdMobConfigEntity? _config;
  bool _isLoading = false;
  String? _error;

  // ----- AppLovin MAX state -----
  bool _appLovinReady = false;
  String _appLovinKeyAttempted = '';

  // ----- Session frequency caps (reset on app restart) -----
  final Map<String, int> _sessionImpressions = <String, int>{};
  final Map<String, DateTime> _lastImpression = <String, DateTime>{};

  // ----- Schedule ticker (only runs when a placement has a time window) -----
  Timer? _scheduleTimer;
  String _scheduleSignature = '';

  AdConfigProvider({GetAdMobConfig? getAdMobConfig})
    : _getAdMobConfig = getAdMobConfig ?? locator<GetAdMobConfig>() {
    loadConfig();
  }

  // Getters
  AdMobConfigEntity? get config => _config;
  bool get isLoading => _isLoading;
  String? get error => _error;
  bool get adsEnabled => _config?.adsEnabled ?? false;
  bool get appLovinReady => _appLovinReady;
  List<AdPlacementConfig> get placements =>
      _config?.placements ?? const <AdPlacementConfig>[];

  // Legacy placement getters (kept for existing screens/UI)
  bool get homeTopEnabled => adsEnabled && (_config?.homeTopEnabled ?? true);
  bool get homeMidEnabled => adsEnabled && (_config?.homeMidEnabled ?? true);
  bool get homeBottomEnabled =>
      adsEnabled && (_config?.homeBottomEnabled ?? true);
  bool get searchBottomEnabled =>
      adsEnabled && (_config?.searchBottomEnabled ?? true);
  bool get drugDetailsTopEnabled =>
      adsEnabled && (_config?.drugDetailsTopEnabled ?? true);
  bool get drugDetailsBottomEnabled =>
      adsEnabled && (_config?.drugDetailsBottomEnabled ?? true);
  bool get betweenSearchResultsEnabled =>
      adsEnabled && (_config?.betweenSearchResultsEnabled ?? true);
  bool get betweenAlternativesEnabled =>
      adsEnabled && (_config?.betweenAlternativesEnabled ?? true);
  bool get otherBottomEnabled =>
      adsEnabled && (_config?.otherBottomEnabled ?? true);

  // Granular legacy control getters
  bool get bannerEnabled => adsEnabled && (_config?.bannerEnabled ?? true);
  bool get bannerTestMode => _config?.bannerTestMode ?? false;

  bool get interstitialEnabled =>
      adsEnabled && (_config?.interstitialEnabled ?? true);
  bool get interstitialTestMode => _config?.interstitialTestMode ?? false;

  bool get rewardedEnabled => adsEnabled && (_config?.rewardedEnabled ?? true);
  bool get rewardedTestMode => _config?.rewardedTestMode ?? false;

  bool get nativeEnabled => adsEnabled && (_config?.nativeEnabled ?? true);
  bool get nativeTestMode => _config?.nativeTestMode ?? false;

  // Legacy unit ID getters
  String get bannerAdUnitIdAndroid =>
      bannerTestMode
          ? 'ca-app-pub-3940256099942544/6300978111' // Test ID
          : (_config?.bannerAdUnitIdAndroid ?? '');

  String get bannerAdUnitIdIos =>
      bannerTestMode
          ? 'ca-app-pub-3940256099942544/2934735716' // Test ID
          : (_config?.bannerAdUnitIdIos ?? '');

  String get interstitialAdUnitIdAndroid =>
      interstitialTestMode
          ? 'ca-app-pub-3940256099942544/1033173712' // Test ID
          : (_config?.interstitialAdUnitIdAndroid ?? '');

  String get interstitialAdUnitIdIos =>
      interstitialTestMode
          ? 'ca-app-pub-3940256099942544/4411468910' // Test ID
          : (_config?.interstitialAdUnitIdIos ?? '');

  int get interstitialAdFrequency => _config?.interstitialAdFrequency ?? 10;

  // ==========================================================
  // Rich placement API
  // ==========================================================
  AdPlacementConfig? placementByKey(String key) {
    final c = _config;
    if (c == null) return null;
    return c.placement(key);
  }

  bool isProviderReady(String? slug) {
    if (slug == 'admob') return true;
    if (slug == 'applovin') return _appLovinReady;
    return false;
  }

  bool isScheduleActive(AdPlacementConfig placement, [DateTime? now]) {
    return placement.schedule.isActiveAt(now ?? DateTime.now());
  }

  bool _withinFrequency(AdPlacementConfig placement) {
    final freq = placement.frequency;
    if (freq.perSession > 0 &&
        (_sessionImpressions[placement.key] ?? 0) >= freq.perSession) {
      return false;
    }
    if (freq.minIntervalSec > 0) {
      final last = _lastImpression[placement.key];
      if (last != null &&
          DateTime.now().difference(last).inSeconds < freq.minIntervalSec) {
        return false;
      }
    }
    return true;
  }

  /// True when the placement is enabled, assigned to a ready provider, inside
  /// its schedule and within its session frequency caps.
  bool canDisplayPlacement(AdPlacementConfig? placement) {
    if (placement == null) return false;
    if (!placement.active || !placement.enabled) return false;
    if (placement.provider == null) return false;
    if (!isProviderReady(placement.provider)) return false;
    if (!isScheduleActive(placement)) return false;
    if (!_withinFrequency(placement)) return false;
    return true;
  }

  bool canDisplayKey(String key) => canDisplayPlacement(placementByKey(key));

  /// Effective unit ID for the current platform, honouring test mode:
  /// - AdMob test mode always uses Google's official sample unit IDs.
  /// - AppLovin test mode is driven by test device advertising IDs registered
  ///   in the SDK, so the configured unit ID is used as-is.
  String? resolveUnitId(AdPlacementConfig placement) {
    if (kIsWeb) return null;
    final bool android = defaultTargetPlatform == TargetPlatform.android;
    final bool ios = defaultTargetPlatform == TargetPlatform.iOS;
    if (!android && !ios) return null;

    final String configured =
        (android ? placement.unitAndroid : placement.unitIos).trim();

    if (placement.provider == 'admob' && placement.testMode) {
      switch (placement.format) {
        case 'banner':
          return android
              ? 'ca-app-pub-3940256099942544/6300978111'
              : 'ca-app-pub-3940256099942544/2934735716';
        case 'interstitial':
          return android
              ? 'ca-app-pub-3940256099942544/1033173712'
              : 'ca-app-pub-3940256099942544/4411468910';
        case 'rewarded':
          return android
              ? 'ca-app-pub-3940256099942544/5224354917'
              : 'ca-app-pub-3940256099942544/1712485313';
      }
    }
    if (configured.isEmpty) return null;
    return configured;
  }

  /// Records an impression for session frequency caps.
  void recordImpression(String placementKey) {
    _sessionImpressions[placementKey] =
        (_sessionImpressions[placementKey] ?? 0) + 1;
    _lastImpression[placementKey] = DateTime.now();
  }

  /// Load ad config from API
  Future<void> loadConfig() async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    final result = await _getAdMobConfig(NoParams());

    result.fold(
      (failure) {
        print("AdConfigProvider: Failed to load config: ${failure.message}");
        _error = failure.message;
        _isLoading = false;
        notifyListeners();
      },
      (config) {
        print(
          "AdConfigProvider: Loaded config. Ads enabled: ${config.adsEnabled}, "
          "placements: ${config.placements.length}, providers: "
          "${config.providers.map((p) => p.slug).join(',')}",
        );
        _config = config;
        _isLoading = false;
        _configureScheduleTicker();
        notifyListeners();
        _initAppLovinIfConfigured();
      },
    );
  }

  Future<void> _initAppLovinIfConfigured() async {
    if (kIsWeb) return;
    if (defaultTargetPlatform != TargetPlatform.android &&
        defaultTargetPlatform != TargetPlatform.iOS) {
      return;
    }
    final provider = _config?.provider('applovin');
    final sdkKey = provider?.string('sdk_key') ?? '';
    if (sdkKey.isEmpty) {
      _appLovinReady = false;
      return;
    }
    if (_appLovinKeyAttempted == sdkKey && _appLovinReady) return;
    _appLovinKeyAttempted = sdkKey;
    try {
      final rawIds = provider?.string('test_device_ids') ?? '';
      final ids =
          rawIds
              .split(RegExp(r'[,\s]+'))
              .map((s) => s.trim())
              .where((s) => s.isNotEmpty)
              .toList();
      if (ids.isNotEmpty) {
        AppLovinMAX.setTestDeviceAdvertisingIds(ids);
      }
      await AppLovinMAX.initialize(sdkKey);
      _appLovinReady = true;
      print('AdConfigProvider: AppLovin MAX initialized.');
      notifyListeners();
    } catch (e) {
      _appLovinReady = false;
      print('AdConfigProvider: AppLovin MAX init failed: $e');
      notifyListeners();
    }
  }

  // ==========================================================
  // Schedule ticker
  // ==========================================================
  String _computeScheduleSignature(DateTime now) {
    final buffer = StringBuffer();
    for (final p in placements) {
      if (!p.schedule.hasTimeWindow) continue;
      buffer
        ..write(p.key)
        ..write(':')
        ..write(p.schedule.isActiveAt(now))
        ..write('|');
    }
    return buffer.toString();
  }

  void _configureScheduleTicker() {
    _scheduleTimer?.cancel();
    _scheduleTimer = null;
    final hasWindow = placements.any((p) => p.schedule.hasTimeWindow);
    if (!hasWindow) {
      _scheduleSignature = '';
      return;
    }
    _scheduleSignature = _computeScheduleSignature(DateTime.now());
    _scheduleTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      final next = _computeScheduleSignature(DateTime.now());
      if (next != _scheduleSignature) {
        _scheduleSignature = next;
        notifyListeners();
      }
    });
  }

  /// Refresh config from API
  Future<void> refreshConfig() async {
    await loadConfig();
  }

  @override
  void dispose() {
    _scheduleTimer?.cancel();
    super.dispose();
  }
}
