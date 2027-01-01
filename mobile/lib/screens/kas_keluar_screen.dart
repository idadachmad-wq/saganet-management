import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import 'package:saganet_mobile/csv_share.dart';
import 'package:saganet_mobile/data/local_db.dart';
import 'package:saganet_mobile/data/models.dart';
import 'package:saganet_mobile/finance_math.dart';
import 'package:saganet_mobile/theme.dart';
import 'package:saganet_mobile/widgets/empty_state.dart';

const _monthNames = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/// Catatan pengeluaran uang per bulan (rekap dari entri Keuangan tipe keluar).
class KasKeluarScreen extends StatefulWidget {
  const KasKeluarScreen({
    super.key,
    required this.db,
    required this.canMutate,
    required this.onChanged,
  });

  final LocalDb db;
  final bool canMutate;
  final VoidCallback onChanged;

  @override
  State<KasKeluarScreen> createState() => _KasKeluarScreenState();
}

class _KasKeluarScreenState extends State<KasKeluarScreen> {
  final _search = TextEditingController();
  String? _month; // 'YYYY-MM', null berarti semua bulan
  List<FinanceRow> _rows = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _month = _monthKey(DateTime.now());
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  static String _monthKey(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}';

  static String _formatMonth(String key) {
    final parts = key.split('-');
    final year = int.tryParse(parts.first) ?? 0;
    final month = int.tryParse(parts.length > 1 ? parts[1] : '') ?? 1;
    if (year == 0) return key;
    return '${_monthNames[(month - 1).clamp(0, 11)]} $year';
  }

  String _categoryLabel(String key) => financeTabs.firstWhere(
        (t) => t['key'] == key,
        orElse: () => {'key': key, 'label': key},
      )['label'] ??
      key;

  Future<void> _load() async {
    setState(() => _loading = true);
    final rows = await widget.db.listFinance(
      query: _search.text,
      dateFrom: _month == null ? null : '$_month-01',
      dateTo: _month == null ? null : '$_month-31',
    );
    if (!mounted) return;
    setState(() {
      _rows = rows.where((e) => e.type == 'keluar').toList();
      _loading = false;
    });
  }

  Future<void> _pickMonth() async {
    final initial =
        _month == null ? DateTime.now() : DateTime.parse('$_month-01');
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      helpText: 'Pilih bulan pengeluaran',
    );
    if (picked == null) return;
    setState(() => _month = _monthKey(picked));
    await _load();
  }

  int get _total => _rows.fold(0, (s, e) => s + e.amount);
  int get _average => _rows.isEmpty ? 0 : (_total / _rows.length).round();

  List<MapEntry<String, int>> get _breakdown {
    final map = <String, int>{};
    for (final e in _rows) {
      map[e.category] = (map[e.category] ?? 0) + e.amount;
    }
    final list = map.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    return list;
  }

  Future<void> _export() async {
    await shareCsv(
      filename: 'buku-kas-keluar-${_month ?? 'semua'}.csv',
      headers: const [
        'tanggal',
        'kategori',
        'deskripsi',
        'referensi',
        'metode',
        'tunai',
        'transfer',
        'total',
      ],
      rows: _rows
          .map(
            (e) => [
              e.occurredAt.length >= 10
                  ? e.occurredAt.substring(0, 10)
                  : e.occurredAt,
              _categoryLabel(e.category),
              e.description,
              e.reference ?? '',
              e.paymentMethod,
              '${e.amountTunai}',
              '${e.amountTransfer}',
              '${e.amount}',
            ],
          )
          .toList(),
    );
  }

  Future<void> _openForm({FinanceRow? existing}) async {
    if (!widget.canMutate) return;
    final desc = TextEditingController(text: existing?.description ?? '');
    final reference = TextEditingController(text: existing?.reference ?? '');
    final amount = TextEditingController(
      text: existing != null ? '${existing.amount}' : '',
    );
    final tunaiCtrl = TextEditingController(
      text: existing != null && existing.paymentMethod == 'gabungan'
          ? '${existing.amountTunai}'
          : '',
    );
    final transferCtrl = TextEditingController(
      text: existing != null && existing.paymentMethod == 'gabungan'
          ? '${existing.amountTransfer}'
          : '',
    );
    var category = existing?.category ?? 'belanja';
    var method = existing?.paymentMethod ?? 'tunai';
    var occurredDate = existing != null && existing.occurredAt.length >= 10
        ? existing.occurredAt.substring(0, 10)
        : DateTime.now().toIso8601String().substring(0, 10);

    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: SagaColors.mintCanvas,
      builder: (ctx) {
        return Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: StatefulBuilder(
            builder: (context, setModal) {
              return SizedBox(
                height: MediaQuery.of(ctx).size.height * 0.75,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      existing == null ? 'Tambah Pengeluaran' : 'Edit Pengeluaran',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: SagaColors.ink,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Expanded(
                      child: ListView(
                        children: [
                          DropdownButtonFormField<String>(
                            // ignore: deprecated_member_use
                            value: category,
                            items: financeTabs
                                .map(
                                  (t) => DropdownMenuItem(
                                    value: t['key'],
                                    child: Text(t['label'] ?? t['key']!),
                                  ),
                                )
                                .toList(),
                            onChanged: (v) =>
                                setModal(() => category = v ?? category),
                            decoration: const InputDecoration(
                              labelText: 'Jenis pengeluaran',
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: desc,
                            decoration:
                                const InputDecoration(labelText: 'Deskripsi *'),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: reference,
                            decoration:
                                const InputDecoration(labelText: 'Referensi'),
                          ),
                          const SizedBox(height: 8),
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Tanggal pengeluaran'),
                            subtitle: Text(occurredDate),
                            trailing: const Icon(Icons.calendar_month),
                            onTap: () async {
                              final initial =
                                  DateTime.tryParse(occurredDate) ?? DateTime.now();
                              final picked = await showDatePicker(
                                context: ctx,
                                initialDate: initial,
                                firstDate: DateTime(2020),
                                lastDate:
                                    DateTime.now().add(const Duration(days: 365)),
                              );
                              if (picked == null) return;
                              setModal(() {
                                occurredDate =
                                    '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
                              });
                            },
                          ),
                          DropdownButtonFormField<String>(
                            // ignore: deprecated_member_use
                            value: method,
                            items: const [
                              DropdownMenuItem(value: 'tunai', child: Text('Tunai')),
                              DropdownMenuItem(
                                value: 'transfer',
                                child: Text('Transfer'),
                              ),
                              DropdownMenuItem(
                                value: 'gabungan',
                                child: Text('Gabungan'),
                              ),
                            ],
                            onChanged: (v) => setModal(() => method = v ?? method),
                            decoration: const InputDecoration(labelText: 'Metode'),
                          ),
                          const SizedBox(height: 8),
                          if (method != 'gabungan')
                            TextField(
                              controller: amount,
                              keyboardType: TextInputType.number,
                              decoration:
                                  const InputDecoration(labelText: 'Nominal'),
                            )
                          else ...[
                            TextField(
                              controller: tunaiCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(
                                labelText: 'Nominal tunai',
                              ),
                            ),
                            const SizedBox(height: 8),
                            TextField(
                              controller: transferCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(
                                labelText: 'Nominal transfer',
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: () {
                        if (desc.text.trim().isEmpty) return;
                        Navigator.pop(ctx, true);
                      },
                      child: const Text('Simpan'),
                    ),
                  ],
                ),
              );
            },
          ),
        );
      },
    );

    final controllers = [desc, reference, amount, tunaiCtrl, transferCtrl];
    if (ok != true) {
      for (final c in controllers) {
        c.dispose();
      }
      return;
    }

    final now = DateTime.now().toUtc().toIso8601String();
    final split = splitPaymentAmounts(
      method: method,
      nominal: parseRpInput(amount.text),
      tunai: parseRpInput(tunaiCtrl.text),
      transfer: parseRpInput(transferCtrl.text),
    );
    final occurredAt = DateTime.parse('${occurredDate}T12:00:00.000Z')
        .toUtc()
        .toIso8601String();

    final row = FinanceRow(
      id: existing?.id ?? const Uuid().v4(),
      category: category,
      type: 'keluar',
      amount: split.amount,
      amountTunai: split.tunai,
      amountTransfer: split.transfer,
      paymentMethod: method,
      description: desc.text.trim(),
      reference: nullIfEmpty(reference.text),
      occurredAt: occurredAt,
      inputAt: existing?.inputAt ?? now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      dirty: 1,
    );
    for (final c in controllers) {
      c.dispose();
    }

    await widget.db.upsertFinance(row);
    widget.onChanged();
    await _load();
  }

  Future<void> _delete(FinanceRow row) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Hapus pengeluaran?'),
        content: Text('"${row.description}" akan dihapus (sync saat online).'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            style:
                FilledButton.styleFrom(backgroundColor: const Color(0xFFB91C1C)),
            child: const Text('Hapus'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    final now = DateTime.now().toUtc().toIso8601String();
    await widget.db.upsertFinance(
      row.copyWith(deletedLocally: 1, dirty: 1, updatedAt: now),
    );
    widget.onChanged();
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final monthText = _month == null ? 'Semua bulan' : _formatMonth(_month!);
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Row(
              children: [
                const Expanded(
                  child: Text(
                    'Buku Kas Keluar',
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.bold,
                      color: SagaColors.ink,
                    ),
                  ),
                ),
                IconButton(
                  onPressed: _export,
                  icon: const Icon(Icons.ios_share),
                  tooltip: 'Export CSV',
                ),
                if (widget.canMutate)
                  IconButton.filled(
                    onPressed: () => _openForm(),
                    icon: const Icon(Icons.add),
                    tooltip: 'Tambah pengeluaran',
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _pickMonth,
                    icon: const Icon(Icons.calendar_month, size: 16),
                    label: Text(monthText, overflow: TextOverflow.ellipsis),
                  ),
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  label: const Text('Semua bulan'),
                  selected: _month == null,
                  onSelected: (_) => _toggleAllMonths(),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
            child: TextField(
              controller: _search,
              decoration: const InputDecoration(
                hintText: 'Cari deskripsi / referensi…',
                prefixIcon: Icon(Icons.search),
                isDense: true,
              ),
              onChanged: (_) => _load(),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                Expanded(
                  child: _StatCard(
                    label: 'Total keluar',
                    value: formatRp(_total),
                    accent: const Color(0xFFB91C1C),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _StatCard(
                    label: 'Jumlah catatan',
                    value: '${_rows.length}',
                    accent: SagaColors.brandStrong,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _StatCard(
                    label: 'Rata-rata',
                    value: formatRp(_average),
                    accent: SagaColors.brandStrong,
                  ),
                ),
              ],
            ),
          ),
          if (_breakdown.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              child: Wrap(
                spacing: 6,
                runSpacing: 6,
                children: _breakdown
                    .map(
                      (entry) => _BreakdownChip(
                        label: _categoryLabel(entry.key),
                        value: formatRp(entry.value),
                      ),
                    )
                    .toList(),
              ),
            ),
          const SizedBox(height: 8),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _rows.isEmpty
                    ? const EmptyState(
                        icon: Icons.receipt_long_outlined,
                        title: 'Belum ada pengeluaran',
                        subtitle:
                            'Catatan kas keluar diambil dari entri Keuangan bertipe keluar.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                        itemCount: _rows.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (context, i) {
                          final e = _rows[i];
                          return Card(
                            child: ListTile(
                              title: Text(
                                e.description,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                              subtitle: Text(
                                '${_categoryLabel(e.category)} · ${e.occurredAt.length >= 10 ? e.occurredAt.substring(0, 10) : e.occurredAt} · ${e.paymentMethod}${e.reference != null ? ' · ${e.reference}' : ''}',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                              trailing: ConstrainedBox(
                                constraints: const BoxConstraints(maxWidth: 110),
                                child: Text(
                                  formatRp(e.amount),
                                  textAlign: TextAlign.end,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFFB91C1C),
                                  ),
                                ),
                              ),
                              onTap: widget.canMutate
                                  ? () => _openForm(existing: e)
                                  : null,
                              onLongPress:
                                  widget.canMutate ? () => _delete(e) : null,
                            ),
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }

  void _toggleAllMonths() {
    setState(() => _month = _month == null ? _monthKey(DateTime.now()) : null);
    _load();
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.label,
    required this.value,
    required this.accent,
  });

  final String label;
  final String value;
  final Color accent;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: SagaColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 11, color: SagaColors.muted),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontWeight: FontWeight.bold, color: accent),
          ),
        ],
      ),
    );
  }
}

class _BreakdownChip extends StatelessWidget {
  const _BreakdownChip({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: SagaColors.brandSoft.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(
        '$label · $value',
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: SagaColors.brandStrong,
        ),
      ),
    );
  }
}
