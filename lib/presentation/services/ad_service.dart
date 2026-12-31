import 'dart:async';

import 'package:applovin_max/applovin_max.dart';
import 'package:flutter/foundation.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:mediswitch/core/di/locator.dart';
import 'package:mediswitch/domain/entities/ad_placement_config.dart';
import 'package:mediswitch/presentation/bloc/ad_config_provider.dart';

class AdService {
  InterstitialAd? _interstitialAd;
  int _usageCounter = 0;
  bool _isAdmobLoaded = false;
  bool _isAppLovinLoaded = false;

  /// provider|unitId currently being loaded or loaded.
  String? _loadedSignature;
  bool _loadInFlight = false;

  AdService() {
    // Listen to config changes to retry loading if ads become enabled.
    try {
      locator<AdConfigProvider>().addListener(_onConfigChanged);
      _onConfigChanged(); // Initial check
    } catch (e) {
      print("AdService: Error attaching listener to AdConfigProvider: $e");
    }
  }

  AdConfigProvider get _config => locator<AdConfigProvider>();

  void _onConfigChanged() {
    try {
      _syncLoad();
    } catch (e) {
      print("AdService: Error in _onConfigChanged: $e");
    }
  }

  void _syncLoad() {
    final config = _config;
    final placement = config.placementByKey('app_interstitial');
    if (placement == null || !config.canDisplayPlacement(placement)) {
      _disposeAd();
      return;
    }
    final unitId = config.resolveUnitId(placement);
    if (unitId == null || unitId.isEmpty) {
      _disposeAd();
      return;
    }
    final signature = '${placement.provider}|$unitId';
    if (signature == _loadedSignature &&
        (_isAdmobLoaded || _isAppLovinLoaded || _loadInFlight)) {
      return;
    }
    _disposeAd();
    _loadInterstitialAd(placement, unitId, signature);
  }

  void _disposeAd() {
    _interstitialAd?.dispose();
    _interstitialAd = null;
    _isAdmobLoaded = false;
    _isAppLovinLoaded = false;
    _loadedSignature = null;
    _loadInFlight = false;
  }

  void _loadInterstitialAd(
    AdPlacementConfig placement,
    String unitId,
    String signature,
  ) {
    if (placement.provider == 'applovin') {
      _loadInFlight = true;
      _loadedSignature = signature;
      AppLovinMAX.setInterstitialListener(
        InterstitialListener(
          onAdLoadedCallback: (ad) {
            if (_loadedSignature != signature) return;
            _isAppLovinLoaded = true;
            _loadInFlight = false;
            debugPrint('AdService: AppLovin interstitial loaded.');
          },
          onAdLoadFailedCallback: (adUnitId, error) {
            if (_loadedSignature != signature) return;
            _isAppLovinLoaded = false;
            _loadInFlight = false;
            debugPrint('AdService: AppLovin interstitial failed: $error');
          },
          onAdDisplayedCallback: (ad) {},
          onAdDisplayFailedCallback: (ad, error) {
            debugPrint('AdService: AppLovin interstitial display failed: $error');
            _isAppLovinLoaded = false;
            _reloadCurrent();
          },
          onAdClickedCallback: (ad) {},
          onAdHiddenCallback: (ad) {
            _isAppLovinLoaded = false;
            _reloadCurrent();
          },
        ),
      );
      AppLovinMAX.loadInterstitial(unitId);
      return;
    }

    if (placement.provider != 'admob') return;
    _loadInFlight = true;
    _loadedSignature = signature;
    InterstitialAd.load(
      adUnitId: unitId,
      request: const AdRequest(),
      adLoadCallback: InterstitialAdLoadCallback(
        onAdLoaded: (InterstitialAd ad) {
          if (_loadedSignature != signature) {
            ad.dispose();
            return;
          }
          debugPrint('AdService: InterstitialAd loaded.');
          _interstitialAd = ad;
          _isAdmobLoaded = true;
          _loadInFlight = false;
          ad.setImmersiveMode(true);
        },
        onAdFailedToLoad: (LoadAdError error) {
          if (_loadedSignature != signature) return;
          debugPrint('AdService: InterstitialAd failed to load: $error');
          _interstitialAd = null;
          _isAdmobLoaded = false;
          _loadInFlight = false;
        },
      ),
    );
  }

  void _reloadCurrent() {
    _loadedSignature = null;
    _syncLoad();
  }

  void incrementUsageCounterAndShowAdIfNeeded() {
    final config = _config;
    final placement = config.placementByKey('app_interstitial');
    if (placement == null || !config.canDisplayPlacement(placement)) return;
    final unitId = config.resolveUnitId(placement);
    if (unitId == null || unitId.isEmpty) return;

    _usageCounter++;
    final int everyN =
        placement.frequency.everyN > 0 ? placement.frequency.everyN : 10;
    if (_usageCounter >= everyN) {
      _usageCounter = 0;
      unawaited(_showInterstitialAd(placement, unitId));
    }
  }

  Future<void> _showInterstitialAd(
    AdPlacementConfig placement,
    String unitId,
  ) async {
    if (placement.provider == 'applovin') {
      bool ready = _isAppLovinLoaded;
      if (!ready) {
        try {
          ready = await AppLovinMAX.isInterstitialReady(unitId) ?? false;
        } catch (_) {
          ready = false;
        }
      }
      if (ready) {
        _isAppLovinLoaded = false;
        AppLovinMAX.showInterstitial(unitId);
      } else {
        debugPrint('AdService: AppLovin interstitial not ready yet.');
        _reloadCurrent();
      }
      return;
    }

    if (_isAdmobLoaded && _interstitialAd != null) {
      _interstitialAd!.fullScreenContentCallback = FullScreenContentCallback(
        onAdDismissedFullScreenContent: (InterstitialAd ad) {
          debugPrint('AdService: InterstitialAd dismissed.');
          ad.dispose();
          _isAdmobLoaded = false;
          _reloadCurrent(); // Load the next one
        },
        onAdFailedToShowFullScreenContent: (InterstitialAd ad, AdError error) {
          debugPrint('AdService: InterstitialAd failed to show: $error');
          ad.dispose();
          _isAdmobLoaded = false;
          _reloadCurrent(); // Retry load
        },
      );
      _interstitialAd!.show();
      _interstitialAd = null; // Cleared; disposed on dismiss
    } else {
      debugPrint('AdService: InterstitialAd not ready yet.');
      _reloadCurrent(); // Try loading again for next time
    }
  }

  void dispose() {
    _disposeAd();
    try {
      locator<AdConfigProvider>().removeListener(_onConfigChanged);
    } catch (_) {}
  }
}
