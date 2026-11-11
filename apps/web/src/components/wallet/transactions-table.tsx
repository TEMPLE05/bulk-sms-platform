import { formatKobo } from '@bulksms/shared/money';
import type { TransactionDto } from '@bulksms/shared/types';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const TYPE_LABEL: Record<TransactionDto['type'], string> = {
  topup: 'Top-up',
  debit: 'Debit',
  refund: 'Refund',
};
const STATUS_VARIANT = { success: 'success', pending: 'warning', failed: 'destructive' } as const;

const dateFmt = new Intl.DateTimeFormat('en-NG', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Lagos',
});

export function TransactionsTable({ items }: { items: TransactionDto[] }) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No transactions yet.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Reference</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Balance after</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((t) => (
          <TableRow key={t.id}>
            <TableCell>{dateFmt.format(new Date(t.createdAt))}</TableCell>
            <TableCell>{TYPE_LABEL[t.type]}</TableCell>
            <TableCell className="font-mono text-xs" title={t.description ?? undefined}>
              {t.reference}
            </TableCell>
            <TableCell>
              <Badge variant={STATUS_VARIANT[t.status]}>{t.status}</Badge>
            </TableCell>
            <TableCell className={`text-right tabular-nums ${t.type === 'debit' ? 'text-destructive' : ''}`}>
              {t.type === 'debit' ? '−' : '+'}
              {formatKobo(t.amountKobo)}
            </TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums">
              {t.balanceAfterKobo === null ? '—' : formatKobo(t.balanceAfterKobo)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
