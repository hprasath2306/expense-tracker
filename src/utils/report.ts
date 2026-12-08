import { jsPDF } from 'jspdf';
import { format, parseISO } from 'date-fns';
import type { Expense, Category } from '../types';
import { categoryTotals, totalAmount, getTopSpendingDay, averageDailySpend } from './analytics';
import { CURRENCY_SYMBOL } from './constants';

function fmt(n: number): string {
  return `${CURRENCY_SYMBOL}${n.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ];
}

export function exportExpensesAsPDF(
  expenses: Expense[],
  categories: Category[],
) {
  if (expenses.length === 0) return;

  const total = totalAmount(expenses);
  const catTotals = categoryTotals(expenses, categories);
  const topDay = getTopSpendingDay(expenses);
  const avgDaily = averageDailySpend(expenses, 'all');

  const dates = expenses.map(e => e.date).sort();
  const rangeLabel = expenses.length > 0
    ? `${format(parseISO(dates[0]), 'dd MMM yyyy')} — ${format(parseISO(dates[dates.length - 1]), 'dd MMM yyyy')}`
    : '';

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 20;
  const contentW = pageW - margin * 2;
  let y = margin;

  // Header
  doc.setFillColor(99, 102, 241);
  doc.rect(0, 0, pageW, 40, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('SpendWise', margin, 18);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(`Expense Report`, margin, 28);
  doc.setFontSize(9);
  doc.text(`${rangeLabel}  •  Generated ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, margin, 35);

  y = 52;
  doc.setTextColor(15, 23, 42);

  // Total card
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentW, 28, 3, 3, 'F');
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Total Spent', margin + 6, y + 8);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(fmt(total), margin + 6, y + 21);
  y += 34;

  // Stats
  const statW = (contentW - 8) / 3;
  const stats = [
    { label: 'Transactions', value: String(expenses.length) },
    { label: 'Avg / Day', value: fmt(avgDaily) },
    { label: 'Highest Day', value: topDay ? `${format(parseISO(topDay.date), 'dd MMM')} (${fmt(topDay.total)})` : 'N/A' },
  ];
  stats.forEach((s, i) => {
    const x = margin + i * (statW + 4);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, statW, 20, 3, 3, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(s.label, x + 4, y + 7);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(s.value, x + 4, y + 16);
  });
  y += 30;

  // Category table
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Category Breakdown', margin, y);
  y += 8;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentW, 8, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('Category', margin + 4, y + 5.5);
  doc.text('Amount', margin + contentW * 0.5, y + 5.5);
  doc.text('%', margin + contentW * 0.72, y + 5.5);
  doc.text('Count', margin + contentW * 0.85, y + 5.5);
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  catTotals.forEach((ct, i) => {
    if (y > 270) { doc.addPage(); y = margin; }
    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 4, contentW, 10, 'F');
    }
    const [r, g, b] = hexToRgb(ct.color);
    doc.setFillColor(r, g, b);
    doc.circle(margin + 6, y, 2, 'F');
    doc.setTextColor(15, 23, 42);
    doc.text(ct.categoryName, margin + 12, y + 1);
    doc.text(fmt(ct.total), margin + contentW * 0.5, y + 1);
    doc.text(`${ct.percentage.toFixed(1)}%`, margin + contentW * 0.72, y + 1);
    doc.text(String(ct.count), margin + contentW * 0.85, y + 1);
    y += 10;
  });

  // Footer
  y = doc.internal.pageSize.getHeight() - 12;
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('SpendWise Expense Tracker', margin, y);

  const dateStr = format(new Date(), 'yyyy-MM-dd');
  doc.save(`spendwise-report-${dateStr}.pdf`);
}
