import 'package:flutter/material.dart';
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
    required this.onChanged,
  });

  final LocalDb db;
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
