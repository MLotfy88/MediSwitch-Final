import 'package:equatable/equatable.dart';

import 'ad_placement_config.dart';

class AdMobConfigEntity extends Equatable {
  final String admobAppIdAndroid;
  final String admobAppIdIos;
  final String bannerAdUnitIdAndroid;
  final String bannerAdUnitIdIos;
  final String interstitialAdUnitIdAndroid;
  final String interstitialAdUnitIdIos;
  final String rewardedAdUnitIdAndroid;
  final String rewardedAdUnitIdIos;
  final bool adsEnabled;
  final bool testAdsEnabled;
  final bool bannerEnabled;
  final bool bannerTestMode;
  final bool interstitialEnabled;
  final bool interstitialTestMode;
  final bool rewardedEnabled;
  final bool rewardedTestMode;
  final bool nativeEnabled;
  final bool nativeTestMode;
  final bool homeTopEnabled;
  final bool homeMidEnabled;
  final bool homeBottomEnabled;
  final bool searchBottomEnabled;
  final bool drugDetailsTopEnabled;
  final bool drugDetailsBottomEnabled;
  final bool betweenSearchResultsEnabled;
  final bool betweenAlternativesEnabled;
  final bool otherBottomEnabled;
  final int interstitialAdFrequency; // e.g., show after every N uses

  /// Rich multi-provider data from `/api/ads/public?surface=app`. Legacy
  /// `/api/config` responses are normalised into the same list by the model.
  final List<AdPlacementConfig> placements;
  final List<AdProviderConfig> providers;

  const AdMobConfigEntity({
    required this.admobAppIdAndroid,
    required this.admobAppIdIos,
    required this.bannerAdUnitIdAndroid,
    required this.bannerAdUnitIdIos,
    required this.interstitialAdUnitIdAndroid,
    required this.interstitialAdUnitIdIos,
    required this.rewardedAdUnitIdAndroid,
    required this.rewardedAdUnitIdIos,
    required this.adsEnabled,
    required this.testAdsEnabled,
    required this.bannerEnabled,
    required this.bannerTestMode,
    required this.interstitialEnabled,
    required this.interstitialTestMode,
    required this.rewardedEnabled,
    required this.rewardedTestMode,
    required this.nativeEnabled,
    required this.nativeTestMode,
    required this.homeTopEnabled,
    required this.homeMidEnabled,
    required this.homeBottomEnabled,
    required this.searchBottomEnabled,
    required this.drugDetailsTopEnabled,
    required this.drugDetailsBottomEnabled,
    required this.betweenSearchResultsEnabled,
    required this.betweenAlternativesEnabled,
    required this.otherBottomEnabled,
    required this.interstitialAdFrequency,
    this.placements = const [],
    this.providers = const [],
  });

  AdProviderConfig? provider(String slug) {
    for (final p in providers) {
      if (p.slug == slug) return p;
    }
    return null;
  }

  AdPlacementConfig? placement(String key) {
    for (final p in placements) {
      if (p.key == key) return p;
    }
    return null;
  }

  // Default empty state
  factory AdMobConfigEntity.empty() {
    return const AdMobConfigEntity(
      admobAppIdAndroid: '',
      admobAppIdIos: '',
      bannerAdUnitIdAndroid: '',
      bannerAdUnitIdIos: '',
      interstitialAdUnitIdAndroid: '',
      interstitialAdUnitIdIos: '',
      rewardedAdUnitIdAndroid: '',
      rewardedAdUnitIdIos: '',
      adsEnabled: false,
      testAdsEnabled: true,
      bannerEnabled: true,
      bannerTestMode: false,
      interstitialEnabled: true,
      interstitialTestMode: false,
      rewardedEnabled: true,
      rewardedTestMode: false,
      nativeEnabled: true,
      nativeTestMode: false,
      homeTopEnabled: true,
      homeMidEnabled: true,
      homeBottomEnabled: true,
      searchBottomEnabled: true,
      drugDetailsTopEnabled: true,
      drugDetailsBottomEnabled: true,
      betweenSearchResultsEnabled: false,
      betweenAlternativesEnabled: false,
      otherBottomEnabled: true,
      interstitialAdFrequency: 10, // Default frequency
    );
  }

  @override
  List<Object?> get props => [
    admobAppIdAndroid,
    admobAppIdIos,
    bannerAdUnitIdAndroid,
    bannerAdUnitIdIos,
    interstitialAdUnitIdAndroid,
    interstitialAdUnitIdIos,
    rewardedAdUnitIdAndroid,
    rewardedAdUnitIdIos,
    adsEnabled,
    testAdsEnabled,
    bannerEnabled,
    bannerTestMode,
    interstitialEnabled,
    interstitialTestMode,
    rewardedEnabled,
    rewardedTestMode,
    nativeEnabled,
    nativeTestMode,
    homeTopEnabled,
    homeMidEnabled,
    homeBottomEnabled,
    searchBottomEnabled,
    drugDetailsTopEnabled,
    drugDetailsBottomEnabled,
    betweenSearchResultsEnabled,
    betweenAlternativesEnabled,
    otherBottomEnabled,
    interstitialAdFrequency,
    placements,
    providers,
  ];
}
