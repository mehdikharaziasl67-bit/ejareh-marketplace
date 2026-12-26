import 'dart:typed_data';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../core/image_data_url.dart';

/// نمایش یکنواخت تصاویر آگهی/گفتگو/رسید در هر سه شکل داده‌ی سایت:
/// dataURL (عکس‌های ثبت‌شده در دیتابیس مشترک)، نشانی شبکه و حالت دمو.
/// dataURLها را نمی‌توان با CachedNetworkImage نمایش داد، پس محلی decode می‌شوند.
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

  Widget _placeholder(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: width,
      height: height,
      color: scheme.surfaceContainerHighest,
      child: Icon(placeholderIcon,
          size: 28, color: scheme.onSurfaceVariant.withValues(alpha: 0.7)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final url = imageUrl.trim();
    if (url.isEmpty) return _placeholder(context);

    if (isImageDataUrl(url)) {
      final bytes = imageDataUrlBytes(url);
      if (bytes == null || bytes.isEmpty) return _placeholder(context);
      return Image.memory(
        Uint8List.fromList(bytes),
        fit: fit,
        width: width,
        height: height,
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
      placeholder: (_, __) => _placeholder(context),
      errorWidget: (_, __, ___) => _placeholder(context),
    );
  }
}
