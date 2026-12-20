import 'dart:convert';
import 'package:http/http.dart' as http;

import 'package:dartz/dartz.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:mediswitch/core/constants/categories_data.dart';
import 'package:mediswitch/core/di/locator.dart';
import 'package:mediswitch/core/error/failures.dart';
import 'package:mediswitch/core/services/app_config_service.dart';
import 'package:mediswitch/core/services/file_logger_service.dart';
import 'package:mediswitch/core/services/unified_sync_service.dart';
import 'package:mediswitch/core/usecases/usecase.dart';
import 'package:mediswitch/core/utils/category_mapper_helper.dart';
import 'package:mediswitch/data/datasources/local/sqlite_local_data_source.dart';
import 'package:mediswitch/data/models/medicine_model.dart';
import 'package:mediswitch/domain/entities/category_entity.dart';
import 'package:mediswitch/domain/entities/dosage_guidelines.dart';
import 'package:mediswitch/domain/entities/drug_entity.dart';
import 'package:mediswitch/domain/entities/drug_interaction.dart';
import 'package:mediswitch/domain/entities/high_risk_ingredient.dart';
import 'package:mediswitch/domain/repositories/drug_repository.dart'; // Ensure import
import 'package:mediswitch/domain/repositories/interaction_repository.dart';
import 'package:mediswitch/domain/usecases/filter_drugs_by_category.dart';
import 'package:mediswitch/domain/usecases/find_drug_alternatives.dart';
import 'package:mediswitch/domain/usecases/get_categories_with_count.dart';
import 'package:mediswitch/domain/usecases/get_drug_interactions.dart';
import 'package:mediswitch/domain/usecases/get_high_risk_drugs.dart';
import 'package:mediswitch/domain/usecases/get_high_risk_ingredients.dart';
import 'package:mediswitch/domain/usecases/get_last_update_timestamp.dart';
import 'package:mediswitch/domain/usecases/get_recently_updated_drugs.dart';
import 'package:mediswitch/domain/usecases/get_similar_drugs.dart';
import 'package:mediswitch/domain/usecases/search_drugs.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Provider responsible for managing medicine-related state and data.
class MedicineProvider extends ChangeNotifier {
  // Dependencies (Injected via constructor or locator for default values)
  final SearchDrugsUseCase _searchDrugsUseCase;
  final FilterDrugsByCategoryUseCase _filterDrugsByCategoryUseCase;
  final GetCategoriesWithCountUseCase _getCategoriesWithCountUseCase;
  final GetLastUpdateTimestampUseCase _getLastUpdateTimestampUseCase;
  final GetRecentlyUpdatedDrugsUseCase _getRecentlyUpdatedDrugsUseCase;

  final GetHighRiskIngredientsUseCase _getHighRiskIngredientsUseCase;
  final GetHighRiskDrugsUseCase _getHighRiskDrugsUseCase; // Added
  final InteractionRepository _interactionRepository; // Added
  final SqliteLocalDataSource _localDataSource;
  final DrugRepository _drugRepository;

  // Logger
  final FileLoggerService _logger = locator<FileLoggerService>();

  // State
  final List<DrugEntity> _allDrugs = [];
  List<DrugEntity> _searchResults = [];
  // _newDrugs is mapped to _recentlyUpdatedDrugs via getter for backward compatibility
  List<DrugEntity> _recentlyUpdatedDrugs = [];
  List<DrugEntity> _popularDrugs = [];
  Set<int> _popularDrugIds = {}; // Set of IDs for O(1) popular lookup
  List<DrugEntity> _highRiskDrugs = [];

  // DRUGS list for reference, but we primarily use INGREDIENTS for UI
  List<DrugEntity> _foodInteractionDrugs = [];

  List<HighRiskIngredient> _highRiskIngredients = [];
  List<HighRiskIngredient> _foodInteractionIngredients =
      []; // Deduplicated for UI

  final List<DrugEntity> _favorites = []; // List of full entities
  final Set<String> _favoriteIds = {}; // Set of IDs for O(1) lookup
  Set<int> _newDrugIds = {}; // For O(1) new lookup (Last 50 IDs)
  Set<int> _sponsoredDrugIds = {}; // For O(1) sponsored lookup
  List<DrugEntity> _recentlyViewedDrugs = []; // New list for visited drugs

  List<DrugEntity> _filteredMedicines = [];
  List<CategoryEntity> _categories = [];

  bool _isLoading = false;
  bool _isLoadingMore = false;
  bool _isInitialLoadComplete = false;
  String _error = '';
  int? _lastUpdateTimestamp;
  bool _isSyncing = false; // Manual sync state

  // Pagination & Filters State
  String _searchQuery = '';
  String _selectedCategory = '';
  String _selectedDosageForm = '';
  RangeValues? _selectedPriceRange;
  int _currentPage = 0;
  final int _pageSize = 8; // Request: Load 8 drugs at a time
  final int _initialPageSize = 8;
  bool _hasMoreItems = true;

  // Constants
  static const double _defaultMinPrice = 0;
  static const double _defaultMaxPrice = 10000;
  static const String _historyKey = 'recently_viewed_drugs';

  // Getters
  List<DrugEntity> get allDrugs => _allDrugs;
  List<DrugEntity> get searchResults => _searchResults;
  List<DrugEntity> get newDrugs => _recentlyUpdatedDrugs;
  List<DrugEntity> get recentlyUpdatedDrugs => _recentlyUpdatedDrugs;
  List<DrugEntity> get popularDrugs => _popularDrugs;
  Set<int> get popularDrugIds => _popularDrugIds;

  /// Check if a drug is in the top 50 popular list
  bool isDrugPopular(int? drugId) =>
      drugId != null && _popularDrugIds.contains(drugId);

  /// Check if a drug is in the latest 50 drugs list
  bool isDrugNew(int? drugId) => drugId != null && _newDrugIds.contains(drugId);

  Set<int> get sponsoredDrugIds => _sponsoredDrugIds;

  /// Check if a drug is sponsored
  bool isDrugSponsored(int? drugId) =>
      drugId != null && _sponsoredDrugIds.contains(drugId);

  List<DrugEntity> get highRiskDrugs => _highRiskDrugs;
  List<DrugEntity> get foodInteractionDrugs => _foodInteractionDrugs;
  List<HighRiskIngredient> get highRiskIngredients => _highRiskIngredients;
  List<HighRiskIngredient> get foodInteractionIngredients =>
      _foodInteractionIngredients;
  List<DrugEntity> get favorites => _favorites;
  List<DrugEntity> get filteredMedicines => _filteredMedicines;
  List<CategoryEntity> get categories => _categories;

  bool get isLoading => _isLoading;
  bool get isLoadingMore => _isLoadingMore;
  bool get isInitialLoadComplete => _isInitialLoadComplete;
  String get error => _error;
  int? get lastUpdateTimestamp => _lastUpdateTimestamp;
  bool get isSyncing => _isSyncing; // Expose syncing state

  String get searchQuery => _searchQuery;
  String get selectedCategory => _selectedCategory;
  String get selectedDosageForm => _selectedDosageForm;
  RangeValues? get selectedPriceRange => _selectedPriceRange;
  bool get hasMoreItems => _hasMoreItems;

  // Expose min/max price for Filter Widgets
  double get minPrice => _defaultMinPrice;
  double get maxPrice => _defaultMaxPrice;

  // Helper to parse price string to double
  double? _parsePrice(String? priceString) {
    if (priceString == null) return null;
    final cleanedPrice = priceString.replaceAll(RegExp(r'[^0-9.]'), '');
    return double.tryParse(cleanedPrice);
  }

  MedicineProvider({
    required SearchDrugsUseCase searchDrugsUseCase,
    required FilterDrugsByCategoryUseCase filterDrugsByCategoryUseCase,
    required GetCategoriesWithCountUseCase getCategoriesWithCountUseCase,
    required GetLastUpdateTimestampUseCase getLastUpdateTimestampUseCase,
    required GetRecentlyUpdatedDrugsUseCase getRecentlyUpdatedDrugsUseCase,
    required GetHighRiskIngredientsUseCase getHighRiskIngredientsUseCase,
    required GetHighRiskDrugsUseCase getHighRiskDrugsUseCase, // Added
    required InteractionRepository interactionRepository, // Added
    required SqliteLocalDataSource localDataSource,
    required DrugRepository drugRepository, // Added for _loadNewDrugIds
  }) : _searchDrugsUseCase = searchDrugsUseCase,
       _filterDrugsByCategoryUseCase = filterDrugsByCategoryUseCase,
       _getCategoriesWithCountUseCase = getCategoriesWithCountUseCase,
       _getLastUpdateTimestampUseCase = getLastUpdateTimestampUseCase,
       _getRecentlyUpdatedDrugsUseCase = getRecentlyUpdatedDrugsUseCase,
       _getHighRiskIngredientsUseCase = getHighRiskIngredientsUseCase,
       _getHighRiskDrugsUseCase = getHighRiskDrugsUseCase, // Initialized
       _interactionRepository = interactionRepository, // Initialized
       _localDataSource = localDataSource,
       _drugRepository = drugRepository {
    // Initialized _drugRepository
    _logger.i('MedicineProvider: Constructor called.');
    // Only load initial data if we don't have any data yet
    // This prevents reloading on every widget rebuild
    if (_categories.isEmpty && _recentlyUpdatedDrugs.isEmpty) {
      _logger.i(
        'MedicineProvider: No cached data found. Loading initial data...',
      );
      loadInitialData();
    } else {
      _logger.i('MedicineProvider: Using cached data. Skipping initial load.');
      _isInitialLoadComplete = true;
    }
    _loadRecentlyViewed();
  }

  Future<void> loadInitialData({bool forceUpdate = false}) async {
    _logger.i(
      "MedicineProvider: >>> ENTERING loadInitialData (forceUpdate: $forceUpdate) <<<",
    );

    if (_isLoading && !forceUpdate) {
      return;
    }

    _logger.i("MedicineProvider: Starting loadInitialData");
    _isLoading = true;
    _error = '';

    // reset pagination status
    _currentPage = 0;
    _hasMoreItems = true;

    if (!forceUpdate) {
      _isInitialLoadComplete = false;
      _filteredMedicines = [];
      _recentlyUpdatedDrugs = [];
      _popularDrugs = [];
      _highRiskDrugs = [];
      _foodInteractionDrugs = [];
      _highRiskIngredients = [];
    }

    notifyListeners();

    try {
      // 1. Load LOCAL Data ONLY (Fast)
      await _loadLocalDataOnly();

      // Fetch sponsored drugs in background asynchronously
      fetchSponsoredDrugs();

      _isInitialLoadComplete = true;
      _isLoading = false;
      notifyListeners();

      // Recalculate interaction flags to ensure icons are up to date
      _localDataSource.recalculateInteractionFlags().then((_) {
        _logger.i(
          'MedicineProvider: Interaction flags recalculated in background.',
        );
      });

      // 2. Trigger Background Sync (Fire and Forget)
      // This runs in the background and will notify listeners if data changes
      // _backgroundSync(); // DISABLED: Fix freeze

      _logger.i(
        "MedicineProvider: Local load successful. Background sync is DISABLED.",
      );
    } catch (e, s) {
      _logger.e("MedicineProvider: Error during initial data load", e, s);
      _error =
          e is Exception
              ? e.toString().replaceFirst('Exception: ', '')
              : "فشل تحميل البيانات الأولية.";
      _isInitialLoadComplete = false;
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> _loadLocalDataOnly() async {
    // Optimized loading for Home Screen as per User Request:
    // CRITICAL FIX: Load badge IDs FIRST before loading drugs that need them
    // This ensures _newDrugIds and _popularDrugIds are populated before _applyDrugFlags is called

    _logger.d("MedicineProvider: Phase 1 - Loading badge IDs...");
    // Phase 1: Load badge IDs first (MUST complete before Phase 2)
    await Future.wait([_loadPopularDrugs(), _loadNewDrugIds()]);

    // Try to load cached sponsored drug IDs
    try {
      final prefs = await SharedPreferences.getInstance();
      final cached = prefs.getStringList('sponsored_drug_ids');
      if (cached != null) {
        _sponsoredDrugIds = cached.map((s) => int.parse(s)).toSet();
      }
    } catch (_) {}

    _logger.d("MedicineProvider: Phase 2 - Loading drugs and other data...");
    // Phase 2: Load everything else (now badge IDs are available)
    await Future.wait([
      _loadCategories(forceLocal: true),
      _loadHighRiskIngredients(),
      _loadHighRiskDrugs(),
      _loadFoodInteractionDrugs(),
      _loadHomeRecentlyUpdatedDrugs(), // Now badges will be applied correctly!
    ]);

    // Ensure we have the correct timestamp loaded from local prefs/datasource
    // This is critical for Manual Sync to work correctly (Delta vs Full)
    await _updateInternalTimestamp();

    // Apply filters not needed for Home Screen data, but good to reset state
    // await _applyFilters(page: 0); // This might trigger search, we can delay it or skip if Home doesn't show search results directly
  }

  Future<void> _updateInternalTimestamp() async {
    // This helper method isn't strictly defined in the snippet I saw,
    // but we can implementation it or call the use case.
    // Actually, localDataSource is available.
    // Let's rely on the use case if possible or access datasource.
    // Provider has access to: _getLastUpdateTimestampUseCase (Remote?)
    // Wait, the UseCases are:
    // GetLastUpdateTimestampUseCase -> Reposistory -> Remote/Local?
    // Let's check the UseCase. It might be REMOTE check.
    // We need LOCAL timestamp.
    // The provider has `_localDataSource`.
    try {
      final timestamp = await _localDataSource.getLastUpdateTimestamp();
      _lastUpdateTimestamp = timestamp;
      _logger.i(
        "MedicineProvider: Initialized local timestamp to: $_lastUpdateTimestamp",
      );
    } catch (e) {
      _logger.w("MedicineProvider: Failed to load local timestamp", e);
    }
  }

  Future<void> _loadHomeRecentlyUpdatedDrugs() async {
    _logger.d("MedicineProvider: Loading last 8 updated drugs...");
    // Updated to load last 8 drugs based on last_price_update
    const recentLimit = 8;

    final recentResult = await _getRecentlyUpdatedDrugsUseCase(
      GetRecentlyUpdatedDrugsParams(cutoffDate: '', limit: recentLimit),
    );
    recentResult.fold(
      (l) {
        _logger.w(
          "MedicineProvider: Failed to load recently updated drugs: ${_mapFailureToMessage(l)}",
        );
        _recentlyUpdatedDrugs = [];
      },
      (r) {
        // Apply flags after loading
        _recentlyUpdatedDrugs = _applyDrugFlags(r);
        _logger.i(
          "MedicineProvider: Loaded ${_recentlyUpdatedDrugs.length} recently updated drugs.",
        );
      },
    );
    notifyListeners();
  }

  Future<void> _loadNewDrugIds() async {
    _logger.d("MedicineProvider: ===== LOADING NEW DRUG IDS =====");
    // Get limit from AppConfigService
    final configService = locator<AppConfigService>();
    final limit = configService.newDrugsLimit;
    _logger.d("MedicineProvider: Using NEW drugs limit from config: $limit");

    final result = await _drugRepository.getNewestDrugIds(limit);
    result.fold(
      (l) {
        _logger.e("MedicineProvider: ❌ FAILED to load new drug IDs: $l");
        _newDrugIds = {};
      },
      (ids) {
        _newDrugIds = ids.toSet();
        _logger.i(
          "MedicineProvider: ✅ SUCCESS! Loaded ${_newDrugIds.length} new drug IDs",
        );
        if (ids.isNotEmpty) {
          _logger.d(
            "MedicineProvider: First 10 NEW IDs: ${ids.take(10).toList()}",
          );
          _logger.d(
            "MedicineProvider: Last 10 NEW IDs: ${ids.skip(ids.length > 10 ? ids.length - 10 : 0).toList()}",
          );
        } else {
          _logger.w("MedicineProvider: ⚠️ No new drug IDs found in database!");
        }
      },
    );
  }

  /// Helper method to apply isNew and isPopular flags to a list of drugs
  List<DrugEntity> _applyDrugFlags(List<DrugEntity> drugs) {
    _logger.d(
      "_applyDrugFlags: Processing ${drugs.length} drugs. NewDrugIds: ${_newDrugIds.length}, PopularDrugIds: ${_popularDrugIds.length}",
    );

    return drugs.map((drug) {
      final isNew = isDrugNew(drug.id);
      final isPopular = isDrugPopular(drug.id);

      if (isNew || isPopular) {
        _logger.d(
          "_applyDrugFlags: Drug ID ${drug.id} (${drug.tradeName}) -> isNew: $isNew, isPopular: $isPopular",
        );
      }

      return drug.copyWith(isPopular: isPopular, isNew: isNew);
    }).toList();
  }

  /// Loads top 100 popular drugs based on visits count
  Future<void> _loadPopularDrugs() async {
    _logger.d("MedicineProvider: ===== LOADING POPULAR DRUGS =====");
    try {
      // Get limit from AppConfigService
      final configService = locator<AppConfigService>();
      final limit = configService.popularDrugsLimit;
      _logger.d(
        "MedicineProvider: Using POPULAR drugs limit from config: $limit",
      );

      final popularModels = await _localDataSource.getPopularMedicines(
        limit: limit,
      );

      _logger.d(
        "MedicineProvider: Received ${popularModels.length} popular models from DB",
      );

      // Create a set of popular drug IDs for O(1) lookup
      _popularDrugIds = popularModels.map((m) => m.id).whereType<int>().toSet();
      final entities = popularModels.map((m) => m.toEntity()).toList();

      // Log visits info for debugging
      if (popularModels.isNotEmpty) {
        _logger.d(
          "MedicineProvider: First popular drug: ID=${popularModels.first.id}, "
          "Name=${popularModels.first.tradeName}, Visits=${popularModels.first.visits}",
        );
        if (popularModels.length > 1) {
          _logger.d(
            "MedicineProvider: Last popular drug: ID=${popularModels.last.id}, "
            "Name=${popularModels.last.tradeName}, Visits=${popularModels.last.visits}",
          );
        }
      }

      // Apply flags AFTER loading
      _popularDrugs = _applyDrugFlags(entities);

      _logger.i(
        "MedicineProvider: ✅ SUCCESS! Loaded ${_popularDrugs.length} popular drugs",
      );

      if (_popularDrugIds.isNotEmpty) {
        final idsList = _popularDrugIds.toList();
        _logger.d(
          "MedicineProvider: First 10 POPULAR IDs: ${idsList.take(10).toList()}",
        );
        if (idsList.length > 10) {
          _logger.d(
            "MedicineProvider: Last 10 POPULAR IDs: ${idsList.skip(idsList.length - 10).toList()}",
          );
        }
      } else {
        _logger.w("MedicineProvider: ⚠️ No popular drug IDs found!");
      }
    } catch (e, s) {
      _logger.e("MedicineProvider: ❌ FAILED to load popular drugs", e, s);
      _popularDrugs = [];
      _popularDrugIds = {};
    }
    notifyListeners();
  }

  /// Runs in background without blocking UI
  Future<void> _backgroundSync() async {
    if (_isSyncing) return;
    _logger.i("MedicineProvider: Starting background sync...");
    _isSyncing = true;
    notifyListeners();
    try {
      // 1. Check current DB timestamp (Remote Call)
      final result = await _getLastUpdateTimestampUseCase(NoParams());

      await result.fold(
        (failure) async {
          _logger.w("Background Sync: Failed to check timestamp. $failure");
        },
        (newTimestamp) async {
          if (_lastUpdateTimestamp != null &&
              newTimestamp == _lastUpdateTimestamp) {
            _logger.i("Background Sync: Data up to date.");
          } else {
            _logger.i(
              "Background Sync: New data available (Server: $newTimestamp, Local: $_lastUpdateTimestamp). Syncing...",
            );
            // Perform the heavy sync
            // Note: In a real app, we might want to show a toast or indicator
            // But the requirement is "without any effect on performance".
            // We will run the update logic (which fetches JSON and inserts to SQLite)
            // This might still cause some frame drops if the main thread is busy with JSON parsing.
            // For now, we reuse the existing flow but we don't await it in the main load method.

            // We need a way to invoke the data repository to "sync" without clearing current state immediately.
            // Currently `loadInitialData(forceUpdate: true)` clears state.
            // We should create a dedicated method in Repository/Datasource for "sync".
            // But since we are in Provider, we can't easily change the lower layers right now without big refactor.
            // We will try to call the UseCases that trigger update.

            // Actually, the current architecture's "Update" is implicitly handled by:
            // 1. Checking timestamp (done)
            // 2. If different, we usually call `loadInitialData(forceUpdate:true)`.
            // But `loadInitialData` does UI state clearing.

            // WE CANNOT call `loadInitialData` here because it would reset the UI while user is using it.
            // We should rely on `smartRefresh` logic but adapted.

            // The most robust way without refactoring everything:
            // Just update the timestamp for next time? No, then we never get new data.

            // We need to fetch the remote data and update SQLite.
            // The `SqliteLocalDataSource` has `cacheDrugs`.
            // We have `GetAllDrugsUseCase`? No, we have `Search` etc.
            // We need to find where the "Sync" happens.
            // The "Sync" actually happens in `SplashBloc` or similar in some apps, but here?
            // `_loadCategories` calls `_getCategoriesWithCountUseCase`.
            // `_loadSimulatedSections` calls `_getRecentlyUpdatedUseCase`.

            // Wait, where is the code that actually downloads the JSON and puts it in SQLite?
            // It must be in the Repository Implementation.
            // Let's check `lib/data/repositories/medicine_repository_impl.dart`.

            // If `MedicineProvider` doesn't explicitly trigger "Download", then `getLastUpdateTimestamp` might be the trigger?
            // Or maybe it's lazy?
            // If I look at `_loadAndUpdateTimestamp`, it just gets the timestamp.

            final syncResult = await locator<UnifiedSyncService>().syncAllData();
            await syncResult.fold(
              (failure) async {
                _logger.w("Background Sync: Delta sync failed. $failure");
              },
              (_) async {
                await _loadLocalDataOnly();
                _lastUpdateTimestamp = newTimestamp;
                _logger.i("Background Sync: Local SQLite updated successfully.");
              },
            );
            // If we want to update the data, we usually assume the repository handles the "fetch if outdated".
            // If the repository handles it transparency, then calling `_loadCategories` or others *might* trigger the update if the cache is invalid.

            // Let's assume for now we just notify there's an update, OR we try to refresh data silently.
            // Since we are decoupling, we will just log it for now,
            // OR if we really want to update, we call the usecases again?

            // Re-reading requirements: "update local DB from D1... in background".
            // I will assume `loadInitialData(forceUpdate: true)` was the way.
            // I will implement a silent update by calling the necessary usecases.

            // Actually, `_loadCategories` calls `_getCategoriesWithCountUseCase`.
            // If I call it, does it update DB?

            // Let's stick to the plan: decouple.
            // Currently `_loadCategories` calls `_getCategoriesWithCountUseCase`.
            // I will modify `_loadCategories` to accept `forceLocal`.
          }
        },
      );
    } catch (e, s) {
      _logger.w("Background Sync error: $e", e, s);
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  /// True Smart Refresh: Checks if data actually changed before reloading
  Future<void> smartRefresh() async {
    _logger.i("MedicineProvider: Smart refresh requested (Background Sync)");
    // Just trigger background sync, don't block
    _backgroundSync();
  }

  /// Manual refresh triggered by user (Sync button in header)
  Future<void> manualRefresh() async {
    if (_isSyncing) {
      _logger.w("MedicineProvider: Sync already in progress, skipping");
      return;
    }

    _logger.i("MedicineProvider: Manual refresh started by user");
    _isSyncing = true;
    _error = '';
    notifyListeners();

    try {
      final syncService = locator<UnifiedSyncService>();
      // Manual sync repairs stale checkpoints by fetching the full drugs table.
      final result = await syncService.syncAllData(forceFullDrugs: true);

      await result.fold(
        (Failure failure) async {
          _logger.e("MedicineProvider: Sync failed", failure);
          _error = "فشل التحديث. حاول لاحقاً.";
        },
        (success) async {
          _logger.i("Sync complete. Refreshing UI data...");
          // Reload local data to reflect changes
          await _loadLocalDataOnly();
          _lastUpdateTimestamp = DateTime.now().millisecondsSinceEpoch;

          // Show success message via notification if possible
          _logger.i("MedicineProvider: Manual sync finished successfully.");
        },
      );
    } catch (e, s) {
      _logger.e("MedicineProvider: Unexpected sync error", e, s);
      _error = "فشل التحديث. حاول لاحقاً.";
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  Future<void> _loadHighRiskIngredients() async {
    _logger.d("MedicineProvider: Loading high risk ingredients...");

    // 1. Try loading from cache FIRST for instant UI feedback
    try {
      final cachedData = await _localDataSource.getHomeCache(
        'high_risk_ingredients',
      );
      if (cachedData != null) {
        final List<dynamic> decoded = jsonDecode(cachedData) as List<dynamic>;
        _highRiskIngredients =
            decoded
                .map(
                  (item) =>
                      HighRiskIngredient.fromJson(item as Map<String, dynamic>),
                )
                .toList();
        _logger.i(
          "MedicineProvider: Loaded ${_highRiskIngredients.length} high risk ingredients from CACHE.",
        );
        notifyListeners();
      }
    } catch (e) {
      _logger.w(
        "MedicineProvider: Error loading high risk ingredients from cache: $e",
      );
    }

    // 2. Proceed with heavy calculation in background
    final result = await _getHighRiskIngredientsUseCase(10);
    result.fold(
      (failure) {
        _logger.e(
          "MedicineProvider: Failed to load high risk ingredients: $failure",
        );
      },
      (ingredients) async {
        _logger.i(
          "MedicineProvider: Calculated ${ingredients.length} high risk ingredients.",
        );

        // 3. Save to cache for next launch
        try {
          final encoded = jsonEncode(
            ingredients.map((e) => e.toJson()).toList(),
          );
          await _localDataSource.saveHomeCache(
            'high_risk_ingredients',
            encoded,
          );
        } catch (e) {
          _logger.w(
            "MedicineProvider: Error saving high risk ingredients to cache: $e",
          );
        }

        // 4. Update state and notify UI
        _highRiskIngredients = ingredients;
        notifyListeners();
      },
    );
  }

  Future<void> _loadHighRiskDrugs() async {
    _logger.d("MedicineProvider: ===== LOADING HIGH RISK DRUGS =====");
    try {
      final result = await _getHighRiskDrugsUseCase(10); // Use injected usecase
      result.fold(
        (Failure failure) {
          _logger.e(
            'MedicineProvider: FAILED to load high risk drugs: ${failure.message}',
          );
          _highRiskDrugs = [];
        },
        (List<DrugEntity> drugs) {
          _logger.i(
            'MedicineProvider: ✅ SUCCESS! Loaded ${drugs.length} high risk drugs',
          );
          if (drugs.isNotEmpty) {
            _logger.d('First drug: ${drugs.first.tradeName}');
          }
          _highRiskDrugs = drugs;
        },
      );
    } catch (e, stackTrace) {
      _logger.e('MedicineProvider: EXCEPTION in _loadHighRiskDrugs: $e');
      _logger.e(stackTrace);
      _highRiskDrugs = [];
    }
    _logger.d(
      'MedicineProvider: High risk drugs count after load: ${_highRiskDrugs.length}',
    );
    notifyListeners();
  }

  Future<void> _loadFoodInteractionDrugs() async {
    _logger.d("MedicineProvider: ===== LOADING FOOD INTERACTION DRUGS =====");

    // 1. Try loading from cache FIRST
    try {
      final cachedData = await _localDataSource.getHomeCache(
        'food_interaction_ingredients',
      );
      if (cachedData != null) {
        final List<dynamic> decoded = jsonDecode(cachedData) as List<dynamic>;
        _foodInteractionIngredients =
            decoded
                .map(
                  (item) =>
                      HighRiskIngredient.fromJson(item as Map<String, dynamic>),
                )
                .toList();
        _logger.i(
          "MedicineProvider: Loaded ${_foodInteractionIngredients.length} food ingredients from CACHE.",
        );
        notifyListeners();
      }
    } catch (e) {
      _logger.w(
        "MedicineProvider: Error loading food ingredients from cache: $e",
      );
    }

    try {
      // 2. Load Ingredients with Counts directly from Repository (Expensive Calc)
      final ingredients =
          await _interactionRepository.getFoodInteractionIngredients();

      // 3. Save to cache
      try {
        final encoded = jsonEncode(ingredients.map((e) => e.toJson()).toList());
        await _localDataSource.saveHomeCache(
          'food_interaction_ingredients',
          encoded,
        );
      } catch (e) {
        _logger.w(
          "MedicineProvider: Error saving food ingredients to cache: $e",
        );
      }

      _foodInteractionIngredients = ingredients;
      _logger.i(
        "MedicineProvider: ✅ SUCCESS! Loaded ${ingredients.length} unique food ingredients with counts.",
      );

      // Also load sample drugs for other usages if needed (usually fast)
      final drugs = await _interactionRepository.getDrugsWithFoodInteractions(
        10,
      );
      _foodInteractionDrugs = drugs;
    } catch (e, stackTrace) {
      _logger.e("MedicineProvider: EXCEPTION in _loadFoodInteractionDrugs: $e");
      _logger.e(stackTrace);
    }
    notifyListeners();
  }

  Future<void> _loadCategories({bool forceLocal = false}) async {
    _logger.d(
      "MedicineProvider: _loadCategories called (forceLocal: $forceLocal).",
    );

    // 1. Get raw data from DB
    final result = await _getCategoriesWithCountUseCase(NoParams());

    await result.fold(
      (failure) async {
        _logger.e(
          "MedicineProvider: Failed to load dynamic categories: $failure",
        );
        _useStaticCategories();
      },
      (categoryCounts) async {
        _logger.i(
          "MedicineProvider: Loaded ${categoryCounts.length} raw categories from DB. Aggregating in isolate...",
        );

        // Map detailed categories to broad specialties using compute
        final mergedCategories = await compute(
          _processCategoriesIsolate,
          categoryCounts,
        );

        _categories = mergedCategories;
        notifyListeners();
        _logger.i(
          "MedicineProvider: Aggregated into ${_categories.length} specialties.",
        );
      },
    );
  }

  /// Calculates the number of drugs updated *today* based on `last_price_update`
  int getTodayUpdatesCount() {
    final now = DateTime.now();
    // Assuming `recentlyUpdatedDrugs` contains a sufficient recent list,
    // BUT strictly we should check `allDrugs` if we had them loaded,
    // or rely on `recentlyUpdatedDrugs` being the source of "recent" changes.
    // Given optimization, `recentlyUpdatedDrugs` is our best "active" source.

    int count = 0;
    for (var drug in _recentlyUpdatedDrugs) {
      if (drug.lastPriceUpdate.isEmpty)
        continue; // Check for empty instead of null
      try {
        // Format: YYYY-MM-DD
        final parts = drug.lastPriceUpdate.split('-');
        if (parts.length == 3) {
          final year = int.parse(parts[0]);
          final month = int.parse(parts[1]);
          final day = int.parse(parts[2]);

          if (year == now.year && month == now.month && day == now.day) {
            count++;
          }
        }
      } catch (e) {
        // ignore parse errors
      }
    }
    return count;
  }

  void _useStaticCategories() {
    final List<CategoryEntity> mappedCategories =
        kAllCategories.map((data) {
          return CategoryEntity(
            id: data.id,
            name: data.nameEn,
            nameAr: data.nameAr,
            shortName: data.shortNameEn,
            shortNameAr: data.shortNameAr,
            drugCount: data.count,
            icon: _getIconNameFromMeta(data),
            color: data.colorName,
          );
        }).toList();
    _categories = mappedCategories;
    notifyListeners();
  }

  String _getIconNameFromMeta(CategoryData data) {
    if (data.id == 'anti_infective')
      return 'virus'; // Distinct from bug/bacteria
    if (data.id == 'cardiovascular') return 'heart';
    if (data.id == 'dermatology') return 'arm'; // Distinct from eye
    if (data.id == 'endocrinology') return 'thyroid'; // Distinct from oncology
    if (data.id == 'general') return 'stethoscope';
    if (data.id == 'immunology') return 'virus';
    if (data.id == 'nutrition') return 'nutrition';
    if (data.id == 'pain_relief') return 'medicines';
    if (data.id == 'psychiatric') return 'head'; // Distinct from neurology
    if (data.id == 'neurology') return 'brain'; // Distinct from psychiatry
    if (data.id == 'oncology') return 'tumour'; // Distinct from endocrinology
    if (data.id == 'ophthalmology') return 'eye'; // Distinct from dermatology
    if (data.id == 'gynecology') return 'gyna'; // Specific reproductive icon
    if (data.id == 'gastroenterology') return 'intestine'; // GIT specific
    if (data.id == 'urology') return 'kidneys';
    if (data.id == 'respiratory') return 'lungs';
    if (data.id == 'orthopedics') return 'bone';
    if (data.id == 'dental') return 'tooth';
    if (data.id == 'pediatric') return 'baby';
    return 'stethoscope';
  }

  // _loadSimulatedSections REMOVED via optimization
  // Future<void> _loadSimulatedSections() async { ... }

  // --- Initial Search Logic ---

  /// Loads recently updated drugs as the initial search state
  Future<void> loadInitialSearchDrugs() async {
    _isLoading = true;
    _error = '';
    // Clear previous search query/results to avoid confusion
    _searchQuery = '';

    // Reset pagination
    _currentPage = 0;
    _hasMoreItems = true;
    _searchResults = [];
    _filteredMedicines = [];

    // notifyListeners(); // Avoid double notify

    try {
      // Fetch recently updated drugs (Page 0)
      await _loadMoreRecentDrugsInternal(page: 0);
    } catch (e) {
      _error = 'Error loading initial drugs';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> loadMoreRecentDrugs() async {
    if (_isLoadingMore || !_hasMoreItems) return;

    _isLoadingMore = true;
    notifyListeners();

    try {
      final nextPage = _currentPage + 1;
      await _loadMoreRecentDrugsInternal(page: nextPage);
    } catch (e) {
      // handle error
    } finally {
      _isLoadingMore = false;
      notifyListeners();
    }
  }

  Future<void> _loadMoreRecentDrugsInternal({required int page}) async {
    final offset = page * _pageSize;
    // Use a very old date to ensure we get the absolute latest drugs
    final cutoffDate = '2000-01-01';

    final result = await _getRecentlyUpdatedDrugsUseCase(
      GetRecentlyUpdatedDrugsParams(
        cutoffDate: cutoffDate,
        limit: _pageSize,
        offset: offset,
      ),
    );

    result.fold(
      (failure) {
        if (page == 0) _error = 'Failed to load initial drugs';
      },
      (drugs) {
        if (drugs.isEmpty) {
          _hasMoreItems = false;
        } else {
          // Apply flags to drugs
          final drugsWithFlags = _applyDrugFlags(drugs);

          if (page == 0) {
            _searchResults = drugsWithFlags;
            _filteredMedicines = drugsWithFlags;
          } else {
            _searchResults.addAll(drugsWithFlags);
            _filteredMedicines.addAll(drugsWithFlags);
          }
          _currentPage = page;
          if (drugs.length < _pageSize) {
            _hasMoreItems = false;
          }
        }
      },
    );
  }

  /// Clears the search query and resets to initial state (Recent Drugs)
  void clearSearch() {
    _searchQuery = '';
    loadInitialSearchDrugs();
  }

  // --- Filter & Search Setters ---

  Future<void> setSearchQuery(String query, {bool triggerSearch = true}) async {
    if (_isLoading && triggerSearch) return;

    _searchQuery = query;
    _selectedCategory = ''; // Clear category when searching
    _currentPage = 0;
    _hasMoreItems = true;
    _filteredMedicines = [];

    if (!triggerSearch) {
      notifyListeners();
      return;
    }

    _triggerLoadingSearch(page: 0, append: false);
  }

  Future<void> setCategory(String category, {bool triggerSearch = true}) async {
    if (_isLoading && triggerSearch) return;

    _selectedCategory = category;
    _searchQuery = ''; // Clear search when selecting category
    _currentPage = 0;
    _hasMoreItems = true;
    _filteredMedicines = [];

    if (!triggerSearch) {
      notifyListeners();
      return;
    }

    _triggerLoadingSearch(page: 0, append: false);
  }

  Future<void> setDosageForm(
    String dosageForm, {
    bool triggerSearch = true,
  }) async {
    _selectedDosageForm = dosageForm;
    if (triggerSearch) {
      _currentPage = 0;
      _hasMoreItems = true;
      _filteredMedicines = [];
      _triggerLoadingSearch(page: 0, append: false);
    } else {
      notifyListeners();
    }
  }

  Future<void> setPriceRange(
    RangeValues? range, {
    bool triggerSearch = true,
  }) async {
    _selectedPriceRange = range;
    if (triggerSearch) {
      _currentPage = 0;
      _hasMoreItems = true;
      _filteredMedicines = [];
      _triggerLoadingSearch(page: 0, append: false);
    } else {
      notifyListeners();
    }
  }

  // Aliases
  void updateSearchQuery(String query) => setSearchQuery(query);
  void updateFilters({String? dosageForm, RangeValues? priceRange}) {
    if (dosageForm != null) setDosageForm(dosageForm);
    if (priceRange != null) setPriceRange(priceRange);
  }

  // --- Favorites Logic ---
  bool isFavorite(DrugEntity drug) {
    final id = drug.id?.toString() ?? drug.tradeName;
    return _favoriteIds.contains(id);
  }

  void toggleFavorite(DrugEntity drug) {
    final id = drug.id?.toString() ?? drug.tradeName;
    if (_favoriteIds.contains(id)) {
      _favoriteIds.remove(id);
      _favorites.removeWhere((d) => (d.id?.toString() ?? d.tradeName) == id);
    } else {
      _favoriteIds.add(id);
      _favorites.add(drug);
    }
    notifyListeners();
  }

  // --- Recently Viewed (History) Logic ---
  List<DrugEntity> get recentlyViewedDrugs => _recentlyViewedDrugs;

  void addToRecentlyViewed(DrugEntity drug) {
    // 1. Increment visits in DB
    if (drug.id != null) {
      _interactionRepository.incrementVisits(drug.id!);
    }

    // 2. Manage in-memory recently viewed list
    // Remove if exists to move to top
    _recentlyViewedDrugs.removeWhere(
      (d) =>
          (d.id?.toString() ?? d.tradeName) ==
          (drug.id?.toString() ?? drug.tradeName),
    );
    // Add to start
    _recentlyViewedDrugs.insert(0, drug);
    // Limit to 20
    if (_recentlyViewedDrugs.length > 20) {
      _recentlyViewedDrugs = _recentlyViewedDrugs.sublist(0, 20);
    }
    _saveRecentlyViewed();
    notifyListeners();
  }

  void clearRecentlyViewed() {
    _recentlyViewedDrugs.clear();
    _saveRecentlyViewed();
    notifyListeners();
  }

  Future<void> _loadRecentlyViewed() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final historyJson = prefs.getStringList(_historyKey);
      if (historyJson != null) {
        _recentlyViewedDrugs =
            historyJson.map((item) {
              final json = jsonDecode(item) as Map<String, dynamic>;
              return MedicineModel.fromJson(json).toEntity();
            }).toList();
        notifyListeners();
      }
    } catch (e) {
      _logger.e("Error loading recently viewed: $e");
    }
  }

  Future<void> _saveRecentlyViewed() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final historyJson =
          _recentlyViewedDrugs.map((drug) {
            return MedicineModel.fromEntity(drug).toJson();
          }).toList();
      await prefs.setStringList(_historyKey, historyJson);
    } catch (e) {
      _logger.e("Error saving recently viewed: $e");
    }
  }

  // --- Search Triggering ---

  Future<void> triggerSearch() async {
    if (_isLoading) return;
    _currentPage = 0;
    _hasMoreItems = true;
    _filteredMedicines = [];
    _triggerLoadingSearch(page: 0, append: false);
  }

  void _triggerLoadingSearch({required int page, required bool append}) async {
    _isLoading = true;
    notifyListeners();
    try {
      await _applyFilters(page: page, append: append);
    } catch (e, s) {
      _logger.e("Error during search/filter", e, s);
      _error = "حدث خطأ أثناء البحث/الفلترة";
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> loadMoreDrugs() async {
    if (_isLoading || _isLoadingMore || !_hasMoreItems) return;

    _isLoadingMore = true;
    notifyListeners();

    _currentPage++;

    try {
      await _applyFilters(page: _currentPage, append: true, limit: _pageSize);
    } catch (e) {
      _currentPage--; // Revert page on error
    } finally {
      _isLoadingMore = false;
      notifyListeners();
    }
  }

  // Alias
  Future<void> loadMoreResults() => loadMoreDrugs();

  Future<void> _applyFilters({
    required int page,
    bool append = false,
    int? limit,
  }) async {
    final int requestedLimit = limit ?? _pageSize;
    final int fetchLimit =
        requestedLimit + 1; // Fetch one extra to check hasMore
    final int offset =
        (page == 0) ? 0 : _initialPageSize + (page - 1) * _pageSize;

    Either<Failure, List<DrugEntity>> result;

    if (_searchQuery.isNotEmpty) {
      result = await _searchDrugsUseCase(
        SearchParams(query: _searchQuery, limit: fetchLimit, offset: offset),
      );
    } else if (_selectedCategory.isNotEmpty) {
      result = await _filterDrugsByCategoryUseCase(
        FilterParams(
          category: _selectedCategory,
          limit: fetchLimit,
          offset: offset,
        ),
      );
    } else {
      // Default: Show Recently Updated (Infinite Scroll)
      // Use a very old date to ensure we get the absolute latest drugs
      final cutoffDate = '2000-01-01';
      result = await _getRecentlyUpdatedDrugsUseCase(
        GetRecentlyUpdatedDrugsParams(
          cutoffDate: cutoffDate,
          limit: fetchLimit,
          offset: offset,
        ),
      );
    }

    result.fold(
      (failure) {
        _logger.e("Error applying filters: $failure");
        _error = _mapFailureToMessage(failure);
        if (!append) _filteredMedicines = [];
        _hasMoreItems = false;
      },
      (drugs) {
        // Apply in-memory secondary filters
        List<DrugEntity> filtered = List.from(drugs);

        if (_selectedDosageForm.isNotEmpty) {
          final formLower = _selectedDosageForm.toLowerCase();
          filtered =
              filtered
                  .where((d) => d.dosageForm.toLowerCase().contains(formLower))
                  .toList();
        }

        if (_selectedPriceRange != null) {
          filtered =
              filtered.where((d) {
                final price = _parsePrice(d.price);
                if (price == null) return false;
                return price >= _selectedPriceRange!.start &&
                    price <= _selectedPriceRange!.end;
              }).toList();
        }

        // Apply isNew and isPopular flags BEFORE final assignment
        filtered = _applyDrugFlags(filtered);

        // Pin Sponsored drugs to the absolute top of the results
        filtered.sort((a, b) {
          final aSponsored = isDrugSponsored(a.id);
          final bSponsored = isDrugSponsored(b.id);
          if (aSponsored && !bSponsored) return -1;
          if (!aSponsored && bSponsored) return 1;
          return 0;
        });

        _hasMoreItems = drugs.length == fetchLimit;
        // Remove the extra item if we fetched it
        final itemsToAdd =
            _hasMoreItems ? filtered.take(requestedLimit).toList() : filtered;

        if (append) {
          final existingIds =
              _filteredMedicines
                  .map((d) => d.id?.toString() ?? d.tradeName)
                  .toSet();
          _filteredMedicines.addAll(
            itemsToAdd.where(
              (d) => !existingIds.contains(d.id?.toString() ?? d.tradeName),
            ),
          );
        } else {
          _filteredMedicines = itemsToAdd;
        }
        _error = '';
      },
    );
  }

  // --- Methods for Drug Details Screen (Added) ---

  Future<List<DrugEntity>> getSimilarDrugs(DrugEntity drug) async {
    // Similars = Same Active Ingredient (Mathayel)
    try {
      final useCase = locator<GetSimilarDrugsUseCase>();
      final result = await useCase(drug);
      return result.fold((l) => [], (r) => r);
    } catch (e) {
      _logger.e("Error getting similar drugs: $e");
      return [];
    }
  }

  Future<List<DrugEntity>> getAlternativeDrugs(DrugEntity drug) async {
    // Alternatives = Same Therapeutic Category (Smart Classification)
    try {
      final useCase =
          locator<
            FindDrugAlternativesUseCase
          >(); // Updated logic inside UseCase
      final result = await useCase(drug);
      return result.fold((l) => [], (r) => r.alternatives);
    } catch (e) {
      _logger.e("Error getting alternative drugs: $e");
      return [];
    }
  }

  Future<List<DrugInteraction>> getDrugInteractions(DrugEntity drug) async {
    try {
      final useCase = locator<GetDrugInteractionsUseCase>();
      final result = await useCase(drug);
      return result.fold((l) => [], (r) => r);
    } catch (e) {
      _logger.e("Error getting drug interactions: $e");
      return [];
    }
  }

  Future<List<DosageGuidelines>> getDosageGuidelines(int medId) async {
    // UPDATED: Use Repository to enable API Fallback
    try {
      if (medId == 0) return [];
      // Create a temporary entity with just ID for the repo lookup
      // The repo mainly needs ID for API/DB lookup. Trade Name is logging only.
      final tempDrug = DrugEntity(
        id: medId,
        tradeName: 'Drug#$medId', // identifying for logs
        active: '',
        category: '',
        company: '',
        arabicName: '',
        price: '',
        dosageForm: '',
        concentration: '',
        unit: '',
        usage: '',
        lastPriceUpdate: '',
      );

      return await _interactionRepository.getDosageGuidelines(tempDrug);
    } catch (e) {
      _logger.e("Error fetching dosage guidelines: $e");
      return [];
    }
  }

  String _mapFailureToMessage(Failure failure) {
    if (failure is ServerFailure) {
      return 'خطأ في الخادم (Server Failure).';
    } else if (failure is CacheFailure) {
      return 'فشل في تحميل البيانات من قاعدة البيانات.';
    } else {
      return 'حدث خطأ غير متوقع.';
    }
  }

  Future<void> fetchSponsoredDrugs() async {
    try {
      _logger.i("MedicineProvider: Fetching sponsored drugs from remote API...");
      const baseUrl = 'https://mediswitch-api.m-m-lotfy-88.workers.dev';
      final uri = Uri.parse('$baseUrl/api/sponsored');
      final response = await http.get(uri).timeout(
        const Duration(seconds: 10),
        onTimeout: () => http.Response('{"data":[]}', 408),
      );
      if (response.statusCode == 200) {
        final Map<String, dynamic> body = jsonDecode(response.body) as Map<String, dynamic>;
        final List<dynamic> data = (body['data'] as List<dynamic>?) ?? [];
        final ids = <int>{};
        for (var item in data) {
          if (item is Map<String, dynamic> && item['drug_id'] != null) {
            final parsedId = int.tryParse(item['drug_id'].toString());
            if (parsedId != null) {
              ids.add(parsedId);
            }
          }
        }
        _sponsoredDrugIds = ids;
        _logger.i("MedicineProvider: Successfully fetched ${ids.length} sponsored drug IDs: $ids");
        
        // Save to SharedPreferences for offline support
        final prefs = await SharedPreferences.getInstance();
        await prefs.setStringList('sponsored_drug_ids', ids.map((id) => id.toString()).toList());
        
        notifyListeners();
      }
    } catch (e) {
      _logger.e("MedicineProvider: Error fetching sponsored drugs: $e");
      // Load from local storage for fallback
      try {
        final prefs = await SharedPreferences.getInstance();
        final cached = prefs.getStringList('sponsored_drug_ids');
        if (cached != null) {
          _sponsoredDrugIds = cached.map((s) => int.parse(s)).toSet();
          _logger.i("MedicineProvider: Loaded ${_sponsoredDrugIds.length} sponsored drug IDs from cache.");
        }
      } catch (_) {}
    }
  }
}

// --- Top-level Isolate Functions ---

/// Processes raw category counts and maps them to entities in an isolate.
List<CategoryEntity> _processCategoriesIsolate(
  Map<String, int> categoryCounts,
) {
  final Map<String, int> specialtyCounts = {};

  // 1. Initialize with 0 for all known specialties
  for (var meta in kAllCategories) {
    specialtyCounts[meta.id] = 0;
  }

  // 2. Map detailed categories to broad specialties
  for (var entry in categoryCounts.entries) {
    final detailedCategory = entry.key;
    final count = entry.value;

    final specialtyId = CategoryMapperHelper.mapCategoryToSpecialty(
      detailedCategory,
    );

    if (specialtyCounts.containsKey(specialtyId)) {
      specialtyCounts[specialtyId] =
          (specialtyCounts[specialtyId] ?? 0) + count;
    } else {
      specialtyCounts['general'] = (specialtyCounts['general'] ?? 0) + count;
    }
  }

  final List<CategoryEntity> mergedCategories = [];

  // 3. Create entities from aggregated counts
  for (var meta in kAllCategories) {
    mergedCategories.add(
      CategoryEntity(
        id: meta.id,
        name: meta.nameEn,
        nameAr: meta.nameAr,
        shortName: meta.shortNameEn,
        shortNameAr: meta.shortNameAr,
        drugCount: specialtyCounts[meta.id] ?? 0,
        icon: _getIconNameFromMetaStatic(meta),
        color: meta.colorName,
      ),
    );
  }

  // 4. Custom sorting: User Requested Order then Count
  mergedCategories.sort((a, b) {
    final priorityOrder = [
      'cardiovascular',
      'neurology',
      'respiratory',
      'hematology',
      'gynecology',
      'urology',
      'dermatology',
      'endocrinology',
      'gastroenterology',
      'orthopedics',
      'oncology',
      'ophthalmology',
      'psychiatric',
      'pain_relief',
      'anti_infective',
      'nutrition',
      'immunology',
      'general',
    ];

    final aPriority = priorityOrder.indexOf(a.id);
    final bPriority = priorityOrder.indexOf(b.id);

    if (aPriority != -1 && bPriority != -1) {
      return aPriority.compareTo(bPriority);
    } else if (aPriority != -1) {
      return -1;
    } else if (bPriority != -1) {
      return 1;
    }

    return b.drugCount.compareTo(a.drugCount);
  });

  return mergedCategories;
}

String _getIconNameFromMetaStatic(CategoryData meta) {
  switch (meta.id) {
    case 'cardiovascular':
      return 'Activity'; // Heart/Cardio
    case 'respiratory':
      return 'Wind';
    case 'endocrinology': // Was diabetes
      return 'Droplet';
    case 'anti_infective': // Was infection
      return 'Stethoscope';
    case 'orthopedics':
      return 'Bone';
    case 'pediatrics':
      return 'Baby';
    case 'urology': // Was mens_health (+ others)
      return 'User';
    case 'gynecology': // Was womens_health
      return 'Venus';
    case 'neurology': // Was brain
      return 'Brain';
    case 'ophthalmology': // Was eyes
      return 'Eye';
    case 'dental':
      return 'Heart'; // Keep or find better
    case 'dermatology': // Was skin
      return 'Sun';
    case 'nutrition': // Was supplements
      return 'Apple';
    case 'gastroenterology':
      return 'Utensils'; // New
    case 'hematology': // Blood
      return 'Droplet'; // Reusing droplet or find better like 'Waves'
    case 'oncology':
      return 'AlertOctagon';
    case 'psychiatric':
      return 'Smile';
    case 'pain_relief':
      return 'Zap';
    case 'immunology':
      return 'Shield';
    case 'general':
      return 'PlusSquare';
    default:
      return 'Package';
  }
}
