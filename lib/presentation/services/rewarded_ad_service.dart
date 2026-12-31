import 'dart:async';

import 'package:applovin_max/applovin_max.dart';
import 'package:flutter/foundation.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:mediswitch/domain/entities/ad_placement_config.dart';
import 'package:mediswitch/presentation/bloc/ad_config_provider.dart';

/// Service for managing Rewarded Ads (AdMob or AppLovin MAX, as configured in
/// the admin Ads Control Center for the `app_rewarded` placement).
class RewardedAdService {
  RewardedAd? _rewardedAd;
  bool _isAdmobLoaded = false;
  bool _isAppLovinReady = false;
  String? _loadedSignature;
  Completer<RewardItem?>? _rewardCompleter;
  final AdConfigProvider _configProvider;

  RewardedAdService(this._configProvider);

  AdPlacementConfig? get _placement =>
      _configProvider.placementByKey('app_rewarded');

  /// Load a rewarded ad
  Future<void> loadAd() async {
    final placement = _placement;
    if (placement == null || !_configProvider.canDisplayPlacement(placement)) {
      debugPrint('Rewarded ads are disabled');
      return;
    }
    final unitId = _configProvider.resolveUnitId(placement);
    if (unitId == null || unitId.isEmpty) {
      debugPrint('Rewarded ad has no unit ID for this provider/platform');
      return;
    }
    final signature = '${placement.provider}|$unitId';
    if (signature == _loadedSignature &&
        (_isAdmobLoaded || _isAppLovinReady)) {
      return;
    }
    _disposeCurrent();
    _loadedSignature = signature;

    if (placement.provider == 'applovin') {
      AppLovinMAX.setRewardedAdListener(
        RewardedAdListener(
          onAdLoadedCallback: (ad) {
            debugPrint('Rewarded ad (AppLovin) loaded successfully');
            _isAppLovinReady = true;
          },
          onAdLoadFailedCallback: (adUnitId, error) {
            debugPrint('Rewarded ad (AppLovin) failed to load: $error');
            _isAppLovinReady = false;
            _completeReward(null);
          },
          onAdDisplayedCallback: (ad) {},
          onAdDisplayFailedCallback: (ad, error) {
            debugPrint('Rewarded ad (AppLovin) failed to show: $error');
            _isAppLovinReady = false;
            _completeReward(null);
          },
          onAdClickedCallback: (ad) {},
          onAdHiddenCallback: (ad) {
            debugPrint('Rewarded ad (AppLovin) dismissed');
            _isAppLovinReady = false;
            _completeReward(null);
            loadAd();
          },
          onAdReceivedRewardCallback: (ad, reward) {
            debugPrint(
              'User earned reward: ${reward.amount} ${reward.label}',
            );
            _completeReward(RewardItem(reward.amount, reward.label));
          },
        ),
      );
      AppLovinMAX.loadRewardedAd(unitId);
      return;
    }

    if (placement.provider != 'admob') return;

    debugPrint('Loading rewarded ad with unit ID: $unitId');
    try {
      await RewardedAd.load(
        adUnitId: unitId,
        request: const AdRequest(),
        rewardedAdLoadCallback: RewardedAdLoadCallback(
          onAdLoaded: (ad) {
            if (_loadedSignature != signature) {
              ad.dispose();
              return;
            }
            debugPrint('Rewarded ad loaded successfully');
            _rewardedAd = ad;
            _isAdmobLoaded = true;

            // Set up full screen content callback
            _rewardedAd!.fullScreenContentCallback = FullScreenContentCallback(
              onAdShowedFullScreenContent: (ad) {
                debugPrint('Rewarded ad showed full screen content');
              },
              onAdDismissedFullScreenContent: (ad) {
                debugPrint('Rewarded ad dismissed');
                ad.dispose();
                _rewardedAd = null;
                _isAdmobLoaded = false;
                // Preload next ad
                loadAd();
              },
              onAdFailedToShowFullScreenContent: (ad, error) {
                debugPrint('Rewarded ad failed to show: $error');
                ad.dispose();
                _rewardedAd = null;
                _isAdmobLoaded = false;
              },
            );
          },
          onAdFailedToLoad: (error) {
            debugPrint('Rewarded ad failed to load: $error');
            _rewardedAd = null;
            _isAdmobLoaded = false;
          },
        ),
      );
    } catch (e) {
      debugPrint('Error loading rewarded ad: $e');
      _isAdmobLoaded = false;
    }
  }

  /// Show the rewarded ad and return the reward
  /// Returns Future<RewardItem?> - null if ad wasn't shown or user closed early
  Future<RewardItem?> showAd() async {
    final placement = _placement;
    if (placement == null || !_configProvider.canDisplayPlacement(placement)) {
      debugPrint('Rewarded ad not available (disabled by config)');
      return null;
    }
    final unitId = _configProvider.resolveUnitId(placement);
    if (unitId == null || unitId.isEmpty) {
      debugPrint('Rewarded ad not available (no unit ID)');
      return null;
    }

    if (placement.provider == 'applovin') {
      if (!_isAppLovinReady) {
        debugPrint('Rewarded ad (AppLovin) not ready');
        await loadAd();
        return null;
      }
      _isAppLovinReady = false;
      final completer = Completer<RewardItem?>();
      _rewardCompleter = completer;
      try {
        AppLovinMAX.showRewardedAd(unitId);
      } catch (e) {
        debugPrint('Error showing rewarded ad: $e');
        _completeReward(null);
      }
      return completer.future.timeout(
        const Duration(minutes: 10),
        onTimeout: () {
          _completeReward(null);
          return null;
        },
      );
    }

    if (!_isAdmobLoaded || _rewardedAd == null) {
      debugPrint('Rewarded ad not ready');
      await loadAd();
      return null;
    }

    RewardItem? reward;

    try {
      await _rewardedAd!.show(
        onUserEarnedReward: (ad, rewardItem) {
          debugPrint(
            'User earned reward: ${rewardItem.amount} ${rewardItem.type}',
          );
          reward = rewardItem;
        },
      );
    } catch (e) {
      debugPrint('Error showing rewarded ad: $e');
    }

    return reward;
  }

  void _completeReward(RewardItem? reward) {
    final completer = _rewardCompleter;
    _rewardCompleter = null;
    if (completer != null && !completer.isCompleted) {
      completer.complete(reward);
    }
  }

  /// Check if ad is ready to show
  bool get isAdReady {
    final placement = _placement;
    if (placement == null || !_configProvider.canDisplayPlacement(placement)) {
      return false;
    }
    if (placement.provider == 'applovin') return _isAppLovinReady;
    return _isAdmobLoaded && _rewardedAd != null;
  }

  void _disposeCurrent() {
    _rewardedAd?.dispose();
    _rewardedAd = null;
    _isAdmobLoaded = false;
    _isAppLovinReady = false;
    _loadedSignature = null;
  }

  /// Dispose the ad
  void dispose() {
    _completeReward(null);
    _disposeCurrent();
  }
}

/// Reward types available in the app
enum RewardType { unlockPremium24h, removeAds1h, pdfExport, extraFavorite }

/// Extension to get reward display info
extension RewardTypeExtension on RewardType {
  String get title {
    switch (this) {
      case RewardType.unlockPremium24h:
        return 'Unlock Premium (24 hours)';
      case RewardType.removeAds1h:
        return 'Remove Ads (1 hour)';
      case RewardType.pdfExport:
        return 'Export PDF (1 time)';
      case RewardType.extraFavorite:
        return 'Extra Favorite Slot';
    }
  }

  String get titleAr {
    switch (this) {
      case RewardType.unlockPremium24h:
        return 'فتح المميزات (24 ساعة)';
      case RewardType.removeAds1h:
        return 'إزالة الإعلانات (ساعة واحدة)';
      case RewardType.pdfExport:
        return 'تصدير PDF (مرة واحدة)';
      case RewardType.extraFavorite:
        return 'خانة مفضلة إضافية';
    }
  }

  String get description {
    switch (this) {
      case RewardType.unlockPremium24h:
        return 'Get full access to all premium features for 24 hours';
      case RewardType.removeAds1h:
        return 'Enjoy ad-free experience for 1 hour';
      case RewardType.pdfExport:
        return 'Export drug information as PDF';
      case RewardType.extraFavorite:
        return 'Add one more drug to your favorites';
    }
  }

  String get descriptionAr {
    switch (this) {
      case RewardType.unlockPremium24h:
        return 'احصل على وصول كامل لجميع المميزات لمدة 24 ساعة';
      case RewardType.removeAds1h:
        return 'استمتع بتجربة بدون إعلانات لمدة ساعة واحدة';
      case RewardType.pdfExport:
        return 'قم بتصدير معلومات الدواء كملف PDF';
      case RewardType.extraFavorite:
        return 'أضف دواء إضافي واحد إلى مفضلاتك';
    }
  }

  String get icon {
    switch (this) {
      case RewardType.unlockPremium24h:
        return '💎';
      case RewardType.removeAds1h:
        return '🚫';
      case RewardType.pdfExport:
        return '📄';
      case RewardType.extraFavorite:
        return '⭐';
    }
  }
}
