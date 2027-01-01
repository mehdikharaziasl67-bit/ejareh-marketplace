import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:flutter_map/flutter_map.dart';

import '../core/app_config.dart';

/// نقشه‌ی تعاملی OpenStreetMap
/// — لمس/درگ پین، دایره‌ی حریم خصوصی ۳۵۰ متر، جستجوی خیابان/محله (Nominatim)
class OsmMapPicker extends StatefulWidget {
  final double? initialLat;
  final double? initialLng;
  final ValueChanged<LatLng>? onLocationChanged;
  final bool readOnly;
  final bool showSearch;
  final double height;

  const OsmMapPicker({
    super.key,
    this.initialLat,
    this.initialLng,
    this.onLocationChanged,
    this.readOnly = false,
    this.showSearch = true,
    this.height = 260,
  });

  @override
  State<OsmMapPicker> createState() => _OsmMapPickerState();
}

class _OsmMapPickerState extends State<OsmMapPicker> {
  static const _tehran = LatLng(35.6892, 51.3890);
  late LatLng _pin;
  final _searchController = TextEditingController();
  final _mapController = MapController();
  List<_NominatimResult> _results = [];
  bool _searching = false;

  @override
  void initState() {
    super.initState();
    _pin = (widget.initialLat != null && widget.initialLng != null)
        ? LatLng(widget.initialLat!, widget.initialLng!)
        : _tehran;
  }

  @override
  void dispose() {
    _searchController.dispose();
    _mapController.dispose();
    super.dispose();
  }

  void _setPin(LatLng point, {bool moveCamera = true}) {
    setState(() => _pin = point);
    widget.onLocationChanged?.call(point);
    if (moveCamera) {
      _mapController.move(point, _mapController.camera.zoom);
    }
  }

  Future<void> _search() async {
    final q = _searchController.text.trim();
    if (q.isEmpty) return;
    setState(() => _searching = true);
    try {
      final uri = Uri.parse(kNominatimBaseUrl).replace(queryParameters: {
        'q': q,
        'format': 'json',
        'limit': '5',
        'countrycodes': 'ir',
        'accept-language': 'fa',
      });
      final resp = await http.get(uri, headers: {'User-Agent': 'ir.ejareh.app (rental marketplace)'})
          .timeout(const Duration(seconds: 12));
      if (resp.statusCode == 200) {
        final list = jsonDecode(resp.body) as List;
        setState(() {
          _results = list.map((e) => _NominatimResult.fromJson(e as Map<String, dynamic>)).toList();
        });
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('جستجوی نقشه ناموفق بود. اتصال اینترنت را بررسی کنید.')),
        );
      }
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.showSearch && !widget.readOnly) ...[
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _searchController,
                  onSubmitted: (_) => _search(),
                  decoration: InputDecoration(
                    hintText: 'جستجوی خیابان یا محله…',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _searching
                        ? const Padding(padding: EdgeInsets.all(12), child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)))
                        : IconButton(icon: const Icon(Icons.arrow_forward), onPressed: _search),
                    isDense: true,
                  ),
                ),
              ),
            ],
          ),
          if (_results.isNotEmpty) ...[
            const SizedBox(height: 6),
            ..._results.map((r) => ListTile(
                  dense: true,
                  leading: const Icon(Icons.place_outlined, size: 18),
                  title: Text(r.displayName, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13)),
                  onTap: () {
                    setState(() => _results = []);
                    final p = LatLng(r.lat, r.lng);
                    _setPin(p);
                    _mapController.move(p, 15);
                  },
                )),
          ],
          const SizedBox(height: 8),
        ],
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: SizedBox(
            height: widget.height,
            child: FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: _pin,
                initialZoom: _pin == _tehran ? 10.5 : 15,
                onTap: widget.readOnly ? null : (_, point) => _setPin(point, moveCamera: false),
              ),
              children: [
                TileLayer(
                  urlTemplate: kOsmTileUrl,
                  subdomains: const ['a', 'b', 'c'],
                  userAgentPackageName: 'ir.ejareh.app',
                  maxZoom: 19,
                  // خطای شبکه تایها (قطعی DNS و...) بی‌صدا رد شود
                  errorTileCallback: (tile, error, stackTrace) {},
                ),
                // دایره‌ی حریم خصوصی — موقعیت تقریبی ۳۵۰ متری
                CircleLayer(
                  circles: [
                    CircleMarker(
                      point: _pin,
                      radius: 350,
                      useRadiusInMeter: true,
                      color: scheme.primary.withValues(alpha: 0.12),
                      borderColor: scheme.primary.withValues(alpha: 0.55),
                      borderStrokeWidth: 1.5,
                    ),
                  ],
                ),
                MarkerLayer(
                  markers: [
                    Marker(
                      point: _pin,
                      width: 44,
                      height: 44,
                      alignment: Alignment.topCenter,
                      child: const Icon(Icons.location_on, size: 44, color: Color(0xFF0F766E)),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 6),
        Row(
          children: [
            Icon(Icons.info_outline, size: 13, color: scheme.onSurfaceVariant),
            const SizedBox(width: 4),
            Expanded(
              child: Text('موقعیت دقیق نمایش داده نمی‌شود — شعاع تقریبی ۳۵۰ متر نمایش داده می‌شود. © OpenStreetMap contributors',
                  style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
            ),
          ],
        ),
        if (!widget.readOnly)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              'برای تعیین موقعیت، روی نقشه بزنید یا پین را جابه‌جا کنید.',
              style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant),
            ),
          ),
      ],
    );
  }
}

class _NominatimResult {
  final String displayName;
  final double lat;
  final double lng;
  _NominatimResult({required this.displayName, required this.lat, required this.lng});

  factory _NominatimResult.fromJson(Map<String, dynamic> json) => _NominatimResult(
        displayName: json['display_name'] as String? ?? '',
        lat: double.tryParse(json['lat']?.toString() ?? '') ?? 35.6892,
        lng: double.tryParse(json['lon']?.toString() ?? '') ?? 51.3890,
      );
}

/// لینک‌های مسیریابی خارجی (نشان / بلد / گوگل‌مپ)
class RouteLinksRow extends StatelessWidget {
  final double lat;
  final double lng;
  const RouteLinksRow({super.key, required this.lat, required this.lng});

  Future<void> _open(BuildContext context, String url) async {
    final uri = Uri.parse(url);
    try {
      final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!ok && context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('مسیر‌یاب باز نشد.')));
      }
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('نقشه یا مرورگر باز نشد.')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 6,
      children: [
        OutlinedButton.icon(
          onPressed: () => _open(context, 'https://www.neshan.org/maps?ll=$lat,$lng&zoom=16'),
          icon: const Icon(Icons.map_outlined, size: 16),
          label: const Text('نشان'),
          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
        ),
        OutlinedButton.icon(
          onPressed: () => _open(context, 'https://balad.ir/map?lat=$lat&lng=$lng'),
          icon: const Icon(Icons.map_outlined, size: 16),
          label: const Text('بلد'),
          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
        ),
        OutlinedButton.icon(
          onPressed: () => _open(context, 'https://www.google.com/maps?q=$lat,$lng'),
          icon: const Icon(Icons.near_me_outlined, size: 16),
          label: const Text('گوگل‌مپ'),
          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
        ),
      ],
    );
  }
}
