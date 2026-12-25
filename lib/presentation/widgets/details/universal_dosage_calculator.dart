import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons/lucide_icons.dart';
import 'package:mediswitch/core/utils/dosage_parser.dart';
import 'package:mediswitch/data/models/dosage_guidelines_model.dart';
import 'package:mediswitch/presentation/theme/app_colors_extension.dart';
import 'package:mediswitch/presentation/widgets/dosage_calculator_ui.dart';

/// Patient category used by the dose calculator.
enum PatientType {
  /// Weight-based paediatric dosing (mg/kg).
  pediatric,

  /// Fixed total adult dose (mg).
  adult,
}

const List<int> _weightPresets = [5, 10, 15, 20, 25, 30, 40, 50];
const List<int> _pediatricDosePresets = [5, 10, 15, 20];
const List<int> _adultDosePresets = [250, 500, 1000];

/// A universal widget for calculating dosages for both Pediatric and Adult
/// patients.
///
/// Shows step cards for patient type, patient data/dose and the live result.
/// The widget is used by the standalone calculator screen and can be embedded
/// elsewhere (e.g. a drug details page) by passing [concentration].
class UniversalDosageCalculator extends StatefulWidget {
  /// Creates a new [UniversalDosageCalculator] instance.
  const UniversalDosageCalculator({
    required this.concentration,
    this.medName,
    this.guidelines,
    this.startStep = 1,
    super.key,
  });

  /// The concentration string (e.g., "250mg/5ml") to parse.
  final String concentration;

  /// Optional medicine name for display context.
  final String? medName;

  /// Optional list of dosage guidelines to use for suggestions.
  final List<DosageGuidelinesModel>? guidelines;

  /// First step number shown on the first card (useful when embedded in a
  /// multi-step flow that already has earlier steps).
  final int startStep;

  @override
  State<UniversalDosageCalculator> createState() =>
      _UniversalDosageCalculatorState();
}

class _UniversalDosageCalculatorState extends State<UniversalDosageCalculator> {
  PatientType _selectedType = PatientType.pediatric;

  final _weightController = TextEditingController();
  final _ageController = TextEditingController();

  // For Pediatric: Dose in mg/kg
  // For Adult: Total Dose in mg
  final _dosageController = TextEditingController(text: '10');

  double? _totalDoseMg;

  /// Volume in ml when the concentration is a liquid (e.g. 250mg/5ml).
  double? _volumeMl;

  /// Number of tablets/capsules when the concentration is a solid unit.
  double? _units;

  bool _copied = false;

  ({double amount, String unit, double? volume, String? volumeUnit})?
  get _parsedConcentration =>
      DosageParser.parseConcentration(widget.concentration);

  double? get _weightValue => double.tryParse(_weightController.text.trim());
  double? get _doseValue => double.tryParse(_dosageController.text.trim());
  bool get _isPediatric => _selectedType == PatientType.pediatric;

  @override
  void didUpdateWidget(covariant UniversalDosageCalculator oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.concentration != widget.concentration) {
      // Concentration changed (e.g. user typed a new one): recompute without
      // calling setState since we are already inside a rebuild.
      _applyResult(_computeResult());
    }
  }

  @override
  void dispose() {
    _weightController.dispose();
    _ageController.dispose();
    _dosageController.dispose();
    super.dispose();
  }

  ({double? total, double? volume, double? units}) _computeResult() {
    final parsed = _parsedConcentration;
    final doseInput = _doseValue;
    if (parsed == null || doseInput == null || doseInput <= 0) {
      return (total: null, volume: null, units: null);
    }

    double? total;
    if (_isPediatric) {
      final weight = _weightValue;
      if (weight != null && weight > 0) total = weight * doseInput;
    } else {
      total = doseInput;
    }
    if (total == null) return (total: null, volume: null, units: null);

    if (parsed.volume != null) {
      final volume = DosageParser.calculateVolume(
        targetDoseMg: total,
        concentrationAmountMg: parsed.amount,
        concentrationVolumeMl: parsed.volume!,
      );
      return (total: total, volume: volume, units: null);
    }
    final units = DosageParser.calculateUnits(
      targetDoseMg: total,
      concentrationAmountMg: parsed.amount,
    );
    return (total: total, volume: null, units: units);
  }

  void _applyResult(({double? total, double? volume, double? units}) result) {
    _totalDoseMg = result.total;
    _volumeMl = result.volume;
    _units = result.units;
    _copied = false;
  }

  void _calculate() {
    final result = _computeResult();
    setState(() => _applyResult(result));
  }

  void _onTypeChanged(PatientType type) {
    if (_selectedType == type) return;
    _selectedType = type;
    // Reset to common defaults when switching patient category.
    _dosageController.text = type == PatientType.adult ? '500' : '10';
    _calculate();
  }

  void _onDosePreset(int value) {
    _dosageController.text = '$value';
    _calculate();
  }

  void _onWeightPreset(int value) {
    _weightController.text = '$value';
    _calculate();
  }

  Future<void> _copyResult() async {
    if (_totalDoseMg == null) return;
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    final weight = _weightValue;
    final dose = _doseValue;
    final lines = <String>[
      if (isAr)
        'نتيجة حاسبة الجرعات — MediSwitch'
      else
        'Dose calculator result — MediSwitch',
      '${isAr ? 'نوع المريض' : 'Patient type'}: ${_isPediatric ? (isAr ? 'طفل' : 'Child') : (isAr ? 'بالغ' : 'Adult')}',
      if (widget.medName != null && widget.medName!.trim().isNotEmpty)
        '${isAr ? 'الدواء' : 'Medicine'}: ${widget.medName}',
      '${isAr ? 'تركيز الدواء' : 'Concentration'}: ${widget.concentration}',
      if (_isPediatric && weight != null)
        '${isAr ? 'الوزن' : 'Weight'}: ${formatDosageNumber(weight)} ${isAr ? 'كجم' : 'kg'}',
      if (dose != null)
        '${isAr ? 'الجرعة' : 'Dose'}: ${formatDosageNumber(dose)} ${_isPediatric ? 'mg/kg' : 'mg'}',
      '${isAr ? 'إجمالي الجرعة' : 'Total dose'}: ${formatDosageNumber(_totalDoseMg)} mg',
      if (_volumeMl != null)
        '${isAr ? 'الحجم المطلوب' : 'Volume'}: ${formatDosageNumber(_volumeMl)} ml',
      if (_units != null)
        '${isAr ? 'عدد الأقراص/الكبسولات' : 'Units'}: ${formatDosageNumber(_units)}',
      if (isAr)
        'النتيجة إرشادية — راجع الصيدلي قبل الصرف.'
      else
        'For guidance only — consult a pharmacist before dispensing.',
    ];

    await Clipboard.setData(ClipboardData(text: lines.join('\n')));
    if (!mounted) return;
    setState(() => _copied = true);
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        duration: const Duration(milliseconds: 1600),
        content: Text(
          isAr ? 'تم نسخ النتيجة' : 'Result copied',
          style: const TextStyle(
            fontFamilyFallback: ['Cairo'],
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    final parsed = _parsedConcentration;
    if (parsed == null) return const SizedBox.shrink();

    final firstStep = widget.startStep;
    final hasResult = _totalDoseMg != null;
    final isLiquid = hasResult && _volumeMl != null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DosageStepCard(
          step: dosageStepLabel(firstStep, isAr: isAr),
          title: isAr ? 'نوع المريض' : 'Patient type',
          subtitle:
              isAr
                  ? 'اختر الفئة العمرية لتحديد طريقة حساب الجرعة'
                  : 'Choose the age group to pick the dosing method',
          child: _buildPatientSelector(context, isAr),
        ),
        const SizedBox(height: 12),
        DosageStepCard(
          step: dosageStepLabel(firstStep + 1, isAr: isAr),
          title:
              _isPediatric
                  ? (isAr ? 'بيانات الطفل' : 'Child details')
                  : (isAr ? 'الجرعة المطلوبة' : 'Required dose'),
          subtitle:
              _isPediatric
                  ? (isAr
                      ? 'أدخل وزن الطفل والجرعة الموصوفة لكل كجم'
                      : 'Enter the child weight and the prescribed mg/kg dose')
                  : (isAr
                      ? 'أدخل إجمالي الجرعة الموصوفة للمريض'
                      : 'Enter the prescribed total dose for the patient'),
          child: _buildDoseInputs(context, isAr, parsed),
        ),
        const SizedBox(height: 12),
        _buildResultCard(
          context,
          isAr,
          parsed: parsed,
          hasResult: hasResult,
          isLiquid: isLiquid,
          step: dosageStepLabel(firstStep + 2, isAr: isAr),
        ),
        if (widget.guidelines != null && widget.guidelines!.isNotEmpty) ...[
          const SizedBox(height: 12),
          _buildGuidelines(context, isAr),
        ],
      ],
    );
  }

  Widget _buildPatientSelector(BuildContext context, bool isAr) {
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: _PatientOption(
              icon: LucideIcons.baby,
              title: isAr ? 'طفل' : 'Child',
              subtitle: isAr ? 'حسب الوزن (مجم/كجم)' : 'By weight (mg/kg)',
              selected: _selectedType == PatientType.pediatric,
              onTap: () => _onTypeChanged(PatientType.pediatric),
            ),
          ),
          const SizedBox(width: 9),
          Expanded(
            child: _PatientOption(
              icon: LucideIcons.user,
              title: isAr ? 'بالغ' : 'Adult',
              subtitle: isAr ? 'إجمالي الجرعة (مجم)' : 'Total dose (mg)',
              selected: _selectedType == PatientType.adult,
              onTap: () => _onTypeChanged(PatientType.adult),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDoseInputs(
    BuildContext context,
    bool isAr,
    ({double amount, String unit, double? volume, String? volumeUnit}) parsed,
  ) {
    final dosePresets =
        _isPediatric ? _pediatricDosePresets : _adultDosePresets;
    final selectedDose = _doseValue;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_isPediatric) ...[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                flex: 3,
                child: _CalcField(
                  label: isAr ? 'وزن الطفل (كجم)' : 'Child weight (kg)',
                  controller: _weightController,
                  icon: LucideIcons.scale,
                  hint: isAr ? 'مثال: 18' : 'e.g. 18',
                  suffix: isAr ? 'كجم' : 'kg',
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  inputFormatters: [
                    FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d*')),
                  ],
                  onChanged: (_) => _calculate(),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                flex: 2,
                child: _CalcField(
                  label: isAr ? 'العمر (اختياري)' : 'Age (optional)',
                  controller: _ageController,
                  suffix: isAr ? 'سنة' : 'yr',
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  onChanged: (_) {},
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children:
                _weightPresets.map((kg) {
                  return DosagePresetChip(
                    label: isAr ? '$kg كجم' : '$kg kg',
                    selected: _weightValue == kg.toDouble(),
                    onTap: () => _onWeightPreset(kg),
                  );
                }).toList(),
          ),
          const SizedBox(height: 14),
        ],
        _CalcField(
          label:
              _isPediatric
                  ? (isAr
                      ? 'الجرعة الموصوفة (مجم لكل كجم)'
                      : 'Prescribed dose (mg/kg)')
                  : (isAr
                      ? 'إجمالي الجرعة الموصوفة (مجم)'
                      : 'Prescribed total dose (mg)'),
          controller: _dosageController,
          icon: LucideIcons.syringe,
          suffix: _isPediatric ? 'mg/kg' : 'mg',
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          inputFormatters: [
            FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d*')),
          ],
          onChanged: (_) => _calculate(),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children:
              dosePresets.map((value) {
                return DosagePresetChip(
                  label:
                      isAr
                          ? '$value ${_isPediatric ? 'مجم/كجم' : 'مجم'}'
                          : '$value ${_isPediatric ? 'mg/kg' : 'mg'}',
                  selected: selectedDose == value.toDouble(),
                  onTap: () => _onDosePreset(value),
                );
              }).toList(),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Icon(
              LucideIcons.flaskConical,
              size: 14,
              color: Theme.of(context).appColors.mutedForeground,
            ),
            const SizedBox(width: 6),
            Expanded(
              child: Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 5,
                runSpacing: 2,
                children: [
                  Text(
                    isAr ? 'التركيز المستخدم:' : 'Using concentration:',
                    style: TextStyle(
                      fontSize: 11.5,
                      color: Theme.of(context).appColors.mutedForeground,
                    ),
                  ),
                  Text(
                    _concentrationSummary(parsed),
                    textDirection: TextDirection.ltr,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }

  String _concentrationSummary(
    ({double amount, String unit, double? volume, String? volumeUnit}) parsed,
  ) {
    final amount = formatDosageNumber(parsed.amount, maxDecimals: 3);
    if (parsed.volume != null) {
      return '$amount ${parsed.unit} / ${formatDosageNumber(parsed.volume, maxDecimals: 3)} ${parsed.volumeUnit ?? 'ml'}';
    }
    return '$amount ${parsed.unit}';
  }

  Widget _buildResultCard(
    BuildContext context,
    bool isAr, {
    required ({double amount, String unit, double? volume, String? volumeUnit})
    parsed,
    required bool hasResult,
    required bool isLiquid,
    required String step,
  }) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    final weight = _weightValue;
    final dose = _doseValue;

    var emptyTitle =
        isAr
            ? 'أكمل البيانات لعرض النتيجة'
            : 'Complete the fields to see the result';
    if (_isPediatric && (weight == null || weight <= 0)) {
      emptyTitle =
          isAr
              ? 'أدخل وزن الطفل لحساب الجرعة'
              : "Enter the child's weight to calculate";
    } else if (dose == null || dose <= 0) {
      emptyTitle =
          isAr
              ? 'أدخل جرعة صحيحة أكبر من صفر'
              : 'Enter a valid dose greater than zero';
    }

    return DosageStepCard(
      step: step,
      title: isAr ? 'النتيجة' : 'Result',
      subtitle:
          isAr
              ? 'تتحدّث تلقائيًا مع كل تغيير'
              : 'Updates automatically with every change',
      trailing: _StatusPill(
        active: hasResult,
        label:
            hasResult
                ? (isAr ? 'جاهزة' : 'Ready')
                : (isAr ? 'بانتظار البيانات' : 'Awaiting input'),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (hasResult) ...[
            _ResultHero(
              label:
                  isAr
                      ? 'إجمالي الجرعة المطلوبة${widget.medName != null ? ' — ${widget.medName}' : ''}'
                      : 'Total required dose${widget.medName != null ? ' — ${widget.medName}' : ''}',
              value: formatDosageNumber(_totalDoseMg),
              isLiquid: isLiquid,
            ),
            const SizedBox(height: 10),
            if (isLiquid) ...[
              Row(
                children: [
                  Expanded(
                    child: _StatBox(
                      label: isAr ? 'الحجم المطلوب' : 'Required volume',
                      value: formatDosageNumber(_volumeMl),
                      unit: isAr ? 'مل' : 'ml',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatBox(
                      label: isAr ? 'التركيز المستخدم' : 'Concentration',
                      value: _concentrationSummary(parsed),
                      compact: true,
                    ),
                  ),
                ],
              ),
            ] else ...[
              Row(
                children: [
                  Expanded(
                    child: _StatBox(
                      label:
                          isAr
                              ? 'عدد الأقراص / الكبسولات'
                              : 'Tablets / capsules',
                      value: formatDosageNumber(_units),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatBox(
                      label: isAr ? 'تركيز الوحدة' : 'Unit strength',
                      value: _concentrationSummary(parsed),
                      compact: true,
                    ),
                  ),
                ],
              ),
            ],
            if (isLiquid && _isPediatric && _volumeMl != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: appColors.muted.withValues(alpha: 0.4),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: appColors.border.withValues(alpha: 0.8),
                  ),
                ),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          LucideIcons.repeat,
                          size: 14,
                          color: appColors.mutedForeground,
                        ),
                        const SizedBox(width: 5),
                        Text(
                          isAr
                              ? 'لو الجرعة مقسمة على اليوم:'
                              : 'If divided through the day:',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: appColors.mutedForeground,
                          ),
                        ),
                      ],
                    ),
                    _SplitChip(
                      label: isAr ? 'مرتين' : '2×',
                      value:
                          '${formatDosageNumber(_volumeMl! / 2)} ${isAr ? 'مل' : 'ml'}',
                    ),
                    _SplitChip(
                      label: isAr ? '٣ مرات' : '3×',
                      value:
                          '${formatDosageNumber(_volumeMl! / 3)} ${isAr ? 'مل' : 'ml'}',
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 10),
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 7,
              runSpacing: 6,
              children: [
                Text(
                  isAr ? 'المعادلة:' : 'Formula:',
                  style: TextStyle(
                    fontSize: 11,
                    color: appColors.mutedForeground,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: appColors.muted.withValues(alpha: 0.45),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: appColors.border.withValues(alpha: 0.8),
                    ),
                  ),
                  child: Text(
                    _isPediatric
                        ? '${formatDosageNumber(weight)} kg × ${formatDosageNumber(dose)} mg/kg = ${formatDosageNumber(_totalDoseMg)} mg'
                        : '${formatDosageNumber(dose)} mg',
                    textDirection: TextDirection.ltr,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      color: theme.colorScheme.onSurface,
                      fontFamilyFallback: const ['monospace', 'Courier'],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: _copyResult,
              icon: Icon(
                _copied ? LucideIcons.check : LucideIcons.copy,
                size: 16,
              ),
              label: Text(
                _copied
                    ? (isAr ? 'تم نسخ النتيجة' : 'Result copied')
                    : (isAr ? 'نسخ النتيجة' : 'Copy result'),
              ),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(44),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(13),
                ),
                foregroundColor:
                    _copied ? appColors.success : theme.colorScheme.onSurface,
                backgroundColor:
                    _copied ? appColors.successSoft : theme.cardColor,
                side: BorderSide(
                  color: _copied ? Colors.transparent : appColors.border,
                ),
                textStyle: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  fontFamilyFallback: ['Cairo'],
                ),
              ),
            ),
          ] else ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 24),
              decoration: BoxDecoration(
                color: appColors.muted.withValues(alpha: 0.35),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: appColors.border),
              ),
              child: Column(
                children: [
                  Container(
                    width: 56,
                    height: 56,
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primary.withValues(alpha: 0.10),
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Icon(
                      LucideIcons.calculator,
                      size: 26,
                      color: theme.colorScheme.primary,
                    ),
                  ),
                  Text(
                    emptyTitle,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                      height: 1.5,
                      color: theme.colorScheme.onSurface,
                      fontFamilyFallback: const ['Cairo'],
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    isAr
                        ? 'النتيجة تظهر تلقائيًا بمجرد إدخال التركيز والجرعة والوزن (للأطفال).'
                        : 'The result appears automatically once concentration, dose and weight (for children) are entered.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 11.5,
                      height: 1.65,
                      color: appColors.mutedForeground,
                      fontFamilyFallback: const ['Cairo'],
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                LucideIcons.info,
                size: 13,
                color: appColors.mutedForeground,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  isAr
                      ? 'النتيجة إرشادية للصيادلة والأطباء — لا تُصرف دون مراجعة بشرية.'
                      : 'For guidance only (pharmacists & doctors) — do not dispense without human review.',
                  style: TextStyle(
                    fontSize: 10.5,
                    height: 1.65,
                    color: appColors.mutedForeground,
                    fontFamilyFallback: const ['Cairo'],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildGuidelines(BuildContext context, bool isAr) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    final filtered =
        widget.guidelines!.where((g) {
          if (_isPediatric) return g.isPediatric;
          return !g.isPediatric;
        }).toList();
    if (filtered.isEmpty) return const SizedBox.shrink();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: theme.cardColor,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: appColors.border.withValues(alpha: 0.65)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            isAr
                ? 'جرعات مقترحة بناءً على الحالة:'
                : 'Suggested doses by condition:',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: appColors.mutedForeground,
              fontFamilyFallback: const ['Cairo'],
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children:
                filtered.map((g) {
                  return DosagePresetChip(
                    label:
                        '${g.condition ?? (isAr ? 'عام' : 'General')} (${g.minDose?.toStringAsFixed(0) ?? '?'} mg)',
                    selected: false,
                    onTap: () {
                      final minDose = g.minDose;
                      if (minDose == null) return;
                      _dosageController.text = formatDosageNumber(
                        minDose,
                        maxDecimals: 0,
                      );
                      _calculate();
                    },
                  );
                }).toList(),
          ),
        ],
      ),
    );
  }
}

class _CalcField extends StatelessWidget {
  const _CalcField({
    required this.label,
    required this.controller,
    required this.onChanged,
    this.icon,
    this.hint,
    this.suffix,
    this.keyboardType,
    this.inputFormatters,
  });

  final String label;
  final TextEditingController controller;
  final IconData? icon;
  final ValueChanged<String> onChanged;
  final String? hint;
  final String? suffix;
  final TextInputType? keyboardType;
  final List<TextInputFormatter>? inputFormatters;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            height: 1.5,
            color: theme.colorScheme.onSurface,
            fontFamilyFallback: const ['Cairo'],
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          keyboardType: keyboardType,
          inputFormatters: inputFormatters,
          onChanged: onChanged,
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
          decoration: InputDecoration(
            isDense: true,
            hintText: hint,
            prefixIcon:
                icon == null
                    ? null
                    : Icon(icon, size: 18, color: appColors.mutedForeground),
            prefixIconConstraints:
                icon == null
                    ? null
                    : const BoxConstraints(minWidth: 42, minHeight: 42),
            suffixText: suffix,
            suffixStyle: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              color: theme.colorScheme.primary,
            ),
          ),
        ),
      ],
    );
  }
}

class _PatientOption extends StatelessWidget {
  const _PatientOption({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.all(11),
          decoration: BoxDecoration(
            color:
                selected
                    ? theme.colorScheme.primary.withValues(alpha: 0.10)
                    : appColors.muted.withValues(alpha: 0.35),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: selected ? theme.colorScheme.primary : appColors.border,
              width: 1.5,
            ),
            boxShadow:
                selected
                    ? [
                      BoxShadow(
                        color: theme.colorScheme.primary.withValues(
                          alpha: 0.14,
                        ),
                        spreadRadius: 3,
                      ),
                    ]
                    : null,
          ),
          child: Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: selected ? theme.colorScheme.primary : theme.cardColor,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: selected ? Colors.transparent : appColors.border,
                  ),
                ),
                child: Icon(
                  icon,
                  size: 20,
                  color:
                      selected
                          ? theme.colorScheme.onPrimary
                          : appColors.mutedForeground,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        height: 1.4,
                        color: theme.colorScheme.onSurface,
                        fontFamilyFallback: const ['Cairo'],
                      ),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      subtitle,
                      style: TextStyle(
                        fontSize: 10.5,
                        height: 1.45,
                        color: appColors.mutedForeground,
                        fontFamilyFallback: const ['Cairo'],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.active, required this.label});

  final bool active;
  final String label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: active ? appColors.successSoft : appColors.muted,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
          height: 1.4,
          color: active ? appColors.success : appColors.mutedForeground,
          fontFamilyFallback: const ['Cairo'],
        ),
      ),
    );
  }
}

class _ResultHero extends StatelessWidget {
  const _ResultHero({
    required this.label,
    required this.value,
    required this.isLiquid,
  });

  final String label;
  final String value;
  final bool isLiquid;

  @override
  Widget build(BuildContext context) {
    final colors =
        isLiquid
            ? const [Color(0xFF0D9488), Color(0xFF16A34A)]
            : const [Color(0xFF2563EB), Color(0xFF0891B2)];
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: colors,
        ),
        boxShadow: [
          BoxShadow(
            color: colors.first.withValues(alpha: 0.30),
            blurRadius: 22,
            offset: const Offset(0, 10),
            spreadRadius: -4,
          ),
        ],
      ),
      child: Stack(
        children: [
          Positioned(
            top: -95,
            left: -45,
            child: Container(
              width: 180,
              height: 180,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.14),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    height: 1.6,
                    color: Colors.white.withValues(alpha: 0.92),
                    fontFamilyFallback: const ['Cairo'],
                  ),
                ),
                const SizedBox(height: 2),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.baseline,
                    textBaseline: TextBaseline.alphabetic,
                    children: [
                      Text(
                        value,
                        style: const TextStyle(
                          fontSize: 38,
                          fontWeight: FontWeight.w800,
                          height: 1.15,
                          letterSpacing: -0.8,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        'mg',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: Colors.white.withValues(alpha: 0.9),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _StatBox extends StatelessWidget {
  const _StatBox({
    required this.label,
    required this.value,
    this.unit,
    this.compact = false,
  });

  final String label;
  final String value;
  final String? unit;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: theme.cardColor,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: appColors.border.withValues(alpha: 0.8)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 10.5,
              height: 1.5,
              color: appColors.mutedForeground,
              fontFamilyFallback: const ['Cairo'],
            ),
          ),
          const SizedBox(height: 2),
          Directionality(
            textDirection: TextDirection.ltr,
            child: Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 4,
              children: [
                Text(
                  value,
                  style: TextStyle(
                    fontSize: compact ? 13 : 17,
                    fontWeight: FontWeight.w800,
                    height: 1.45,
                    color: theme.colorScheme.onSurface,
                  ),
                ),
                if (unit != null)
                  Text(
                    unit!,
                    textDirection: TextDirection.rtl,
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      color: theme.colorScheme.onSurface,
                      fontFamilyFallback: const ['Cairo'],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SplitChip extends StatelessWidget {
  const _SplitChip({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: theme.colorScheme.primary.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Wrap(
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 5,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
              color: theme.appColors.mutedForeground,
              fontFamilyFallback: const ['Cairo'],
            ),
          ),
          Text(
            value,
            textDirection: TextDirection.ltr,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w800,
              color: theme.colorScheme.primary,
              fontFamilyFallback: const ['Cairo'],
            ),
          ),
        ],
      ),
    );
  }
}
