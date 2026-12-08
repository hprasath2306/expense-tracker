import { useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Download, Upload, FileText, AlertTriangle, FileBarChart } from '../utils/icons';
import {
  exportAllData, parseBackupFile, importReplace, importMerge,
} from '../utils/storage';
import { exportExpensesAsPDF } from '../utils/report';

type ImportMode = 'replace' | 'merge';
type Status = { type: 'success' | 'error'; message: string } | null;

export default function SettingsPage() {
  const { expenses, categories, reloadData } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>(null);
  const [confirmState, setConfirmState] = useState<{
    file: File;
    expenseCount: number;
    categoryCount: number;
  } | null>(null);

  function showStatus(type: 'success' | 'error', message: string) {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 3000);
  }

  function handleExport() {
    exportAllData();
    showStatus('success', 'Backup downloaded successfully!');
  }

  function handleExportPDF() {
    if (expenses.length === 0) {
      showStatus('error', 'No expenses to export.');
      return;
    }
    exportExpensesAsPDF(expenses, categories);
    showStatus('success', 'PDF report downloaded!');
  }

  function handleImportClick() {
    fileRef.current?.click();
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const data = await parseBackupFile(file);
      setConfirmState({
        file,
        expenseCount: data.expenses.length,
        categoryCount: data.categories.length,
      });
      setStatus(null);
    } catch (err) {
      showStatus('error', (err as Error).message);
    }
  }

  async function handleConfirmImport(mode: ImportMode) {
    if (!confirmState) return;
    try {
      const data = await parseBackupFile(confirmState.file);
      if (mode === 'replace') {
        importReplace(data);
        reloadData({
          expenses: data.expenses,
          categories: data.categories,
          budgets: data.budgets ?? [],
        });
      } else {
        const merged = importMerge(data);
        reloadData(merged);
      }
      showStatus('success', mode === 'replace'
        ? `Restored ${data.expenses.length} expenses and ${data.categories.length} categories.`
        : `Merged data successfully. New entries have been added.`);
    } catch (err) {
      showStatus('error', (err as Error).message);
    }
    setConfirmState(null);
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Settings</h1>
      </header>

      <div className="settings-section">
        <h3 className="settings-section-title">Data Management</h3>
        <p className="settings-section-desc">
          Your data is stored on this device. Export a backup to transfer it to another device or keep a safe copy.
        </p>

        <div className="settings-card">
          <div className="settings-card-left">
            <div className="settings-icon export-icon">
              <Upload size={20} />
            </div>
            <div>
              <p className="settings-card-title">Export Data</p>
              <p className="settings-card-desc">
                {expenses.length} expense{expenses.length !== 1 ? 's' : ''}, {categories.length} categor{categories.length !== 1 ? 'ies' : 'y'}
              </p>
            </div>
          </div>
          <button className="btn-settings" onClick={handleExport}>
            Export
          </button>
        </div>

        <div className="settings-card">
          <div className="settings-card-left">
            <div className="settings-icon import-icon">
              <Download size={20} />
            </div>
            <div>
              <p className="settings-card-title">Import Data</p>
              <p className="settings-card-desc">Restore from a backup file</p>
            </div>
          </div>
          <button className="btn-settings" onClick={handleImportClick}>
            Import
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileSelect}
          hidden
        />
      </div>

      <div className="settings-section">
        <h3 className="settings-section-title">Reports</h3>
        <p className="settings-section-desc">
          Download a PDF summary of all your expenses with category breakdown.
        </p>

        <div className="settings-card">
          <div className="settings-card-left">
            <div className="settings-icon report-icon">
              <FileBarChart size={20} />
            </div>
            <div>
              <p className="settings-card-title">Export as PDF</p>
              <p className="settings-card-desc">Summary report with category breakdown</p>
            </div>
          </div>
          <button
            className="btn-settings"
            onClick={handleExportPDF}
            disabled={expenses.length === 0}
          >
            Download
          </button>
        </div>
      </div>

      {confirmState && (
        <div className="modal-overlay" onClick={() => setConfirmState(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="confirm-header">
              <AlertTriangle size={24} className="confirm-warn-icon" />
              <h2>Import Backup</h2>
            </div>
            <div className="confirm-file-info">
              <FileText size={16} />
              <span>{confirmState.file.name}</span>
            </div>
            <p className="confirm-detail">
              This backup contains <strong>{confirmState.expenseCount} expenses</strong> and <strong>{confirmState.categoryCount} categories</strong>.
            </p>
            <p className="confirm-question">How would you like to import?</p>

            <button
              className="btn-import-option"
              onClick={() => handleConfirmImport('merge')}
            >
              <div>
                <p className="import-option-title">Merge with existing</p>
                <p className="import-option-desc">Keeps your current data and adds new entries from the backup</p>
              </div>
            </button>

            <button
              className="btn-import-option btn-import-danger"
              onClick={() => handleConfirmImport('replace')}
            >
              <div>
                <p className="import-option-title">Replace all data</p>
                <p className="import-option-desc">Removes current data and restores entirely from the backup</p>
              </div>
            </button>

            <button className="btn-cancel" onClick={() => setConfirmState(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {status && (
        <div className={`toast ${status.type}`}>
          <p>{status.message}</p>
        </div>
      )}
    </div>
  );
}
