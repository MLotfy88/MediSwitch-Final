import 'package:flutter/material.dart';
import 'package:mediswitch/presentation/theme/app_colors_extension.dart';

/// Converts a 1-based step number to Arabic-Indic digits when [isAr] is true.
String dosageStepLabel(int step, {required bool isAr}) {
  if (!isAr) return '$step';
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return '$step'.split('').map((d) {
    final n = int.tryParse(d);
    return n == null ? d : digits[n];
  }).join();
}

/// Formats a number with up to [maxDecimals] decimals and no trailing zeros.
String formatDosageNumber(num? value, {int maxDecimals = 2}) {
  if (value == null || value.isNaN || value.isInfinite) return '—';
  var text = value.toStringAsFixed(maxDecimals);
  if (text.contains('.')) {
    text = text.replaceFirst(RegExp(r'0+$'), '');
    text = text.replaceFirst(RegExp(r'\.$'), '');
  }
  return text;
}

/// Card shell used by the dosage calculator steps (badge + title + body).
class DosageStepCard extends StatelessWidget {
  /// Creates a step card with a numbered badge.
  const DosageStepCard({
    required this.step,
    required this.title,
    required this.child,
    this.subtitle,
    this.trailing,
    super.key,
  });

  /// Step label shown inside the badge (e.g. "١" or "1").
  final String step;

  /// Card title.
  final String title;

  /// Optional supporting text under the title.
  final String? subtitle;

  /// Optional widget shown at the end of the title row (e.g. a status pill).
  final Widget? trailing;

  /// Card body.
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: theme.cardColor,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: appColors.border.withValues(alpha: 0.65)),
        boxShadow: appColors.shadowSm,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 30,
                height: 30,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: theme.colorScheme.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  step,
                  style: TextStyle(
                    color: theme.colorScheme.primary,
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    height: 1,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        height: 1.4,
                        color: theme.colorScheme.onSurface,
                      ),
                    ),
                    if (subtitle != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 1),
                        child: Text(
                          subtitle!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            fontSize: 11.5,
                            height: 1.55,
                            color: appColors.mutedForeground,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: 8), trailing!],
            ],
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

/// Rounded selectable chip used for calculator presets.
class DosagePresetChip extends StatelessWidget {
  /// Creates a selectable preset chip.
  const DosagePresetChip({
    required this.label,
    required this.selected,
    required this.onTap,
    this.ltr = false,
    super.key,
  });

  /// Chip text.
  final String label;

  /// Whether the chip is currently selected.
  final bool selected;

  /// Tap callback.
  final VoidCallback onTap;

  /// Forces left-to-right text (useful for Latin units like `250mg/5ml`).
  final bool ltr;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final appColors = theme.appColors;
    final foreground =
        selected ? theme.colorScheme.onPrimary : theme.colorScheme.onSurface;

    return Material(
      color:
          selected
              ? theme.colorScheme.primary
              : appColors.muted.withValues(alpha: 0.55),
      elevation: selected ? 2 : 0,
      shadowColor: theme.colorScheme.primary.withValues(alpha: 0.4),
      shape: StadiumBorder(
        side: BorderSide(
          color: selected ? Colors.transparent : appColors.border,
        ),
      ),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          child: Text(
            label,
            textDirection: ltr ? TextDirection.ltr : null,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              height: 1.4,
              color: foreground,
            ),
          ),
        ),
      ),
    );
  }
}
