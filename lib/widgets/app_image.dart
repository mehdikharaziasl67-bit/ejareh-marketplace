import 'dart:typed_data';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../core/image_data_url.dart';

/// نمایش یکنواخت تصاویر آگهی/گفتگو/رسید در هر سه شکل داده‌ی سایت:
/// dataURL (عکس‌های ثبت‌شده در دیتابیس مشترک)، نشانی شبکه و حالت دمو.
///
/// بهینه‌سازی سرعت: decode تصاویر به اندازه‌ی نمایشی محدود می‌شود
/// (memCacheWidth/cacheWidth) و بایت‌های dataURL یک‌بار decode و کش می‌شوند
/// تا اسکرول فهرست‌ها روان بماند و حافظه بی‌جهت مصرف نشود.
class AppImage extends StatelessWidget {
  final String imageUrl;
  final BoxFit fit;
  final double? width;
  final double? height;
  final IconData placeholderIcon;

  const AppImage({
    super.key,
    required this.imageUrl,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.placeholderIcon = Icons.image_outlined,
  });

  /// کش محدود بایت‌های decode‌شده‌ی dataURL (از decode تکراری در هر build جلوگیری می‌کند)
  static final Map<String, Uint8List> _dataUrlCache = {};
  static const int _dataUrlCacheLimit = 40;

  static String _dataUrlKey(String url) {
    final head = url.length <= 240 ? url : url.substring(0, 240);
    return '${url.length}-${url.hashCode}-$head';
  }

  static Uint8List? _decodeCached(String url) {
    final key = _dataUrlKey(url);
    final hit = _dataUrlCache[key];
    if (hit != null) return hit;
    final bytes = imageDataUrlBytes(url);
    if (bytes == null || bytes.isEmpty) return null;
    final list = Uint8List.fromList(bytes);
    if (_dataUrlCache.length >= _dataUrlCacheLimit) {
      _dataUrlCache.remove(_dataUrlCache.keys.first);
    }
    _dataUrlCache[key] = list;
    return list;
  }

  /// عرض هدف decode برحسب پیکسل فیزیکی؛ کاورها معمولاً نیم‌صفحه‌اند.
  /// توجه: بعضی فراخوان‌ها (مثل ListingCard) عرض را double.infinity می‌دهند
  /// که برای چیدمان درست است ولی برای محاسبه کش نباید round شود.
  int _cacheWidth(BuildContext context) {
    try {
      final double? logical = (width != null && width!.isFinite)
          ? width
          : (height != null && height!.isFinite ? height! * 1.4 : null);
      final double base = logical ?? 420;
      final double dprRaw = MediaQuery.devicePixelRatioOf(context);
      final double dpr = (dprRaw.isFinite && dprRaw > 0) ? dprRaw : 2.0;
      final double px = base * dpr;
      if (!px.isFinite || px <= 0) return 900;
      return px.round().clamp(80, 1600);
    } catch (_) {
      return 900;
    }
  }

  Widget _placeholder(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: width,
      height: height,
      color: scheme.surfaceContainerHighest,
      child: Icon(placeholderIcon, size: 28, color: scheme.onSurfaceVariant.withValues(alpha: 0.7)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final url = imageUrl.trim();
    if (url.isEmpty) return _placeholder(context);

    if (isImageDataUrl(url)) {
      final bytes = _decodeCached(url);
      if (bytes == null || bytes.isEmpty) return _placeholder(context);
      return Image.memory(
        bytes,
        fit: fit,
        width: width,
        height: height,
        cacheWidth: _cacheWidth(context),
        gaplessPlayback: true,
        errorBuilder: (_, __, ___) => _placeholder(context),
      );
    }

    // نشانی‌های ساختگی حالت دمو (demo://...) تصویر واقعی ندارند
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return _placeholder(context);
    }

    return CachedNetworkImage(
      imageUrl: url,
      fit: fit,
      width: width,
      height: height,
      memCacheWidth: _cacheWidth(context),
      // بعضی CDNها (مثل picsum) بدون User-Agent مرورگری ۴۰۳ می‌دهند
      httpHeaders: const {
        'User-Agent':
            'Mozilla/5.0 (Linux; Android 13; SM-A107F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      },
      placeholder: (_, __) => _placeholder(context),
      errorWidget: (_, __, ___) => _placeholder(context),
      // خطای شبکه بی‌صدا رد شود؛ placeholder کافی است
      errorListener: (_, __, ___) {},
    );
  }
}
