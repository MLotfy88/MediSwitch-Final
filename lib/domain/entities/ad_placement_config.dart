/// Rich ad placement / provider configuration returned by the worker's
/// `GET /api/ads/public?surface=app` endpoint.
///
/// Everything the mobile ad runtime needs is contained here: which network
/// serves a placement (AdMob or AppLovin MAX), whether it is active right now,
/// which unit ID to use per platform, test mode, schedule, frequency caps and
/// display options. Legacy `/api/config` payloads are converted into the same
/// shape by [AdMobConfigModel] so widgets only deal with one model.

class AdScheduleConfig {
  final String startAt;
  final String endAt;
  final List<int> days;
  final int? startHour;
  final int? endHour;

  const AdScheduleConfig({
    this.startAt = '',
    this.endAt = '',
    this.days = const [0, 1, 2, 3, 4, 5, 6],
    this.startHour,
    this.endHour,
  });

  factory AdScheduleConfig.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const AdScheduleConfig();
    final rawDays = json['days'];
    final List<int> days = rawDays is List
        ? rawDays
            .map((d) => int.tryParse(d.toString()))
            .whereType<int>()
            .where((d) => d >= 0 && d <= 6)
            .toSet()
            .toList()
        : <int>[];
    return AdScheduleConfig(
      startAt: (json['startAt'] ?? '').toString(),
      endAt: (json['endAt'] ?? '').toString(),
      days: days.isEmpty ? const [0, 1, 2, 3, 4, 5, 6] : (days..sort()),
      startHour: _parseHour(json['startHour']),
      endHour: _parseHour(json['endHour']),
    );
  }

  static int? _parseHour(dynamic value) {
    if (value == null || value.toString().isEmpty) return null;
    final n = int.tryParse(value.toString());
    if (n == null || n < 0 || n > 23) return null;
    return n;
  }

  bool get hasTimeWindow {
    if (startAt.isNotEmpty || endAt.isNotEmpty) return true;
    if (days.length != 7) return true;
    return startHour != null && endHour != null && startHour != endHour;
  }

  /// Mirrors the web runtime (components/AutoAds.jsx) evaluation rules.
  /// Day indexes use JavaScript `getDay()` semantics (0 = Sunday .. 6 = Saturday).
  bool isActiveAt(DateTime now) {
    if (startAt.isNotEmpty) {
      final start = DateTime.tryParse(startAt);
      if (start != null && now.isBefore(start)) return false;
    }
    if (endAt.isNotEmpty) {
      final end = DateTime.tryParse(endAt);
      if (end != null && now.isAfter(end)) return false;
    }
    if (days.isNotEmpty && !days.contains(now.weekday % 7)) return false;
    if (startHour != null &&
        endHour != null &&
        startHour != endHour) {
      final hour = now.hour;
      if (startHour! < endHour!) {
        if (hour < startHour! || hour >= endHour!) return false;
      } else if (!(hour >= startHour! || hour < endHour!)) {
        // Window wraps past midnight, e.g. 22 -> 04.
        return false;
      }
    }
    return true;
  }
}

class AdFrequencyConfig {
  final int everyN;
  final int perSession;
  final int minIntervalSec;
  final int maxPerPage;

  const AdFrequencyConfig({
    this.everyN = 0,
    this.perSession = 0,
    this.minIntervalSec = 0,
    this.maxPerPage = 0,
  });

  factory AdFrequencyConfig.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const AdFrequencyConfig();
    int read(String key) => int.tryParse((json[key] ?? '').toString()) ?? 0;
    return AdFrequencyConfig(
      everyN: read('everyN'),
      perSession: read('perSession'),
      minIntervalSec: read('minIntervalSec'),
      maxPerPage: read('maxPerPage'),
    );
  }
}

class AdPlacementConfig {
  final String key;
  final String name;
  final String format; // banner, interstitial, rewarded, auto
  final String? provider; // admob, applovin, ...
  final bool active;
  final bool enabled;
  final String inactiveReason;
  final bool testMode;
  final bool providerTestMode;
  final String unitAndroid;
  final String unitIos;
  final String deviceTargeting;
  final AdScheduleConfig schedule;
  final AdFrequencyConfig frequency;
  final Map<String, dynamic> options;
  final int priority;

  const AdPlacementConfig({
    required this.key,
    this.name = '',
    required this.format,
    this.provider,
    this.active = false,
    this.enabled = false,
    this.inactiveReason = '',
    this.testMode = false,
    this.providerTestMode = false,
    this.unitAndroid = '',
    this.unitIos = '',
    this.deviceTargeting = 'all',
    this.schedule = const AdScheduleConfig(),
    this.frequency = const AdFrequencyConfig(),
    this.options = const {},
    this.priority = 0,
  });

  factory AdPlacementConfig.fromJson(Map<String, dynamic> json) {
    final unit = json['unit'];
    final options = json['options'];
    return AdPlacementConfig(
      key: (json['key'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      format: (json['format'] ?? 'banner').toString(),
      provider: json['provider'] == null ? null : json['provider'].toString(),
      active: json['active'] == true,
      enabled: json['enabled'] == true,
      inactiveReason: (json['inactiveReason'] ?? '').toString(),
      testMode: json['testMode'] == true,
      providerTestMode: json['providerTestMode'] == true,
      unitAndroid: unit is Map ? (unit['android'] ?? '').toString() : '',
      unitIos: unit is Map ? (unit['ios'] ?? '').toString() : '',
      deviceTargeting: (json['deviceTargeting'] ?? 'all').toString(),
      schedule:
          AdScheduleConfig.fromJson(json['schedule'] is Map ? Map<String, dynamic>.from(json['schedule'] as Map) : null),
      frequency:
          AdFrequencyConfig.fromJson(json['frequency'] is Map ? Map<String, dynamic>.from(json['frequency'] as Map) : null),
      options: options is Map ? Map<String, dynamic>.from(options) : const {},
      priority: int.tryParse((json['priority'] ?? '0').toString()) ?? 0,
    );
  }

  String optionString(String key, [String fallback = '']) {
    final value = options[key];
    if (value == null) return fallback;
    return value.toString();
  }

  bool optionBool(String key, [bool fallback = false]) {
    final value = options[key];
    if (value == null) return fallback;
    if (value is bool) return value;
    return value.toString().toLowerCase() == 'true';
  }

  double optionDouble(String key, [double fallback = 0]) {
    final value = options[key];
    if (value == null) return fallback;
    if (value is num) return value.toDouble();
    return double.tryParse(value.toString()) ?? fallback;
  }
}

/// Public provider credentials / identifiers (never contains admin secrets).
class AdProviderConfig {
  final String slug;
  final String name;
  final bool testMode;
  final Map<String, dynamic> publicConfig;

  const AdProviderConfig({
    required this.slug,
    this.name = '',
    this.testMode = false,
    this.publicConfig = const {},
  });

  factory AdProviderConfig.fromJson(Map<String, dynamic> json) {
    final pub = json['public'];
    return AdProviderConfig(
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      testMode: json['testMode'] == true,
      publicConfig: pub is Map ? Map<String, dynamic>.from(pub) : const {},
    );
  }

  String string(String key) => (publicConfig[key] ?? '').toString().trim();
}
