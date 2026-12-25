import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';

import '../../../core/iran_locations.dart';
import '../../../core/persian_format.dart';
import '../../../providers/wizard_provider.dart';
import '../../../widgets/currency_field.dart';
import '../../../widgets/osm_map.dart';

class Step5Location extends StatefulWidget {
  const Step5Location({super.key});

  @override
  State<Step5Location> createState() => _Step5LocationState();
}

class _Step5LocationState extends State<Step5Location> {
  bool _gpsBusy = false;
  bool _autoGpsTried = false;
  late final TextEditingController _neighborhoodController;

  @override
  void initState() {
    super.initState();
    _neighborhoodController = TextEditingController(text: context.read<WizardProvider>().neighborhood);
    // تلاش خودکار یک‌باره برای تشخیص موقعیت هنگام ورود به مرحله
    WidgetsBinding.instance.addPostFrameCallback((_) => _tryAutoGps());
  }

  Future<void> _tryAutoGps() async {
    if (_autoGpsTried) return;
    _autoGpsTried = true;
    final w = context.read<WizardProvider>();
    if (w.latitude != null) return; // قبلاً ثبت شده
    await _detectLocation(silent: true);
  }

  @override
  void dispose() {
    _neighborhoodController.dispose();
    super.dispose();
  }

  Future<void> _detectLocation({bool silent = false}) async {
    final w = context.read<WizardProvider>();
    setState(() => _gpsBusy = true);
    try {
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
        throw Exception('دسترسی به موقعیت مکانی داده نشد.');
      }
      final position = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.low, // مصرف باتری کم؛ شهر کافی است
        timeLimit: const Duration(seconds: 15),
      );
      w.setLatLng(position.latitude, position.longitude);
      if (IranBounds.contains(position.latitude, position.longitude)) {
        w.setGpsWarning(null);
      } else {
        w.setGpsWarning('موقعیت شما خارج از مرزهای ایران است یا VPN شما فعال است. لطفاً شهر را به‌صورت دستی انتخاب کنید.');
      }
    } catch (e) {
      if (!silent) {
        w.setGpsWarning('دریافت موقعیت ممکن نشد. شهر را به‌صورت دستی انتخاب کنید.');
      }
    } finally {
      if (mounted) setState(() => _gpsBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();
    final cities = w.province == null
        ? <String>[]
        : iranProvinces.firstWhere((p) => p.name == w.province).cities;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('موقعیت و تحویل', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        const SizedBox(height: 10),

        // هشدار GPS خارج از ایران / VPN
        if (w.gpsWarning != null)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFF43F5E).withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFF43F5E).withValues(alpha: 0.4)),
            ),
            child: Row(
              children: [
                const Icon(Icons.gpp_maybe_outlined, color: Color(0xFFF43F5E)),
                const SizedBox(width: 8),
                Expanded(child: Text(w.gpsWarning!, style: const TextStyle(fontSize: 11, color: Color(0xFF9F1239), height: 1.8))),
              ],
            ),
          ),

        // دکمه GPS
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: _gpsBusy ? null : () => _detectLocation(),
            icon: _gpsBusy
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.my_location),
            label: Text(_gpsBusy ? 'در حال دریافت موقعیت…' : 'تشخیص موقعیت فعلی من (GPS)'),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          w.latitude != null
              ? 'موقعیت ثبت‌شده: ${toPersianDigits(w.latitude!.toStringAsFixed(4))} ، ${toPersianDigits(w.longitude!.toStringAsFixed(4))}'
              : 'موقعیت هنوز ثبت نشده است.',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant),
        ),
        const SizedBox(height: 12),

        // استان و شهر
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                value: w.province,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'استان *', isDense: true),
                items: iranProvinces.map((p) => DropdownMenuItem(value: p.name, child: Text(p.name, style: const TextStyle(fontSize: 12)))).toList(),
                onChanged: (v) => w.setProvinceCity(v, null),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DropdownButtonFormField<String>(
                value: w.city,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'شهر *', isDense: true),
                items: cities.map((c) => DropdownMenuItem(value: c, child: Text(c, style: const TextStyle(fontSize: 12)))).toList(),
                onChanged: w.province == null ? null : (v) => w.setProvinceCity(w.province, v),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _neighborhoodController,
          onChanged: (v) {
            w.setNeighborhood(v);
          },
          decoration: const InputDecoration(labelText: 'محله / خیابان', hintText: 'مثلاً سعادت‌آباد، سرو شرقی', isDense: true),
        ),
        if (w.province == 'تهران') ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: popularTehranNeighborhoods
                .map((n) => ActionChip(label: Text(n, style: const TextStyle(fontSize: 11)), onPressed: () { w.setNeighborhood(n); _neighborhoodController.text = n; }))
                .toList(),
          ),
        ],
        const SizedBox(height: 14),

        // نقشه تعاملی OSM
        OsmMapPicker(
          initialLat: w.latitude,
          initialLng: w.longitude,
          onLocationChanged: (point) {
            w.setLatLng(point.latitude, point.longitude);
            w.setGpsWarning(
              IranBounds.contains(point.latitude, point.longitude)
                  ? null
                  : 'پین انتخابی خارج از مرزهای ایران است یا VPN شما فعال است.',
            );
          },
        ),
        const SizedBox(height: 12),

        // نوع تحویل
        Card(
          child: Column(
            children: [
              CheckboxListTile(
                value: w.pickupAvailable,
                onChanged: (v) => w.setPickup(v ?? true),
                title: const Text('تحویل حضوری (از درب منزل/مغازه)', style: TextStyle(fontSize: 13)),
                secondary: const Icon(Icons.storefront_outlined),
              ),
              CheckboxListTile(
                value: w.deliveryAvailable,
                onChanged: (v) => w.setDelivery(v ?? false),
                title: const Text('ارسال با پیک / پست / تیپاکس', style: TextStyle(fontSize: 13)),
                secondary: const Icon(Icons.local_shipping_outlined),
              ),
              if (w.deliveryAvailable)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                  child: CurrencyField(
                    label: 'هزینه ارسال',
                    hint: 'اختیاری — در صورت ثابت بودن',
                    initialValue: w.deliveryCost,
                    onChanged: w.setDeliveryCost,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
