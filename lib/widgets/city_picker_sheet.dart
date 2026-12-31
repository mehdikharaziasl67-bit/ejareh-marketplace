import 'package:flutter/material.dart';

import '../core/iran_locations.dart';
import '../core/search_city.dart';

/// نمایش انتخاب‌گر چندشهری به‌صورت **مودال مرکزی** (هم‌تراز دیالوگ سایت).
/// خروجی: فهرست نرمال‌شده شهرها (خالی = همه شهرها) یا null در صورت انصراف.
Future<List<String>?> showCityPicker(
  BuildContext context, {
  required List<String> appliedCities,
}) {
  return showDialog<List<String>>(
    context: context,
    builder: (_) => _CityPickerDialog(appliedCities: appliedCities),
  );
}

enum _Tri { all, some, none }

const Color _rose = Color(0xFFDC2626); // قرمز سایت برای تیک‌ها و چیپ‌ها
const Color _roseBorder = Color(0xFFFECDD3);
const Color _roseBg = Color(0xFFFFF1F2);
const Color _teal = Color(0xFF0F766E); // دکمه تأیید سایت

class _CityPickerDialog extends StatefulWidget {
  final List<String> appliedCities;
  const _CityPickerDialog({required this.appliedCities});

  @override
  State<_CityPickerDialog> createState() => _CityPickerDialogState();
}

class _CityPickerDialogState extends State<_CityPickerDialog> {
  late Set<String> _draft;
  final _queryController = TextEditingController();
  String _query = '';
  final Set<String> _expanded = {};
  List<String> _recents = const [];

  @override
  void initState() {
    super.initState();
    // پیش‌نویس از انتخاب اعمال‌شده شروع می‌شود؛ اگر هیچ شهری اعمال نشده باشد هیچ تیک‌ای نیست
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

  _Tri _triState(List<String> names) {
    final count = names.where(_draft.contains).length;
    if (count == 0) return _Tri.none;
    return count == names.length ? _Tri.all : _Tri.some;
  }

  /// اگر همه تیک خورده باشند همه را برمی‌دارد، وگرنه همه را تیک می‌زند (هم‌تراز سایت)؛
  /// برای یک شهر یعنی فقط همان شهر تیک/لغو می‌شود.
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

  Widget _triIcon(_Tri state) => Icon(
        state == _Tri.all
            ? Icons.check_box
            : state == _Tri.some
                ? Icons.indeterminate_check_box
                : Icons.check_box_outline_blank,
        size: 22,
        color: state == _Tri.none ? const Color(0xFF94A3B8) : _rose,
      );

  Widget _cityRow(String name) {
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
              color: checked ? _rose : const Color(0xFF94A3B8),
            ),
            const SizedBox(width: 12),
            Text(name, style: const TextStyle(fontSize: 15)),
          ],
        ),
      ),
    );
  }

  Widget _draftChip(String city, {VoidCallback? onRemove}) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: _roseBg,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: _roseBorder),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              city,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: _rose),
            ),
            const SizedBox(width: 4),
            InkWell(
              onTap: onRemove ?? () => _toggleNames([city]),
              child: const Icon(Icons.close, size: 14, color: _rose),
            ),
          ],
        ),
      );

  Widget _provinceBlock(IranProvince prov) {
    final names = prov.cities.toList();
    final open = _expanded.contains(prov.name);
    return Container(
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: Theme.of(context).colorScheme.outlineVariant.withValues(alpha: 0.5)),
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
                  child: _triIcon(_triState(names)),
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
                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                        ),
                        Icon(
                          open ? Icons.expand_more : Icons.chevron_left,
                          size: 20,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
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
                children: names.map(_cityRow).toList(),
              ),
            ),
        ],
      ),
    );
  }

  /// نتایج جستجو گروه‌بندی‌شده بر اساس استان: استان باز می‌شود و شهرهای منطبق
  /// درست زیر کادر جستجو نمایش داده می‌شوند تا کاربر با یک ضربه انتخاب کند.
  Widget _searchResultsList(Set<String> matches) {
    final scheme = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      children: [
        for (final prov in iranProvinces)
          if (prov.cities.any(matches.contains)) ...[
            Padding(
              padding: const EdgeInsets.only(top: 10, bottom: 2),
              child: Row(
                children: [
                  InkWell(
                    onTap: () => _toggleNames(prov.cities.toList()),
                    borderRadius: BorderRadius.circular(8),
                    child: Padding(
                      padding: const EdgeInsets.all(6),
                      child: _triIcon(_triState(prov.cities.toList())),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(prov.name,
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                  ),
                  Icon(Icons.expand_more, size: 20, color: scheme.onSurfaceVariant),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(right: 40, bottom: 6),
              child: Column(
                children: prov.cities.where(matches.contains).map(_cityRow).toList(),
              ),
            ),
          ],
      ],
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

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.82),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // ---------- سربرگ: حذف همه + عنوان (هم‌تراز وب) ----------
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 4),
                child: Row(
                  children: [
                    InkWell(
                      onTap: () => setState(_draft.clear),
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                        decoration: BoxDecoration(
                          color: _roseBg,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: _roseBorder),
                        ),
                        child: const Text(
                          'حذف همه',
                          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: _rose),
                        ),
                      ),
                    ),
                    const Spacer(),
                    const Text('انتخاب شهر',
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                    IconButton(
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close),
                      tooltip: 'بستن',
                      visualDensity: VisualDensity.compact,
                    ),
                  ],
                ),
              ),
              // ---------- تب‌ها ----------
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.only(bottom: 8),
                      decoration: const BoxDecoration(
                        border: Border(
                          bottom: BorderSide(color: _rose, width: 2),
                        ),
                      ),
                      child: const Text(
                        'لیست شهرها',
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: _rose),
                      ),
                    ),
                    const SizedBox(width: 24),
                    Text(
                      'نقشه (به‌زودی)',
                      style: TextStyle(
                        fontSize: 15,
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
                          child: _draftChip('کل ایران', onRemove: () => setState(_draft.clear)),
                        )
                      : ConstrainedBox(
                          constraints: const BoxConstraints(maxHeight: 96),
                          child: SingleChildScrollView(
                            child: Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: _normalizedDraft.map((c) => _draftChip(c)).toList(),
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
                        : _searchResultsList(searchResults.toSet()))
                    : ListView(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        children: [
                          if (_recents.isNotEmpty) ...[
                            const Padding(
                              padding: EdgeInsets.only(top: 4, bottom: 4),
                              child: Text('انتخاب‌های قبلی',
                                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                            ),
                            ..._recents.map(_cityRow),
                            const SizedBox(height: 8),
                          ],
                          const Padding(
                            padding: EdgeInsets.only(top: 8, bottom: 2),
                            child: Text('همه شهرها',
                                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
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
                                  _triIcon(_triState(allNames)),
                                  const SizedBox(width: 12),
                                  const Text('کل ایران',
                                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                                ],
                              ),
                            ),
                          ),
                          ...iranProvinces.map(_provinceBlock),
                          const SizedBox(height: 12),
                        ],
                      ),
              ),
              // ---------- دکمه‌ها: انصراف / تأیید ----------
              Container(
                decoration: BoxDecoration(
                  border: Border(
                    top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.6)),
                  ),
                ),
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () => Navigator.of(context).pop(),
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46)),
                        child: const Text('انصراف'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: FilledButton(
                        onPressed: _applyDisabled ? null : _apply,
                        style: FilledButton.styleFrom(
                          minimumSize: const Size(0, 46),
                          backgroundColor: _teal,
                          foregroundColor: Colors.white,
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
      ),
    );
  }
}
