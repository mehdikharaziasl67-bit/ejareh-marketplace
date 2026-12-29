import 'package:flutter/material.dart';

import '../core/iran_locations.dart';
import '../core/search_city.dart';

/// نمایش انتخاب‌گر چندشهرتی (هم‌تراز دیالوگ انتخاب شهر سایت) به‌صورت شیت.
/// خروجی: فهرست نرمال‌شده شهرها (خالی = همه شهرها) یا null در صورت انصراف.
Future<List<String>?> showCityPicker(
  BuildContext context, {
  required List<String> appliedCities,
}) {
  return showModalBottomSheet<List<String>>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _CityPickerSheet(appliedCities: appliedCities),
  );
}

enum _Tri { all, some, none }

class _CityPickerSheet extends StatefulWidget {
  final List<String> appliedCities;
  const _CityPickerSheet({required this.appliedCities});

  @override
  State<_CityPickerSheet> createState() => _CityPickerSheetState();
}

class _CityPickerSheetState extends State<_CityPickerSheet> {
  late Set<String> _draft;
  final _queryController = TextEditingController();
  String _query = '';
  final Set<String> _expanded = {};
  List<String> _recents = const [];

  @override
  void initState() {
    super.initState();
    _draft = normalizeCitySelection(widget.appliedCities).toSet();
    _loadRecents();
  }

  Future<void> _loadRecents() async {
    final recents = await readRecentCities();
    if (!mounted) return;
    setState(() => _recents = recents.where(allCityNamesInOrder.contains).toList());
  }

  @override
  void dispose() {
    _queryController.dispose();
    super.dispose();
  }

  List<String> get _normalizedDraft => normalizeCitySelection(_draft);

  bool get _applyDisabled {
    if (_draft.isEmpty) return true;
    final applied = normalizeCitySelection(widget.appliedCities);
    final draft = _normalizedDraft;
    if (draft.length != applied.length) return false;
    for (var i = 0; i < draft.length; i++) {
      if (draft[i] != applied[i]) return false;
    }
    return true;
  }

  /// اگر همه تیک خورده باشند همه را برمی‌دارد، وگرنه همه را تیک می‌زند (هم‌تراز سایت)
  void _toggleNames(List<String> names) {
    setState(() {
      if (names.every(_draft.contains)) {
        _draft.removeAll(names);
      } else {
        _draft.addAll(names);
      }
    });
  }

  void _apply() {
    final result = _normalizedDraft;
    pushRecentCities(result);
    Navigator.of(context).pop(result);
  }

  _Tri _triState(List<String> names) {
    final count = names.where(_draft.contains).length;
    if (count == 0) return _Tri.none;
    return count == names.length ? _Tri.all : _Tri.some;
  }

  Widget _triIcon(_Tri state, ColorScheme scheme) => Icon(
        state == _Tri.all
            ? Icons.check_box
            : state == _Tri.some
                ? Icons.indeterminate_check_box
                : Icons.check_box_outline_blank,
        size: 22,
        color: state == _Tri.none
            ? scheme.onSurfaceVariant.withValues(alpha: 0.6)
            : scheme.primary,
      );

  Widget _cityRow(String name, ColorScheme scheme) {
    final checked = _draft.contains(name);
    return InkWell(
      onTap: () => _toggleNames([name]),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: Row(
          children: [
            Icon(
              checked ? Icons.check_box : Icons.check_box_outline_blank,
              size: 22,
              color: checked ? scheme.primary : scheme.onSurfaceVariant.withValues(alpha: 0.6),
            ),
            const SizedBox(width: 12),
            Text(name, style: const TextStyle(fontSize: 16)),
          ],
        ),
      ),
    );
  }

  Widget _draftChip(String city, ColorScheme scheme, {VoidCallback? onRemove}) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: scheme.primaryContainer,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: scheme.primary.withValues(alpha: 0.35)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              city,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: scheme.onPrimaryContainer,
              ),
            ),
            const SizedBox(width: 4),
            InkWell(
              onTap: onRemove ?? () => _toggleNames([city]),
              child: Icon(Icons.close, size: 14, color: scheme.onPrimaryContainer),
            ),
          ],
        ),
      );

  Widget _provinceBlock(IranProvince prov, ColorScheme scheme) {
    final names = prov.cities.toList();
    final open = _expanded.contains(prov.name);
    return Container(
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5)),
        ),
      ),
      child: Column(
        children: [
          Row(
            children: [
              InkWell(
                onTap: () => _toggleNames(names),
                borderRadius: BorderRadius.circular(8),
                child: Padding(
                  padding: const EdgeInsets.all(6),
                  child: _triIcon(_triState(names), scheme),
                ),
              ),
              Expanded(
                child: InkWell(
                  onTap: () => setState(() {
                    if (open) {
                      _expanded.remove(prov.name);
                    } else {
                      _expanded.add(prov.name);
                    }
                  }),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(prov.name,
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                        ),
                        Icon(
                          open ? Icons.expand_more : Icons.chevron_left,
                          size: 20,
                          color: scheme.onSurfaceVariant,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          if (open)
            Padding(
              padding: const EdgeInsets.only(right: 34, bottom: 8),
              child: Column(
                children: names.map((n) => _cityRow(n, scheme)).toList(),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final allNames = allCityNamesInOrder;
    final q = _query.trim();
    final searching = q.isNotEmpty;
    final searchResults = searching ? allNames.where((n) => n.contains(q)).toList() : null;
    final allTicked = _draft.length == allNames.length && _draft.isNotEmpty;

    return FractionallySizedBox(
      heightFactor: 0.92,
      child: Material(
        color: scheme.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
        clipBehavior: Clip.antiAlias,
        child: Column(
          children: [
            // ---------- سربرگ ----------
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 8, 0),
              child: Row(
                children: [
                  const Text('انتخاب شهر',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const Spacer(),
                  InkWell(
                    onTap: () => setState(_draft.clear),
                    borderRadius: BorderRadius.circular(999),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: scheme.errorContainer,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        'حذف همه',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: scheme.onErrorContainer,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close),
                    tooltip: 'بستن',
                  ),
                ],
              ),
            ),
            // ---------- تب‌ها ----------
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.only(bottom: 6),
                    decoration: BoxDecoration(
                      border: Border(
                        bottom: BorderSide(color: scheme.primary, width: 2),
                      ),
                    ),
                    child: Text(
                      'لیست شهرها',
                      style: TextStyle(
                          fontSize: 16, fontWeight: FontWeight.w700, color: scheme.primary),
                    ),
                  ),
                  const SizedBox(width: 20),
                  Text(
                    'نقشه (به‌زودی)',
                    style: TextStyle(
                      fontSize: 16,
                      color: scheme.onSurfaceVariant.withValues(alpha: 0.5),
                    ),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            // ---------- جستجو ----------
            Padding(
              padding: const EdgeInsets.all(16),
              child: TextField(
                controller: _queryController,
                onChanged: (v) => setState(() => _query = v),
                decoration: const InputDecoration(
                  hintText: 'جستجو در شهرهای ایران...',
                  prefixIcon: Icon(Icons.search, size: 18),
                  isDense: true,
                ),
              ),
            ),
            // ---------- چیپ‌های انتخاب‌شده ----------
            if (_draft.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
                child: allTicked
                    ? Align(
                        alignment: Alignment.centerRight,
                        child: _draftChip('کل ایران', scheme, onRemove: () => setState(_draft.clear)),
                      )
                    : ConstrainedBox(
                        constraints: const BoxConstraints(maxHeight: 96),
                        child: SingleChildScrollView(
                          child: Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _normalizedDraft
                                .map((c) => _draftChip(c, scheme))
                                .toList(),
                          ),
                        ),
                      ),
              ),
            // ---------- بدنه ----------
            Expanded(
              child: searching
                  ? (searchResults!.isEmpty
                      ? Center(
                          child: Text(
                            'شهری با این نام پیدا نشد.',
                            style: TextStyle(color: scheme.onSurfaceVariant),
                          ),
                        )
                      : ListView(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          children: searchResults.map((n) => _cityRow(n, scheme)).toList(),
                        ))
                  : ListView(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      children: [
                        if (_recents.isNotEmpty) ...[
                          const Padding(
                            padding: EdgeInsets.only(top: 4, bottom: 4),
                            child: Text('انتخاب‌های قبلی',
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                          ),
                          ..._recents.map((n) => _cityRow(n, scheme)),
                          const SizedBox(height: 8),
                        ],
                        const Padding(
                          padding: EdgeInsets.only(top: 8, bottom: 2),
                          child: Text('همه شهرها',
                              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                        ),
                        InkWell(
                          onTap: () => _toggleNames(allNames),
                          child: Container(
                            padding: const EdgeInsets.symmetric(vertical: 10),
                            decoration: BoxDecoration(
                              border: Border(
                                bottom: BorderSide(
                                    color: scheme.outlineVariant.withValues(alpha: 0.5)),
                              ),
                            ),
                            child: Row(
                              children: [
                                _triIcon(_triState(allNames), scheme),
                                const SizedBox(width: 12),
                                const Text('کل ایران',
                                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                              ],
                            ),
                          ),
                        ),
                        ...iranProvinces.map((p) => _provinceBlock(p, scheme)),
                        const SizedBox(height: 12),
                      ],
                    ),
            ),
            // ---------- دکمه‌ها ----------
            Container(
              decoration: BoxDecoration(
                border: Border(
                  top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.6)),
                ),
              ),
              padding: EdgeInsets.fromLTRB(
                  16, 12, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => Navigator.of(context).pop(),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(0, 48),
                      ),
                      child: const Text('انصراف'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      onPressed: _applyDisabled ? null : _apply,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 48),
                      ),
                      child: const Text('تأیید'),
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
}
