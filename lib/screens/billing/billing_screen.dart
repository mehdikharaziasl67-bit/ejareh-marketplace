import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/categories.dart';
import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../providers/billing_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/loading_skeleton.dart';

class BillingScreen extends StatefulWidget {
  final String? highlightOrderId;
  final bool embedded; // وقتی داخل تب داشبورد نمایش داده می‌شود

  const BillingScreen({super.key, this.highlightOrderId, this.embedded = false});

  @override
  State<BillingScreen> createState() => _BillingScreenState();
}

class _BillingScreenState extends State<BillingScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      if (widget.highlightOrderId != null) {
        context.read<BillingProvider>().setHighlight(widget.highlightOrderId);
      }
      await context.read<BillingProvider>().load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final billing = context.watch<BillingProvider>();
    final scheme = Theme.of(context).colorScheme;
    final highlight = billing.highlightedOrder;
    final officialCard = billing.settings?.cardNumber;
    final officialOwner = billing.settings?.cardOwner;
    final proListings = billing.settings?.proPackageListings;
    final agencyListings = billing.settings?.agencyPackageListings;

    final body = RefreshIndicator(
      onRefresh: billing.load,
      child: billing.loading && billing.orders.isEmpty
          ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 3, height: 120))
          : billing.error != null && billing.orders.isEmpty
              ? ErrorView(message: billing.error!, onRetry: billing.load)
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
                  children: [
                    // ---------- کیف پول ----------
                    _WalletCard(
                      balance: billing.walletBalance,
                      onTopup: () => _openWalletTopup(context),
                    ),
                    const SizedBox(height: 14),
                    // ---------- فاکتور برجسته ----------
                    if (highlight != null) ...[
                      _HighlightedInvoiceCard(
                        order: highlight,
                        officialCard: officialCard,
                        officialOwner: officialOwner,
                        proPackageListings: proListings,
                        agencyPackageListings: agencyListings,
                        onPay: () => _openCardToCard(context, highlight),
                        onPayWallet: highlight.orderType == 'wallet_topup' ? null : () => _payFromWallet(context, highlight),
                      ),
                      const SizedBox(height: 14),
                    ],
                    // ---------- کارت‌به‌کارت برای فاکتورهای باز دیگر ----------
                    if (highlight == null && billing.pendingOrders.isNotEmpty) ...[
                      _PendingOthersCard(orders: billing.pendingOrders),
                      const SizedBox(height: 14),
                    ],
                    // ---------- تاریخچه فاکتورها ----------
                    Text('تاریخچه فاکتورها', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: scheme.onSurfaceVariant)),
                    const SizedBox(height: 8),
                    if (billing.orders.isEmpty)
                      const EmptyState(icon: Icons.receipt_long_outlined, title: 'فاکتوری ثبت نشده است', subtitle: 'پس از ثبت آگهی یا خرید بسته‌ها، فاکتورها اینجا نمایش داده می‌شوند.')
                    else
                      ...billing.orders.map((o) => _OrderTile(
                            order: o,
                            proPackageListings: proListings,
                            agencyPackageListings: agencyListings,
                            attemptsLeft: BillingProvider.maxAttempts - billing.attemptsUsedSync(o.id),
                            onPay: o.isPendingPayment ? () => _openCardToCard(context, o) : null,
                            onPayWallet: o.isPendingPayment && o.orderType != 'wallet_topup' ? () => _payFromWallet(context, o) : null,
                          )),
                  ],
                ),
    );

    if (widget.embedded) return body;
    return Scaffold(
      appBar: AppBar(title: const Text('صورت‌حساب و پرداخت')),
      body: body,
    );
  }

  void _openCardToCard(BuildContext context, Order order) {
    final billing = context.read<BillingProvider>();
    final dashboard = context.read<DashboardProvider>();
    final settings = billing.settings;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _CardToCardSheet(
        order: order,
        proPackageListings: settings?.proPackageListings,
        agencyPackageListings: settings?.agencyPackageListings,
      ),
    ).then((_) {
      billing.load();
      // پرداخت کارمزد/فاکتور انجام شده باشد، لیست درخواست‌ها هم تازه شود
      dashboard.load();
    });
  }

  /// پرداخت یک فاکتور از موجودی کیف پول
  Future<void> _payFromWallet(BuildContext context, Order order) async {
    final billing = context.read<BillingProvider>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('پرداخت از کیف پول'),
        content: Text(
          'مبلغ ${formatToman(order.amount)} از موجودی کیف پول شما (${formatToman(billing.walletBalance)}) پرداخت می‌شود.',
          style: const TextStyle(fontSize: 14.5, height: 1.9),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('پرداخت از کیف پول')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final error = await billing.payOrderFromWallet(order.id);
    if (!context.mounted) return;
    if (error == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('پرداخت از کیف پول انجام شد.')));
      await context.read<DashboardProvider>().load();
    } else {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error)));
    }
  }

  /// شارژ کیف پول: پاسخ سرور می‌تواند لینک درگاه آنلاین یا کارت‌به‌کارت باشد
  Future<void> _openWalletTopup(BuildContext context) async {
    final billing = context.read<BillingProvider>();
    final controller = TextEditingController();
    final amount = await showDialog<int>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('شارژ کیف پول'),
        content: TextField(
          controller: controller,
          keyboardType: TextInputType.number,
          inputFormatters: [PersianNumberFormatter()],
          decoration: const InputDecoration(labelText: 'مبلغ شارژ (تومان)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('انصراف')),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(parsePersianNumber(controller.text)),
            child: const Text('ادامه و پرداخت'),
          ),
        ],
      ),
    );
    if (!context.mounted) return;
    if (amount == null) return;
    // کران‌های شارژ کیف پول (هم‌تراز billingPolicy سرور: حداقل ۱۰٬۰۰۰، حداکثر ۱۰۰٬۰۰۰٬۰۰۰)
    if (amount < 10000 || amount > 100000000) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('مبلغ شارژ کیف پول باید حداقل ${formatToman(10000)} و حداکثر ${formatToman(100000000)} باشد.')));
      return;
    }
    final result = await billing.topupWallet(amount);
    if (!context.mounted) return;
    if (result.error != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(result.error!)));
      return;
    }
    if (result.url != null && result.url!.isNotEmpty) {
      final launched = await launchUrl(Uri.parse(result.url!), mode: LaunchMode.externalApplication);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(launched ? 'درگاه پرداخت شارژ کیف پول باز شد؛ پس از پرداخت، موجودی به‌روز می‌شود.' : 'درگاه پرداخت باز نشد؛ دوباره تلاش کنید.'),
      ));
      return;
    }
    // فال‌بک کارت‌به‌کارت: اگر سرور اطلاعات کارت فرستاده باشد نمایش می‌دهیم
    final data = result.data;
    final card = data?['cardNumber']?.toString();
    if (card != null && card.isNotEmpty && context.mounted) {
      final owner = data?['cardOwner']?.toString();
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('شارژ کیف پول — کارت‌به‌کارت'),
          content: Text(
            'مبلغ ${formatToman(amount)} را به کارت زیر واریز و رسید را از بخش پرداخت فاکتور ثبت کنید.\n\nکارت: $card${owner != null && owner.isNotEmpty ? '\nبه نام: $owner' : ''}',
            style: const TextStyle(fontSize: 14.5, height: 1.9),
          ),
          actions: [
            FilledButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('متوجه شدم')),
          ],
        ),
      );
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('سفارش شارژ کیف پول صادر شد؛ پرداخت آن از بخش فاکتورها با درگاه آنلاین یا کارت‌به‌کارت انجام می‌شود.')));
  }
}

/// کارت موجودی کیف پول و شارژ
class _WalletCard extends StatelessWidget {
  final int balance;
  final VoidCallback onTopup;
  const _WalletCard({required this.balance, required this.onTopup});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            CircleAvatar(
              backgroundColor: scheme.primary.withValues(alpha: 0.12),
              child: Icon(Icons.account_balance_wallet_outlined, color: scheme.primary),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('موجودی کیف پول', style: TextStyle(fontSize: 13)),
                  const SizedBox(height: 2),
                  Text(formatToman(balance), style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: scheme.primary)),
                ],
              ),
            ),
            FilledButton.tonalIcon(
              onPressed: onTopup,
              style: FilledButton.styleFrom(minimumSize: const Size(0, 36)),
              icon: const Icon(Icons.add_rounded, size: 16),
              label: const Text('شارژ کیف پول', style: TextStyle(fontSize: 13)),
            ),
          ],
        ),
      ),
    );
  }
}

/// کارت فاکتور برجسته پس از ثبت آگهی/خطای درگاه
class _HighlightedInvoiceCard extends StatelessWidget {
  final Order order;
  final String? officialCard;
  final String? officialOwner;
  final int? proPackageListings;
  final int? agencyPackageListings;
  final VoidCallback onPay;
  final VoidCallback? onPayWallet;
  const _HighlightedInvoiceCard({required this.order, required this.officialCard, this.officialOwner, this.proPackageListings, this.agencyPackageListings, required this.onPay, this.onPayWallet});

  String _formatCard(String raw) {
    final digits = toLatinDigits(raw).replaceAll(RegExp(r'[^0-9]'), '');
    final buf = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && i % 4 == 0) buf.write(' ');
      buf.write(digits[i]);
    }
    return buf.toString();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(colors: [Color(0xFF0F766E), Color(0xFF14B8A6)], begin: Alignment.topRight, end: Alignment.bottomLeft),
        borderRadius: BorderRadius.circular(18),
        boxShadow: [BoxShadow(color: const Color(0xFF0F766E).withValues(alpha: 0.35), blurRadius: 18, offset: const Offset(0, 8))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.priority_high_rounded, color: Colors.amber),
              const SizedBox(width: 6),
              const Text('فاکتور در انتظار پرداخت', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 17)),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.2), borderRadius: BorderRadius.circular(8)),
                child: const Text('کارت‌به‌کارت', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(orderTypeTitle(order.orderType, proPackageListings: proPackageListings, agencyPackageListings: agencyPackageListings), style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w500)),
          const SizedBox(height: 2),
          Text(formatToman(order.amount), style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w800)),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.22), borderRadius: BorderRadius.circular(12)),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('شماره کارت رسمی اجاره', style: TextStyle(color: Colors.white, fontSize: 12)),
                      const SizedBox(height: 2),
                      Text(officialCard == null ? 'شماره کارت از تنظیمات سرور خوانده می‌شود' : _formatCard(officialCard!), textDirection: TextDirection.ltr, style: TextStyle(color: Colors.white, fontSize: officialCard == null ? 14 : 19, fontWeight: FontWeight.w700, letterSpacing: 1.2)),
                      Text(officialOwner == null ? '' : 'به نام: $officialOwner', style: const TextStyle(color: Colors.white, fontSize: 12)),
                    ],
                  ),
                ),
                if (officialCard != null)
                  IconButton(
                    tooltip: 'کپی شماره کارت',
                    icon: const Icon(Icons.copy_rounded, color: Colors.white),
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: toLatinDigits(officialCard!).replaceAll(RegExp(r'[^0-9]'), '')));
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('شماره کارت کپی شد.')));
                    },
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: onPay,
              style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF0F766E)),
              icon: const Icon(Icons.credit_card_outlined),
              label: const Text('پرداخت و ثبت رسید کارت‌به‌کارت'),
            ),
          ),
          if (onPayWallet != null) ...[
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: onPayWallet,
                style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: BorderSide(color: Colors.white.withValues(alpha: 0.85))),
                icon: const Icon(Icons.account_balance_wallet_outlined),
                label: const Text('پرداخت از کیف پول'),
              ),
            ),
          ],
          const SizedBox(height: 6),
          const Text('پس از واریز، کد رهگیری و رسید را ثبت کنید؛ فعال‌سازی فقط پس از تایید مدیر انجام می‌شود.',
              style: TextStyle(color: Colors.white, fontSize: 11.5, height: 1.7)),
        ],
      ),
    );
  }
}

class _PendingOthersCard extends StatelessWidget {
  final List<Order> orders;
  const _PendingOthersCard({required this.orders});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            const Icon(Icons.pending_actions_outlined, color: Color(0xFFF59E0B)),
            const SizedBox(width: 8),
            Expanded(child: Text('${toPersianDigits(orders.length.toString())} فاکتور در انتظار پرداخت دارید؛ یکی از آن‌ها را برای پرداخت انتخاب کنید.', style: const TextStyle(fontSize: 14, height: 1.8))),
          ],
        ),
      ),
    );
  }
}

class _OrderTile extends StatelessWidget {
  final Order order;
  final int attemptsLeft;
  final int? proPackageListings;
  final int? agencyPackageListings;
  final VoidCallback? onPay;
  final VoidCallback? onPayWallet;

  const _OrderTile({required this.order, required this.attemptsLeft, this.proPackageListings, this.agencyPackageListings, this.onPay, this.onPayWallet});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final statusColor = switch (order.status) {
      'paid' || 'approved' => const Color(0xFF10B981),
      'rejected' => const Color(0xFFF43F5E),
      'waived' => const Color(0xFF64748B),
      _ => const Color(0xFFF59E0B),
    };
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: statusColor.withValues(alpha: 0.15),
          child: Icon(Icons.receipt_long_outlined, color: statusColor),
        ),
        title: Text(orderTypeTitle(order.orderType, proPackageListings: proPackageListings, agencyPackageListings: agencyPackageListings), style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600)),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${formatToman(order.amount)} • ${orderStatusLabel(order.status)}', style: TextStyle(fontSize: 13, color: statusColor, fontWeight: FontWeight.w500)),
            if (order.trackingRef != null)
              Text('کد رهگیری: ${toPersianDigits(order.trackingRef!)}', style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
            if (order.isPendingPayment)
              Text('تلاش باقی‌مانده: ${toPersianDigits(attemptsLeft.clamp(0, 3).toString())} از ۳', style: TextStyle(fontSize: 12, color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFFFBBF24) : const Color(0xFFB45309))),
          ],
        ),
        trailing: onPay == null && onPayWallet == null
            ? null
            : Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (onPayWallet != null)
                    IconButton(
                      tooltip: 'پرداخت از کیف پول',
                      icon: const Icon(Icons.account_balance_wallet_outlined, size: 20),
                      onPressed: onPayWallet,
                    ),
                  if (onPay != null)
                    TextButton(onPressed: onPay, child: const Text('پرداخت', style: TextStyle(fontSize: 14))),
                ],
              ),
      ),
    );
  }
}

/// فرم ضدفاک کارت‌به‌کارت
class _CardToCardSheet extends StatefulWidget {
  final Order order;
  final int? proPackageListings;
  final int? agencyPackageListings;
  const _CardToCardSheet({required this.order, this.proPackageListings, this.agencyPackageListings});

  @override
  State<_CardToCardSheet> createState() => _CardToCardSheetState();
}

class _CardToCardSheetState extends State<_CardToCardSheet> {
  final _trackingController = TextEditingController();
  final _last4Controller = TextEditingController();
  final _nameController = TextEditingController();
  XFile? _receipt;
  int? _receiptBytes;
  List<int>? _receiptData;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _trackingController.dispose();
    _last4Controller.dispose();
    _nameController.dispose();
    super.dispose();
  }

  Future<void> _pickReceipt(ImageSource source) async {
    setState(() => _error = null);
    final picker = ImagePicker();
    final file = await picker.pickImage(source: source, imageQuality: 40, maxWidth: 1280, maxHeight: 1280);
    if (file == null) return;
    final bytes = await file.readAsBytes();
    if (bytes.length > 400 * 1024) {
      setState(() {
        _receipt = null;
        _receiptData = null;
        _receiptBytes = bytes.length;
        _error = 'حجم رسید ${toPersianDigits((bytes.length / 1024).round().toString())} کیلوبایت است؛ حداکثر ۴۰۰ کیلوبایت مجاز است.';
      });
      return;
    }
    setState(() {
      _receipt = file;
      _receiptData = bytes;
      _receiptBytes = bytes.length;
    });
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final error = await context.read<BillingProvider>().submitCardToCard(
          orderId: widget.order.id,
          trackingRef: _trackingController.text,
          payerCardLast4: _last4Controller.text,
          payerName: _nameController.text,
          receiptBytes: _receiptData,
          receiptFilename: _receipt?.name,
        );
    if (!mounted) return;
    if (error != null) {
      setState(() {
        _busy = false;
        _error = error;
      });
      return;
    }
    Navigator.of(context).pop();
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('رسید شما ثبت شد؛ پس از تایید مدیر، آگهی/سفارش فعال می‌شود.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final order = widget.order;

    return Padding(
      padding: EdgeInsets.fromLTRB(18, 14, 18, MediaQuery.of(context).viewInsets.bottom + 18),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(Icons.credit_card_outlined, color: Theme.of(context).colorScheme.primary),
                const SizedBox(width: 8),
                const Expanded(child: Text('ثبت پرداخت کارت‌به‌کارت', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700))),
                IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close)),
              ],
            ),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: scheme.surfaceContainerHighest.withValues(alpha: 0.4), borderRadius: BorderRadius.circular(12)),
              child: Row(
                children: [
                  Expanded(child: Text(orderTypeTitle(order.orderType, proPackageListings: widget.proPackageListings, agencyPackageListings: widget.agencyPackageListings), style: const TextStyle(fontSize: 14))),
                  Text(formatToman(order.amount), style: TextStyle(fontWeight: FontWeight.w700, color: scheme.primary)),
                ],
              ),
            ),
            const SizedBox(height: 4),
            Text('کد رهگیری باید واقعی و یکتا باشد؛ کدهای تکراری یا ترتیبی (مثل ۱۲۳۴۵۶) رد می‌شوند. فعال‌سازی فقط با تایید مدیر انجام می‌شود.',
                style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant, height: 1.8)),
            const SizedBox(height: 12),
            TextField(
              controller: _trackingController,
              textDirection: TextDirection.ltr,
              autocorrect: false,
              enableSuggestions: false,
              decoration: const InputDecoration(
                labelText: 'کد رهگیری / پیگیری بانکی *',
                hintText: 'مثال: 901234567890',
                helperText: '۶ تا ۲۴ رقم یا حرف انگلیسی',
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  flex: 2,
                  child: TextField(
                    controller: _last4Controller,
                    keyboardType: TextInputType.number,
                    textDirection: TextDirection.ltr,
                    maxLength: 4,
                    decoration: const InputDecoration(labelText: '۴ رقم آخر کارت پرداخت‌کننده *', counterText: ''),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 3,
                  child: TextField(
                    controller: _nameController,
                    decoration: const InputDecoration(labelText: 'نام صاحب کارت *', hintText: 'مثلاً علی رضایی'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _pickReceipt(ImageSource.gallery),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
                    icon: const Icon(Icons.photo_library_outlined, size: 18),
                    label: const Text('رسید از گالری'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _pickReceipt(ImageSource.camera),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
                    icon: const Icon(Icons.photo_camera_outlined, size: 18),
                    label: const Text('رسید با دوربین'),
                  ),
                ),
              ],
            ),
            if (_receiptData != null) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: Image.memory(Uint8List.fromList(_receiptData!), width: 56, height: 56, fit: BoxFit.cover),
                  ),
                  const SizedBox(width: 8),
                  Expanded(child: Text('رسید پیوست شد — ${toPersianDigits(((_receiptBytes ?? 0) / 1024).round().toString())} کیلوبایت', style: const TextStyle(fontSize: 13))),
                  IconButton(icon: const Icon(Icons.close, size: 18), onPressed: () => setState(() { _receipt = null; _receiptData = null; _receiptBytes = null; })),
                ],
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: scheme.errorContainer.withValues(alpha: 0.6), borderRadius: BorderRadius.circular(10)),
                child: Text(_error!, style: TextStyle(fontSize: 13, color: scheme.onErrorContainer, height: 1.7)),
              ),
            ],
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                  : const Text('ثبت پرداخت برای بررسی مدیر'),
            ),
          ],
        ),
      ),
    );
  }
}
