import 'package:flutter/material.dart';
import 'package:lucide_icons/lucide_icons.dart';
import 'package:mediswitch/core/utils/dosage_parser.dart';
import 'package:mediswitch/presentation/theme/app_colors_extension.dart';
import 'package:mediswitch/presentation/widgets/banner_ad_widget.dart';
import 'package:mediswitch/presentation/widgets/details/universal_dosage_calculator.dart';
import 'package:mediswitch/presentation/widgets/dosage_calculator_ui.dart';

const List<String> _concentrationPresets = [
  '250mg/5ml',
  '125mg/5ml',
  '100mg/1ml',
  '500mg',
  '1g',
];

class StandAlonePediatricCalculatorScreen extends StatefulWidget {
  /// Creates a new [StandAlonePediatricCalculatorScreen] instance.
  const StandAlonePediatricCalculatorScreen({super.key});

  @override
  State<StandAlonePediatricCalculatorScreen> createState() =>
      _StandAlonePediatricCalculatorScreenState();
}

/// State for [StandAlonePediatricCalculatorScreen].
class _StandAlonePediatricCalculatorScreenState
    extends State<StandAlonePediatricCalculatorScreen> {
  final _concentrationController = TextEditingController();
  String _concentration = '';

  @override
  void dispose() {
    _concentrationController.dispose();
    super.dispose();
  }

  void _applyConcentration(String value) {
    _concentrationController.value = TextEditingValue(
      text: value,
      selection: TextSelection.collapsed(offset: value.length),
    );
    setState(() => _concentration = value);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    final trimmed = _concentration.trim();
    final parsed =
        trimmed.isEmpty ? null : DosageParser.parseConcentration(trimmed);
    final hasInvalidFormula = trimmed.isNotEmpty && parsed == null;

    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      bottomNavigationBar: const SafeArea(
        child: BannerAdWidget(placement: BannerAdPlacement.otherBottom),
      ),
      appBar: AppBar(
        backgroundColor: theme.scaffoldBackgroundColor,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: Icon(Icons.arrow_back, color: theme.colorScheme.onSurface),
          onPressed: () => Navigator.of(context).maybePop(),
        ),
        title: Text(
          isAr ? 'حاسبة الجرعات' : 'Dose Calculator',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: theme.colorScheme.onSurface,
            fontFamilyFallback: const ['Cairo'],
          ),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 6, 16, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _buildHero(context, isAr),
            const SizedBox(height: 14),
            _buildConcentrationCard(
              context,
              isAr,
              parsed: parsed,
              hasInvalidFormula: hasInvalidFormula,
            ),
            const SizedBox(height: 12),
            if (parsed != null)
              UniversalDosageCalculator(concentration: trimmed, startStep: 2)
            else if (hasInvalidFormula)
              _buildFormulaWarning(context, isAr)
            else
              _buildStartPrompt(context, isAr),
            const SizedBox(height: 12),
            _buildTipsCard(context, isAr),
            const SizedBox(height: 8),
            _buildFeatureRow(context, isAr),
            if (trimmed.isNotEmpty && parsed == null)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      LucideIcons.info,
                      size: 13,
                      color: appColors.mutedForeground,
                    ),
                    const SizedBox(width: 5),
                    Flexible(
                      child: Text(
                        isAr
                            ? 'اختر مثالًا سريعًا من الأعلى للبدء فورًا.'
                            : 'Pick a quick example above to start right away.',
                        style: TextStyle(
                          fontSize: 11,
                          color: appColors.mutedForeground,
                          fontFamilyFallback: const ['Cairo'],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildHero(BuildContext context, bool isAr) {
    return Container(
      clipBehavior: Clip.antiAlias,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF2563EB), Color(0xFF0891B2)],
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF2563EB).withValues(alpha: 0.28),
            blurRadius: 24,
            offset: const Offset(0, 12),
            spreadRadius: -6,
          ),
        ],
      ),
      child: Stack(
        children: [
          Positioned(
            top: -70,
            right: -40,
            child: Container(
              width: 170,
              height: 170,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.10),
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 58,
                    height: 58,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.25),
                      ),
                    ),
                    child: const Icon(
                      LucideIcons.calculator,
                      size: 28,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          isAr ? 'أدوات MediSwitch' : 'MediSwitch tools',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: Colors.white.withValues(alpha: 0.85),
                            fontFamilyFallback: const ['Cairo'],
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          isAr ? 'حاسبة الجرعات' : 'Dose Calculator',
                          style: const TextStyle(
                            fontSize: 23,
                            fontWeight: FontWeight.w800,
                            height: 1.3,
                            color: Colors.white,
                            fontFamilyFallback: ['Cairo'],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                isAr
                    ? 'احسب جرعة الطفل حسب الوزن أو جرعة البالغ، وحوّل النتيجة فورًا إلى مللي من الشراب أو عدد الأقراص والكبسولات — تدعم أشهر تركيزات الأدوية.'
                    : 'Calculate a child’s weight-based dose or an adult dose, and convert the result instantly into syrup millilitres or tablets — supports common medicine concentrations.',
                style: TextStyle(
                  fontSize: 12.5,
                  height: 1.75,
                  color: Colors.white.withValues(alpha: 0.92),
                  fontFamilyFallback: const ['Cairo'],
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _HeroChip(
                    label: isAr ? 'أطفال وبالغين' : 'Children & adults',
                  ),
                  _HeroChip(label: isAr ? 'شراب وأقراص' : 'Syrups & tablets'),
                  _HeroChip(label: isAr ? 'نتيجة فورية' : 'Instant result'),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildConcentrationCard(
    BuildContext context,
    bool isAr, {
    required ({double amount, String unit, double? volume, String? volumeUnit})?
    parsed,
    required bool hasInvalidFormula,
  }) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;

    String? parsedLabel;
    if (parsed != null) {
      final amount = formatDosageNumber(parsed.amount, maxDecimals: 3);
      if (parsed.volume != null) {
        final volume = formatDosageNumber(parsed.volume, maxDecimals: 3);
        parsedLabel =
            '$amount ${parsed.unit} / $volume ${parsed.volumeUnit ?? 'ml'}';
      } else {
        parsedLabel = '$amount ${parsed.unit}';
      }
    }

    return DosageStepCard(
      step: dosageStepLabel(1, isAr: isAr),
      title: isAr ? 'تركيز الدواء' : 'Medicine concentration',
      subtitle:
          isAr
              ? 'اكتب التركيز كما هو على العلبة أو اختر من الأمثلة'
              : 'Type the concentration as printed on the pack or pick an example',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            isAr
                ? 'التركيز (مجم لكل مل أو وحدة)'
                : 'Concentration (mg per ml or unit)',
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
            controller: _concentrationController,
            textDirection: TextDirection.ltr,
            textAlign: TextAlign.left,
            autocorrect: false,
            enableSuggestions: false,
            onChanged: (value) => setState(() => _concentration = value),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.2,
            ),
            decoration: InputDecoration(
              hintText: '250mg/5ml',
              isDense: true,
              prefixIcon: Icon(
                LucideIcons.flaskConical,
                size: 18,
                color: appColors.mutedForeground,
              ),
              prefixIconConstraints: const BoxConstraints(
                minWidth: 42,
                minHeight: 42,
              ),
            ),
          ),
          if (parsed != null && parsedLabel != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    LucideIcons.checkCircle,
                    size: 15,
                    color: appColors.success,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 5,
                      runSpacing: 2,
                      children: [
                        Text(
                          isAr ? 'صيغة صحيحة:' : 'Valid formula:',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            height: 1.5,
                            color: appColors.success,
                            fontFamilyFallback: const ['Cairo'],
                          ),
                        ),
                        Text(
                          parsedLabel,
                          textDirection: TextDirection.ltr,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: appColors.success,
                          ),
                        ),
                        if (parsed.volume == null)
                          Text(
                            isAr ? '(قرص / كبسولة)' : '(tablet / capsule)',
                            style: TextStyle(
                              fontSize: 11.5,
                              height: 1.5,
                              color: appColors.success,
                              fontFamilyFallback: const ['Cairo'],
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            )
          else if (hasInvalidFormula)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(LucideIcons.xCircle, size: 15, color: appColors.danger),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 5,
                      runSpacing: 2,
                      children: [
                        Text(
                          isAr
                              ? 'صيغة غير مفهومة — جرّب'
                              : 'Unrecognized formula — try',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            height: 1.5,
                            color: appColors.danger,
                            fontFamilyFallback: const ['Cairo'],
                          ),
                        ),
                        Text(
                          '250mg/5ml',
                          textDirection: TextDirection.ltr,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: appColors.danger,
                          ),
                        ),
                        Text(
                          isAr ? 'أو' : 'or',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: appColors.danger,
                            fontFamilyFallback: const ['Cairo'],
                          ),
                        ),
                        Text(
                          '500mg',
                          textDirection: TextDirection.ltr,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: appColors.danger,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                isAr ? 'أمثلة سريعة:' : 'Quick examples:',
                style: TextStyle(
                  fontSize: 11,
                  color: appColors.mutedForeground,
                  fontFamilyFallback: const ['Cairo'],
                ),
              ),
              ..._concentrationPresets.map((preset) {
                return DosagePresetChip(
                  label: preset,
                  selected: trimmedEquals(_concentration, preset),
                  ltr: true,
                  onTap: () => _applyConcentration(preset),
                );
              }),
            ],
          ),
        ],
      ),
    );
  }

  bool trimmedEquals(String a, String b) => a.trim() == b;

  Widget _buildStartPrompt(BuildContext context, bool isAr) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 22),
      decoration: BoxDecoration(
        color: theme.cardColor,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: appColors.border.withValues(alpha: 0.65)),
        boxShadow: appColors.shadowSm,
      ),
      child: Column(
        children: [
          Container(
            width: 52,
            height: 52,
            margin: const EdgeInsets.only(bottom: 10),
            decoration: BoxDecoration(
              color: theme.colorScheme.primary.withValues(alpha: 0.10),
              borderRadius: BorderRadius.circular(17),
            ),
            child: Icon(
              LucideIcons.sparkles,
              size: 23,
              color: theme.colorScheme.primary,
            ),
          ),
          Text(
            isAr
                ? 'ابدأ بإدخال تركيز الدواء'
                : 'Start by entering the concentration',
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
                ? 'بعد إدخال تركيز صحيح زي 250mg/5ml هتظهر خطوات حساب الجرعة والنتيجة فورًا.'
                : 'Once a valid concentration is entered (e.g. 250mg/5ml), the dose steps and live result appear right away.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 11.5,
              height: 1.7,
              color: appColors.mutedForeground,
              fontFamilyFallback: const ['Cairo'],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFormulaWarning(BuildContext context, bool isAr) {
    final appColors = Theme.of(context).appColors;
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: appColors.warningSoft,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: appColors.warning.withValues(alpha: 0.35)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            LucideIcons.alertTriangle,
            size: 18,
            color: appColors.warningForeground,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              isAr
                  ? 'أدخل صيغة تركيز صحيحة زي 250mg/5ml أو 500mg عشان نقدر نحسب الجرعة.'
                  : 'Enter a valid concentration format (e.g. 250mg/5ml or 500mg) to calculate the dose.',
              style: TextStyle(
                color: appColors.warningForeground,
                fontSize: 12,
                height: 1.6,
                fontFamilyFallback: const ['Cairo'],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTipsCard(BuildContext context, bool isAr) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    final tips =
        isAr
            ? const [
              'تأكد أن الجرعة المكتوبة بوحدة مجم/كجم مناسبة لعمر ووزن الطفل.',
              'في الشراب: رجّ الزجاجة جيدًا واستخدم سرنجة القياس المرفقة.',
              'راجع الصيدلي أو الطبيب قبل تبديل شكل الدواء أو تركيزه.',
            ]
            : const [
              'Make sure the prescribed mg/kg dose suits the child’s age and weight.',
              'For syrups: shake the bottle well and use the supplied measuring syringe.',
              'Consult the pharmacist or doctor before switching the dosage form or strength.',
            ];

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: theme.cardColor,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: appColors.border.withValues(alpha: 0.65)),
        boxShadow: appColors.shadowSm,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.shieldCheck, size: 18, color: appColors.success),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  isAr
                      ? 'تذكير سريع قبل الصرف'
                      : 'Quick reminder before dispensing',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
                    color: theme.colorScheme.onSurface,
                    fontFamilyFallback: const ['Cairo'],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 9),
          ...tips.map(
            (tip) => Padding(
              padding: const EdgeInsets.only(bottom: 7),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 6,
                    height: 6,
                    margin: const EdgeInsets.only(top: 7),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Text(
                      tip,
                      style: TextStyle(
                        fontSize: 11.5,
                        height: 1.7,
                        color: appColors.mutedForeground,
                        fontFamilyFallback: const ['Cairo'],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFeatureRow(BuildContext context, bool isAr) {
    final appColors = Theme.of(context).appColors;
    final items = [
      (LucideIcons.droplet, isAr ? 'شراب' : 'Syrups'),
      (LucideIcons.pill, isAr ? 'أقراص وكبسولات' : 'Tablets & capsules'),
      (LucideIcons.sparkles, isAr ? 'حساب فوري' : 'Instant math'),
    ];
    return Wrap(
      alignment: WrapAlignment.center,
      spacing: 8,
      runSpacing: 8,
      children:
          items.map((item) {
            return Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: Theme.of(context).cardColor,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(
                  color: appColors.border.withValues(alpha: 0.8),
                ),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(item.$1, size: 13, color: appColors.mutedForeground),
                  const SizedBox(width: 5),
                  Text(
                    item.$2,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                      color: appColors.mutedForeground,
                      fontFamilyFallback: const ['Cairo'],
                    ),
                  ),
                ],
              ),
            );
          }).toList(),
    );
  }
}

class _HeroChip extends StatelessWidget {
  const _HeroChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(LucideIcons.check, size: 13, color: Colors.white),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: Colors.white,
              fontFamilyFallback: ['Cairo'],
            ),
          ),
        ],
      ),
    );
  }
}
