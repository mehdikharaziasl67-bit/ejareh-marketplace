import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/categories.dart';
import '../../../providers/wizard_provider.dart';

class Step2Details extends StatefulWidget {
  const Step2Details({super.key});

  @override
  State<Step2Details> createState() => _Step2DetailsState();
}

class _Step2DetailsState extends State<Step2Details> {
  late final TextEditingController _title;
  late final TextEditingController _description;
  late final TextEditingController _brand;
  late final TextEditingController _model;
  final _customKey = TextEditingController();
  final _customValue = TextEditingController();

  @override
  void initState() {
    super.initState();
    final w = context.read<WizardProvider>();
    _title = TextEditingController(text: w.title);
    _description = TextEditingController(text: w.description);
    _brand = TextEditingController(text: w.brand);
    _model = TextEditingController(text: w.model);
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _brand.dispose();
    _model.dispose();
    _customKey.dispose();
    _customValue.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();
    final info = w.categoryInfo;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('مشخصات کالا', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        const SizedBox(height: 12),
        TextField(
          controller: _title,
          onChanged: w.setTitle,
          maxLength: 80,
          decoration: const InputDecoration(labelText: 'عنوان آگهی *', hintText: 'مثلاً دوربین کانن EOS R6 به همراه لنز ۲۴-۷۰'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _description,
          onChanged: w.setDescription,
          maxLines: 4,
          maxLength: 900,
          decoration: const InputDecoration(
            labelText: 'توضیحات کامل *',
            hintText: 'وضعیت ظاهری، لوازم جانبی، شرایط تحویل، هزینه احتمالی و …',
            alignLabelWithHint: true,
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(child: TextField(controller: _brand, onChanged: w.setBrand, decoration: const InputDecoration(labelText: 'برند', isDense: true))),
            const SizedBox(width: 10),
            Expanded(child: TextField(controller: _model, onChanged: w.setModel, decoration: const InputDecoration(labelText: 'مدل', isDense: true))),
          ],
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: w.condition,
          decoration: const InputDecoration(labelText: 'وضعیت کالا *'),
          items: kConditions.map((c) => DropdownMenuItem(value: c, child: Text(c, style: const TextStyle(fontSize: 15)))).toList(),
          onChanged: w.setCondition,
        ),
        const SizedBox(height: 18),
        // ---------- مشخصات فنی تطبیقی ----------
        Text('مشخصات فنی ${info?.title ?? ''}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
        const SizedBox(height: 2),
        Text('قالب پیشنهادی این دسته؛ می‌توانید مشخصه سفارشی هم اضافه کنید.',
            style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
        const SizedBox(height: 10),
        if (info != null)
          ...info.specFields.map((field) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: _SpecField(
                  keyName: field.key,
                  hint: field.hint,
                  value: w.specs[field.key] ?? '',
                  onChanged: (v) => w.setSpec(field.key, v),
                ),
              )),
        // مشخصات سفارشی
        ...w.specs.entries
            .where((e) => info == null || !info.specFields.any((f) => f.key == e.key))
            .map((e) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: _CustomSpecRow(
                    keyName: e.key,
                    value: e.value,
                    onChanged: (v) => w.setSpec(e.key, v),
                    onRemove: () => w.removeSpec(e.key),
                  ),
                )),
        const Divider(height: 18),
        Row(
          children: [
            Expanded(child: TextField(controller: _customKey, decoration: const InputDecoration(hintText: 'مشخصه جدید', isDense: true))),
            const SizedBox(width: 8),
            Expanded(child: TextField(controller: _customValue, decoration: const InputDecoration(hintText: 'مقدار', isDense: true))),
            IconButton(
              icon: Icon(Icons.add_circle_outline, color: Theme.of(context).colorScheme.primary),
              onPressed: () {
                if (_customKey.text.trim().isEmpty) return;
                w.addCustomSpec(_customKey.text, _customValue.text);
                _customKey.clear();
                _customValue.clear();
              },
            ),
          ],
        ),
      ],
    );
  }
}

class _SpecField extends StatefulWidget {
  final String keyName;
  final String hint;
  final String value;
  final ValueChanged<String> onChanged;

  const _SpecField({required this.keyName, required this.hint, required this.value, required this.onChanged});

  @override
  State<_SpecField> createState() => _SpecFieldState();
}

class _SpecFieldState extends State<_SpecField> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.value);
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
      onChanged: widget.onChanged,
      decoration: InputDecoration(labelText: widget.keyName, hintText: widget.hint, isDense: true),
    );
  }
}

class _CustomSpecRow extends StatefulWidget {
  final String keyName;
  final String value;
  final ValueChanged<String> onChanged;
  final VoidCallback onRemove;

  const _CustomSpecRow({required this.keyName, required this.value, required this.onChanged, required this.onRemove});

  @override
  State<_CustomSpecRow> createState() => _CustomSpecRowState();
}

class _CustomSpecRowState extends State<_CustomSpecRow> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.value);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: Text(widget.keyName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500))),
        const SizedBox(width: 8),
        Expanded(
          flex: 2,
          child: TextField(
            controller: _controller,
            onChanged: widget.onChanged,
            decoration: const InputDecoration(isDense: true, hintText: 'مقدار'),
          ),
        ),
        IconButton(icon: const Icon(Icons.delete_outline, size: 20), onPressed: widget.onRemove),
      ],
    );
  }
}
