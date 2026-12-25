import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/persian_format.dart';

/// فیلد ورودی مبلغ با قالب‌بندی زنده‌ی ارقام فارسی و جداکننده هزارگان (٬)
/// — مقدار خام فارسی/عربی/انگلیسی کیبورد پذیرفته می‌شود.
class CurrencyField extends StatefulWidget {
  final String label;
  final String? hint;
  final int? initialValue;
  final ValueChanged<int?> onChanged;
  final String? suffix;
  final bool enabled;
  final String? errorText;

  const CurrencyField({
    super.key,
    required this.label,
    this.hint,
    this.initialValue,
    required this.onChanged,
    this.suffix,
    this.enabled = true,
    this.errorText,
  });

  @override
  State<CurrencyField> createState() => _CurrencyFieldState();
}

class _CurrencyFieldState extends State<CurrencyField> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(
      text: widget.initialValue == null ? '' : formatWithSeparator(widget.initialValue!),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: _controller,
      enabled: widget.enabled,
      keyboardType: const TextInputType.numberWithOptions(signed: false, decimal: false),
      inputFormatters: [PersianNumberFormatter(), LengthLimitingTextInputFormatter(16)],
      textDirection: TextDirection.rtl,
      onChanged: (v) => widget.onChanged(parsePersianNumber(v)),
      decoration: InputDecoration(
        labelText: widget.label,
        hintText: widget.hint,
        suffixText: widget.suffix ?? 'تومان',
        errorText: widget.errorText,
      ),
    );
  }
}
