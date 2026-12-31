import '../../domain/entities/ad_placement_config.dart';
import '../../domain/entities/admob_config_entity.dart';

class AdMobConfigModel extends AdMobConfigEntity {
  const AdMobConfigModel({
    required super.admobAppIdAndroid,
    required super.admobAppIdIos,
    required super.bannerAdUnitIdAndroid,
    required super.bannerAdUnitIdIos,
    required super.interstitialAdUnitIdAndroid,
    required super.interstitialAdUnitIdIos,
    required super.rewardedAdUnitIdAndroid,
    required super.rewardedAdUnitIdIos,
    required super.adsEnabled,
    required super.testAdsEnabled,
    required super.bannerEnabled,
    required super.bannerTestMode,
    required super.interstitialEnabled,
    required super.interstitialTestMode,
    required super.rewardedEnabled,
    required super.rewardedTestMode,
    required super.nativeEnabled,
    required super.nativeTestMode,
    required super.homeTopEnabled,
    required super.homeMidEnabled,
    required super.homeBottomEnabled,
    required super.searchBottomEnabled,
    required super.drugDetailsTopEnabled,
    required super.drugDetailsBottomEnabled,
    required super.betweenSearchResultsEnabled,
    required super.betweenAlternativesEnabled,
    required super.otherBottomEnabled,
    required super.interstitialAdFrequency,
    super.placements = const [],
    super.providers = const [],
  });

  static bool _parseBool(dynamic val, bool def) {
    if (val == null) return def;
    if (val is bool) return val;
    final s = val.toString().trim().toLowerCase();
    if (s == 'true' || s == '1') return true;
    if (s == 'false' || s == '0') return false;
    return def;
  }

  static Map<String, dynamic> _asMap(dynamic value) {
    if (value is Map) return Map<String, dynamic>.from(value);
    return const {};
  }

  /// Legacy flat `/api/config` payload (kept as fallback when the rich public
  /// ad endpoint is unreachable). Normalises everything into rich placements.
  factory AdMobConfigModel.fromJson(Map<String, dynamic> json) {
    final bool adsEnabled = _parseBool(json['ads_master_enabled'], false);
    final bool testAdsEnabled = _parseBool(json['test_ads_enabled'], true);
    final bool bannerEnabled = _parseBool(json['banner_enabled'], true);
    final bool bannerTestMode = _parseBool(json['banner_test_mode'], false);
    final bool interstitialEnabled = _parseBool(json['interstitial_enabled'], true);
    final bool interstitialTestMode =
        _parseBool(json['interstitial_test_mode'], false);
    final bool rewardedEnabled = _parseBool(json['rewarded_enabled'], true);
    final bool rewardedTestMode = _parseBool(json['rewarded_test_mode'], false);
    final bool nativeEnabled = _parseBool(json['native_enabled'], true);
    final bool nativeTestMode = _parseBool(json['native_test_mode'], false);
    final bool homeTopEnabled = _parseBool(json['ad_placement_home_top'], true);
    final bool homeMidEnabled = _parseBool(json['ad_placement_home_mid'], true);
    final bool homeBottomEnabled =
        _parseBool(json['ad_placement_home_bottom'], true);
    final bool searchBottomEnabled =
        _parseBool(json['ad_placement_search_bottom'], true);
    final bool drugDetailsTopEnabled =
        _parseBool(json['ad_placement_drug_details_top'], true);
    final bool drugDetailsBottomEnabled =
        _parseBool(json['ad_placement_drug_details_bottom'], true);
    final bool betweenSearchResultsEnabled =
        _parseBool(json['ad_placement_between_search_results'], true);
    final bool betweenAlternativesEnabled =
        _parseBool(json['ad_placement_between_alternatives'], true);
    final bool otherBottomEnabled =
        _parseBool(json['ad_placement_other_bottom'], true);
    final int interstitialAdFrequency =
        int.tryParse(json['interstitial_ad_frequency']?.toString() ?? '10') ??
        10;

    final String admobAppIdAndroid =
        json['admob_app_id_android'] as String? ?? '';
    final String admobAppIdIos = json['admob_app_id_ios'] as String? ?? '';
    final String bannerAndroid =
        json['banner_ad_unit_id_android'] as String? ?? '';
    final String bannerIos = json['banner_ad_unit_id_ios'] as String? ?? '';
    final String interstitialAndroid =
        json['interstitial_ad_unit_id_android'] as String? ?? '';
    final String interstitialIos =
        json['interstitial_ad_unit_id_ios'] as String? ?? '';
    final String rewardedAndroid =
        json['rewarded_ad_unit_id_android'] as String? ?? '';
    final String rewardedIos =
        json['rewarded_ad_unit_id_ios'] as String? ?? '';

    AdPlacementConfig banner(String key, bool placementEnabled) {
      return AdPlacementConfig(
        key: key,
        format: 'banner',
        provider: 'admob',
        active: adsEnabled && bannerEnabled && placementEnabled,
        enabled: placementEnabled,
        inactiveReason: adsEnabled && bannerEnabled && placementEnabled
            ? ''
            : (!adsEnabled
                ? 'global_disabled'
                : (!bannerEnabled ? 'surface_disabled' : 'placement_disabled')),
        testMode: bannerTestMode,
        providerTestMode: bannerTestMode,
        unitAndroid: bannerAndroid,
        unitIos: bannerIos,
        deviceTargeting: 'mobile',
        options: const {
          'adSize': 'banner',
          'marginTop': 0,
          'marginBottom': 0,
        },
      );
    }

    final placements = <AdPlacementConfig>[
      banner('app_home_top', homeTopEnabled),
      banner('app_home_mid', homeMidEnabled),
      banner('app_home_bottom', homeBottomEnabled),
      banner('app_search_top', searchBottomEnabled),
      banner('app_search_bottom', searchBottomEnabled),
      banner('app_drug_details_top', drugDetailsTopEnabled),
      banner('app_drug_details_bottom', drugDetailsBottomEnabled),
      banner('app_between_search_results', betweenSearchResultsEnabled),
      banner('app_between_alternatives', betweenAlternativesEnabled),
      banner('app_other_bottom', otherBottomEnabled),
      AdPlacementConfig(
        key: 'app_interstitial',
        format: 'interstitial',
        provider: 'admob',
        active: adsEnabled && interstitialEnabled,
        enabled: interstitialEnabled,
        inactiveReason: adsEnabled && interstitialEnabled
            ? ''
            : (!adsEnabled ? 'global_disabled' : 'placement_disabled'),
        testMode: interstitialTestMode,
        providerTestMode: interstitialTestMode,
        unitAndroid: interstitialAndroid,
        unitIos: interstitialIos,
        deviceTargeting: 'mobile',
        frequency: AdFrequencyConfig(
          everyN: interstitialAdFrequency > 0 ? interstitialAdFrequency : 10,
        ),
      ),
      AdPlacementConfig(
        key: 'app_rewarded',
        format: 'rewarded',
        provider: 'admob',
        active: adsEnabled && rewardedEnabled,
        enabled: rewardedEnabled,
        inactiveReason: adsEnabled && rewardedEnabled
            ? ''
            : (!adsEnabled ? 'global_disabled' : 'placement_disabled'),
        testMode: rewardedTestMode,
        providerTestMode: rewardedTestMode,
        unitAndroid: rewardedAndroid,
        unitIos: rewardedIos,
        deviceTargeting: 'mobile',
      ),
    ];

    return AdMobConfigModel(
      admobAppIdAndroid: admobAppIdAndroid,
      admobAppIdIos: admobAppIdIos,
      bannerAdUnitIdAndroid: bannerAndroid,
      bannerAdUnitIdIos: bannerIos,
      interstitialAdUnitIdAndroid: interstitialAndroid,
      interstitialAdUnitIdIos: interstitialIos,
      rewardedAdUnitIdAndroid: rewardedAndroid,
      rewardedAdUnitIdIos: rewardedIos,
      adsEnabled: adsEnabled,
      testAdsEnabled: testAdsEnabled,
      bannerEnabled: bannerEnabled,
      bannerTestMode: bannerTestMode,
      interstitialEnabled: interstitialEnabled,
      interstitialTestMode: interstitialTestMode,
      rewardedEnabled: rewardedEnabled,
      rewardedTestMode: rewardedTestMode,
      nativeEnabled: nativeEnabled,
      nativeTestMode: nativeTestMode,
      homeTopEnabled: homeTopEnabled,
      homeMidEnabled: homeMidEnabled,
      homeBottomEnabled: homeBottomEnabled,
      searchBottomEnabled: searchBottomEnabled,
      drugDetailsTopEnabled: drugDetailsTopEnabled,
      drugDetailsBottomEnabled: drugDetailsBottomEnabled,
      betweenSearchResultsEnabled: betweenSearchResultsEnabled,
      betweenAlternativesEnabled: betweenAlternativesEnabled,
      otherBottomEnabled: otherBottomEnabled,
      interstitialAdFrequency: interstitialAdFrequency,
      placements: placements,
      providers: [
        AdProviderConfig(
          slug: 'admob',
          name: 'Google AdMob',
          publicConfig: {
            'app_id_android': admobAppIdAndroid,
            'app_id_ios': admobAppIdIos,
          },
        ),
      ],
    );
  }

  /// Rich `/api/ads/public?surface=app` payload from the worker ad control
  /// plane: per-placement provider, units, schedule, frequency and test mode.
  factory AdMobConfigModel.fromPublicJson(Map<String, dynamic> json) {
    final bool enabled = _parseBool(json['enabled'], false);
    final bool globalTest = _parseBool(json['testMode'], false);

    final providers = <AdProviderConfig>[];
    if (json['providers'] is List) {
      for (final raw in json['providers'] as List) {
        final map = _asMap(raw);
        final slug = (map['slug'] ?? '').toString();
        if (slug.isEmpty) continue;
        providers.add(AdProviderConfig.fromJson(map));
      }
    }
    final placements = <AdPlacementConfig>[];
    if (json['placements'] is List) {
      for (final raw in json['placements'] as List) {
        final map = _asMap(raw);
        final key = (map['key'] ?? '').toString();
        if (key.isEmpty) continue;
        placements.add(AdPlacementConfig.fromJson(map));
      }
    }

    AdPlacementConfig? find(String key) {
      for (final p in placements) {
        if (p.key == key) return p;
      }
      return null;
    }

    bool activeOf(String key) => find(key)?.active ?? false;
    AdProviderConfig? admob;
    for (final p in providers) {
      if (p.slug == 'admob') {
        admob = p;
        break;
      }
    }

    AdPlacementConfig? firstBanner;
    AdPlacementConfig? fallbackBanner;
    for (final p in placements) {
      if (p.format != 'banner' || p.provider != 'admob') continue;
      fallbackBanner ??= p;
      if (p.active) {
        firstBanner = p;
        break;
      }
    }
    firstBanner ??= fallbackBanner;
    final interstitial = find('app_interstitial');
    final rewarded = find('app_rewarded');
    final everyN = interstitial?.frequency.everyN ?? 0;

    return AdMobConfigModel(
      admobAppIdAndroid: admob?.string('app_id_android') ?? '',
      admobAppIdIos: admob?.string('app_id_ios') ?? '',
      bannerAdUnitIdAndroid: firstBanner?.unitAndroid ?? '',
      bannerAdUnitIdIos: firstBanner?.unitIos ?? '',
      interstitialAdUnitIdAndroid: interstitial?.unitAndroid ?? '',
      interstitialAdUnitIdIos: interstitial?.unitIos ?? '',
      rewardedAdUnitIdAndroid: rewarded?.unitAndroid ?? '',
      rewardedAdUnitIdIos: rewarded?.unitIos ?? '',
      adsEnabled: enabled,
      testAdsEnabled: globalTest,
      bannerEnabled:
          placements.any((p) => p.format == 'banner' && p.active),
      bannerTestMode: placements.any(
        (p) => p.format == 'banner' && p.active && p.testMode,
      ),
      interstitialEnabled: interstitial?.active ?? false,
      interstitialTestMode: interstitial?.testMode ?? false,
      rewardedEnabled: rewarded?.active ?? false,
      rewardedTestMode: rewarded?.testMode ?? false,
      nativeEnabled: false,
      nativeTestMode: false,
      homeTopEnabled: activeOf('app_home_top'),
      homeMidEnabled: activeOf('app_home_mid'),
      homeBottomEnabled: activeOf('app_home_bottom'),
      searchBottomEnabled: activeOf('app_search_bottom'),
      drugDetailsTopEnabled: activeOf('app_drug_details_top'),
      drugDetailsBottomEnabled: activeOf('app_drug_details_bottom'),
      betweenSearchResultsEnabled: activeOf('app_between_search_results'),
      betweenAlternativesEnabled: activeOf('app_between_alternatives'),
      otherBottomEnabled: activeOf('app_other_bottom'),
      interstitialAdFrequency: everyN > 0 ? everyN : 10,
      placements: placements,
      providers: providers,
    );
  }

  /// Detects the worker's rich public payload so the data source can choose
  /// the right parser/fallback path.
  static bool isPublicSurfacePayload(Map<String, dynamic> json) {
    return json['surface'] == 'app' &&
        json['providers'] is List &&
        json['placements'] is List;
  }

  // toJson might be useful later for caching
  Map<String, dynamic> toJson() {
    return {
      'admob_app_id_android': admobAppIdAndroid,
      'admob_app_id_ios': admobAppIdIos,
      'banner_ad_unit_id_android': bannerAdUnitIdAndroid,
      'banner_ad_unit_id_ios': bannerAdUnitIdIos,
      'interstitial_ad_unit_id_android': interstitialAdUnitIdAndroid,
      'interstitial_ad_unit_id_ios': interstitialAdUnitIdIos,
      'ads_master_enabled': adsEnabled,
      'test_ads_enabled': testAdsEnabled,
      'banner_enabled': bannerEnabled,
      'banner_test_mode': bannerTestMode,
      'interstitial_enabled': interstitialEnabled,
      'interstitial_test_mode': interstitialTestMode,
      'rewarded_enabled': rewardedEnabled,
      'rewarded_test_mode': rewardedTestMode,
      'native_enabled': nativeEnabled,
      'native_test_mode': nativeTestMode,
      'ad_placement_home_top': homeTopEnabled,
      'ad_placement_home_mid': homeMidEnabled,
      'ad_placement_home_bottom': homeBottomEnabled,
      'ad_placement_search_bottom': searchBottomEnabled,
      'ad_placement_drug_details_top': drugDetailsTopEnabled,
      'ad_placement_drug_details_bottom': drugDetailsBottomEnabled,
      'ad_placement_between_search_results': betweenSearchResultsEnabled,
      'ad_placement_between_alternatives': betweenAlternativesEnabled,
      'ad_placement_other_bottom': otherBottomEnabled,
      'interstitial_ad_frequency': interstitialAdFrequency,
    };
  }
}
