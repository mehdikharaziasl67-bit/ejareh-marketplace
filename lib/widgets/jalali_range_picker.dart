import 'package:flutter/material.dart';

import '../core/jalali.dart';
import '../core/persian_format.dart';

class JalaliDateRange {
  final JalaliDate? start;
  final JalaliDate? end;
  const JalaliDateRange({this.start, this.end});

  int? get nights =>
      (start != null && end != null) ? end!.differenceInDays(start!) : null;

  JalaliDateRange copyWith({JalaliDate? start, JalaliDate? end, bool clearEnd = false}) =>
      JalaliDateRange(start: start ?? this.start, end: clearEnd ? null : (end ?? this.end));
}

String jalaliRangeLabel(JalaliDateRange range) {
  if (range.start == null) return 'انتخاب تاریخ';
  final s = '${toPersianDigits(range.start!.day.toString())} ${JalaliDate.monthNames[range.start!.month - 1]}';
  if (range.end == null) return s;
  final sameMonth = range.start!.month == range.end!.month && range.start!.year == range.end!.year;
  final e = sameMonth
      ? toPersianDigits(range.end!.day.toString())
      : '${toPersianDigits(range.end!.day.toString())} ${JalaliDate.monthNames[range.end!.month - 1]}';
  final nights = range.nights ?? 0;
  return '$s تا $e ${toPersianDigits(range.end!.year.toString())} • ${toPersianDigits(nights.toString())} شب';
}

/// تقویم جلالی واقعی با پشتیبانی از رنج تاریخ و روزهای غیرفعال
Future<JalaliDateRange?> showJalaliRangePicker(
  BuildContext context, {
  JalaliDate? initialStart,
  JalaliDate? initialEnd,
  Set<String> unavailableIso = const {},
  int? minNights,
  int? maxNights,
}) {
  return showModalBottomSheet<JalaliDateRange>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _JalaliRangeSheet(
      initialStart: initialStart,
      initialEnd: initialEnd,
      unavailableIso: unavailableIso,
      minNights: minNights,
      maxNights: maxNights,
    ),
  );
}

class _JalaliRangeSheet extends StatefulWidget {
  final JalaliDate? initialStart;
  final JalaliDate? initialEnd;
  final Set<String> unavailableIso;
  final int? minNights;
  final int? maxNights;

  const _JalaliRangeSheet({
    this.initialStart,
    this.initialEnd,
    required this.unavailableIso,
    this.minNights,
    this.maxNights,
  });

  @override
  State<_JalaliRangeSheet> createState() => _JalaliRangeSheetState();
}

class _JalaliRangeSheetState extends State<_JalaliRangeSheet> {
  late JalaliDate _visible; // اولین روز ماهِ در حال نمایش
  late JalaliDate _today;
  JalaliDate? _start;
  JalaliDate? _end;
  String? _warning;

  @override
  void initState() {
    super.initState();
    _today = JalaliDate.fromGregorian(DateTime.now());
    _start = widget.initialStart;
    _end = widget.initialEnd;
    final base = _start ?? _today;
    _visible = JalaliDate(base.year, base.month, 1);
  }

  void _changeMonth(int delta) {
    var y = _visible.year;
    var m = _visible.month + delta;
    if (m > 12) { m = 1; y += 1; }
    if (m < 1) { m = 12; y -= 1; }
    setState(() => _visible = JalaliDate(y, m, 1));
  }

  void _pick(JalaliDate day) {
    setState(() {
      _warning = null;
      if (_start == null || (_start != null && _end != null)) {
        _start = day;
        _end = null;
        return;
      }
      if (day.isBefore(_start!)) {
        _start = day;
        return;
      }
      // اگر در رنج روز غیرفعال باشد قبول نکن
      final nights = day.differenceInDays(_start!);
      var d = _start!;
      while (d.isBefore(day)) {
        d = d.addDays(1);
        if (widget.unavailableIso.contains(d.toIso())) {
          _warning = 'روزهای غیرفعال در بازه انتخابی قرار دارد.';
          return;
        }
      }
      if (widget.minNights != null && nights < widget.minNights!) {
        _warning = 'حداقل ${toPersianDigits(widget.minNights.toString())} شب باید انتخاب شود.';
        return;
      }
      if (widget.maxNights != null && nights > widget.maxNights!) {
        _warning = 'حداکثر ${toPersianDigits(widget.maxNights.toString())} شب قابل انتخاب است.';
        return;
      }
      _end = day;
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final daysInMonth = JalaliDate.daysInMonth(_visible.year, _visible.month);
    final leading = JalaliDate(_visible.year, _visible.month, 1).weekday;
    final cells = leading + daysInMonth;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
      child: SingleChildScrollView(
        child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(width: 40, height: 4, decoration: BoxDecoration(color: scheme.outlineVariant, borderRadius: BorderRadius.circular(2))),
          const SizedBox(height: 12),
          // سربرگ
          Row(
            children: [
              IconButton(onPressed: () => _changeMonth(-1), icon: const Icon(Icons.chevron_right)),
              Expanded(
                child: Text(
                  '${JalaliDate.monthNames[_visible.month - 1]} ${toPersianDigits(_visible.year.toString())}',
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
              ),
              IconButton(onPressed: () => _changeMonth(1), icon: const Icon(Icons.chevron_left)),
            ],
          ),
          const SizedBox(height: 4),
          TextButton(
            onPressed: () => setState(() {
              _today = JalaliDate.fromGregorian(DateTime.now());
              _visible = JalaliDate(_today.year, _today.month, 1);
              _start = _today;
              _end = null;
              _warning = null;
            }),
            child: const Text('امروز'),
          ),
          const SizedBox(height: 6),
          // روزهای هفته (شنبه اول)
          Row(
            children: JalaliDate.weekdayNames
                .map((w) => Expanded(
                      child: Center(
                        child: Text(
                          w.substring(0, 1),
                          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: scheme.onSurfaceVariant),
                        ),
                      ),
                    ))
                .toList(),
          ),
          const SizedBox(height: 4),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: cells,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 7,
              childAspectRatio: 1.15,
            ),
            itemBuilder: (context, index) {
              if (index < leading) return const SizedBox.shrink();
              final day = index - leading + 1;
              final date = JalaliDate(_visible.year, _visible.month, day);
              final iso = date.toIso();
              final unavailable = widget.unavailableIso.contains(iso);
              final isPast = date.isBefore(_today);
              final disabled = unavailable || isPast;

              final isStart = _start?.isSameDay(date) ?? false;
              final isEnd = _end?.isSameDay(date) ?? false;
              final inRange = _start != null && _end != null && date.isAfter(_start!) && date.isBefore(_end!);

              Color? bg;
              Color fg = scheme.onSurface;
              if (isStart || isEnd) {
                bg = scheme.primary;
                fg = scheme.onPrimary;
              } else if (inRange) {
                bg = scheme.primaryContainer.withValues(alpha: 0.5);
              } else if (disabled) {
                fg = scheme.onSurface.withValues(alpha: 0.25);
              }
              if (date.isSameDay(_today) && bg == null) {
                fg = scheme.primary;
              }

              return Padding(
                padding: const EdgeInsets.all(2),
                child: InkWell(
                  onTap: disabled ? null : () => _pick(date),
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    decoration: BoxDecoration(
                      color: bg,
                      borderRadius: BorderRadius.circular(10),
                      border: date.isSameDay(_today) ? Border.all(color: scheme.primary.withValues(alpha: 0.6)) : null,
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      toPersianDigits(day.toString()),
                      style: TextStyle(
                        fontSize: 15,
                        color: fg,
                        fontWeight: (isStart || isEnd || date.isSameDay(_today)) ? FontWeight.w700 : FontWeight.w300,
                        decoration: disabled && unavailable ? TextDecoration.lineThrough : null,
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
          if (_warning != null) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                const Icon(Icons.warning_amber_rounded, size: 16, color: Color(0xFFF59E0B)),
                const SizedBox(width: 6),
                Expanded(child: Text(_warning!, style: TextStyle(fontSize: 13, color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFFFBBF24) : const Color(0xFFB45309)))),
              ],
            ),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  jalaliRangeLabel(JalaliDateRange(start: _start, end: _end)),
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                ),
              ),
              TextButton(
                onPressed: () => setState(() { _start = null; _end = null; _warning = null; }),
                child: const Text('پاک‌کردن'),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _start == null ? null : () => Navigator.of(context).pop(JalaliDateRange(start: _start, end: _end)),
                style: FilledButton.styleFrom(
                  minimumSize: const Size(88, 44),
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                ),
                child: const Text('تایید'),
              ),
            ],
          ),
        ],
      ),
          ),
    );

  }
}
