import 'package:flutter/foundation.dart';

import '../api/ejareh_api.dart';
import '../core/app_config.dart';

class FavoritesProvider extends ChangeNotifier {
  final EjarehApi api;
  final Set<String> _ids = {};
  bool _busy = false;

  FavoritesProvider(this.api);

  bool isFavorite(String id) => _ids.contains(id);
  bool get busy => _busy;
  Set<String> get ids => Set.unmodifiable(_ids);

  void clear() {
    if (_ids.isEmpty) return;
    _ids.clear();
    notifyListeners();
  }

  Future<bool> toggle(String listingId) async {
    if (_busy) return isFavorite(listingId);
    final wasFav = _ids.contains(listingId);
    _ids.toggle(listingId); // optimistic
    // مهمان: علاقه‌مندی فقط در حافظه‌ی همین اجرا می‌ماند (بدون فراخوانی سرور) — مثل سایت
    if (!kDemoMode && !api.isSignedIn) {
      notifyListeners();
      return !wasFav;
    }
    _busy = true;
    notifyListeners();
    try {
      await api.toggleFavorite(listingId);
      return !wasFav;
    } catch (_) {
      _ids.toggle(listingId); // revert
      notifyListeners();
      rethrow;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }
}

extension _ToggleSet on Set<String> {
  void toggle(String v) => contains(v) ? remove(v) : add(v);
}
