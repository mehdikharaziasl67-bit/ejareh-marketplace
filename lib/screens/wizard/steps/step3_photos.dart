import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../../core/persian_format.dart';
import '../../../providers/wizard_provider.dart';

class Step3Photos extends StatelessWidget {
  const Step3Photos({super.key});

  Future<void> _pickGallery(BuildContext context) async {
    final w = context.read<WizardProvider>();
    final picker = ImagePicker();
    final files = await picker.pickMultiImage(
      imageQuality: 55,
      maxWidth: 1600,
      maxHeight: 1600,
      requestFullMetadata: false,
    );
    for (final file in files) {
      final added = w.addPhoto(file);
      if (!added) break;
    }
  }

  Future<void> _pickSingle(BuildContext context, ImageSource source) async {
    final w = context.read<WizardProvider>();
    final picker = ImagePicker();
    final file = await picker.pickImage(source: source, imageQuality: 55, maxWidth: 1600, maxHeight: 1600);
    if (file != null) w.addPhoto(file);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('تصاویر آگهی', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text('تا ${toPersianDigits(WizardProvider.maxPhotos.toString())} تصویر (فشرده‌سازی خودکار JPEG) — تصویر اول «کاور» آگهی است.',
            style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => _pickSingle(context, ImageSource.camera),
                icon: const Icon(Icons.photo_camera_outlined),
                label: const Text('دوربین'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => _pickGallery(context),
                icon: const Icon(Icons.photo_library_outlined),
                label: const Text('گالری'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        if (w.photos.isEmpty)
          Container(
            height: 150,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: scheme.outlineVariant, style: BorderStyle.solid),
              color: scheme.surfaceContainerHighest.withValues(alpha: 0.35),
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.add_photo_alternate_outlined, size: 38, color: scheme.outline),
                const SizedBox(height: 8),
                Text('هنوز تصویری اضافه نشده است', style: TextStyle(color: scheme.onSurfaceVariant)),
              ],
            ),
          )
        else
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: w.photos.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3,
              mainAxisSpacing: 8,
              crossAxisSpacing: 8,
            ),
            itemBuilder: (context, i) {
              final photo = w.photos[i];
              return Stack(
                fit: StackFit.expand,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: FutureBuilder<Uint8List>(
                      future: photo.readAsBytes(),
                      builder: (context, snapshot) {
                        if (!snapshot.hasData) {
                          return Container(color: scheme.surfaceContainerHighest, child: const Center(child: CircularProgressIndicator(strokeWidth: 2)));
                        }
                        return Image.memory(snapshot.data!, fit: BoxFit.cover);
                      },
                    ),
                  ),
                  if (i == 0)
                    Positioned(
                      bottom: 6,
                      right: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(color: scheme.primary.withValues(alpha: 0.9), borderRadius: BorderRadius.circular(6)),
                        child: const Text('کاور', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                      ),
                    ),
                  Positioned(
                    top: 4,
                    left: 4,
                    child: Material(
                      color: Colors.black.withValues(alpha: 0.55),
                      shape: const CircleBorder(),
                      child: IconButton(
                        iconSize: 18,
                        constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                        padding: EdgeInsets.zero,
                        icon: const Icon(Icons.close, color: Colors.white),
                        onPressed: () => w.removePhotoAt(i),
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        const SizedBox(height: 16),
        Card(
          child: SwitchListTile(
            title: const Text('افزودن ویدیو معرفی (اختیاری)', style: TextStyle(fontSize: 15)),
            subtitle: const Text('ویدیو کوتاه ۳۰ تا ۶۰ ثانیه‌ای؛ آپلود مستقیم ویدیو در نسخه‌ی بعدی فعال می‌شود.', style: TextStyle(fontSize: 12.5)),
            value: w.videoEnabled,
            onChanged: w.setVideoEnabled,
            secondary: const Icon(Icons.videocam_outlined),
          ),
        ),
      ],
    );
  }
}
