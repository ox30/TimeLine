
import React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { db, JournalEvent, MeldungEvent } from '@/lib/db';
import { Upload, Download, AlertTriangle, Loader2 } from 'lucide-react';

interface ExportData {
  journal: JournalEvent[];
  meldung: MeldungEvent[];
  viewState?: {
    expandedItems: string[];
    expandedGroups: string[];
  };
}

export function DataManagement() {
  const [isExporting, setIsExporting] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [showImportConfirm, setShowImportConfirm] = React.useState(false);
  const [dataToImport, setDataToImport] = React.useState<ExportData | null>(null);
  const importFileRef = React.useRef<HTMLInputElement>(null);

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const journalData = await db.journal.toArray();
      const meldungData = await db.meldung.toArray();
      
      const expandedItems = JSON.parse(localStorage.getItem('timeline-expandedItems') || '[]');
      const expandedGroups = JSON.parse(localStorage.getItem('timeline-expandedGroups') || '[]');

      const dataToExport: ExportData = { 
        journal: journalData, 
        meldung: meldungData,
        viewState: {
          expandedItems,
          expandedGroups,
        }
      };

      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
        JSON.stringify(dataToExport, null, 2)
      )}`;
      const link = document.createElement("a");
      link.href = jsonString;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.download = `timeline-data-backup-${timestamp}.json`;
      link.click();
    } catch (error) {
      console.error("Failed to export data:", error);
      alert("An error occurred while exporting data.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text === 'string') {
          const importedData = JSON.parse(text);
          // Basic validation
          if (importedData && Array.isArray(importedData.journal) && Array.isArray(importedData.meldung)) {
            setDataToImport(importedData);
            setShowImportConfirm(true);
          } else {
            alert('Invalid data file format. The file must contain "journal" and "meldung" arrays.');
          }
        }
      } catch (error) {
        alert('Failed to parse data file. Please ensure it is a valid JSON file.');
        console.error(error);
      }
    };
    reader.readAsText(file);
    // Reset file input to allow re-importing the same file
    if (importFileRef.current) {
      importFileRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!dataToImport) return;
    setIsImporting(true);
    try {
      // Clear existing data
      await db.journal.clear();
      await db.meldung.clear();

      // Import new data
      await db.journal.bulkPut(dataToImport.journal);
      await db.meldung.bulkPut(dataToImport.meldung);

      // Import view state if it exists
      if (dataToImport.viewState) {
        localStorage.setItem('timeline-expandedItems', JSON.stringify(dataToImport.viewState.expandedItems || []));
        localStorage.setItem('timeline-expandedGroups', JSON.stringify(dataToImport.viewState.expandedGroups || []));
      }

      // Reload to reflect changes everywhere
      window.location.reload();
    } catch (error) {
      console.error("Failed to import data:", error);
      alert("An error occurred while importing data. The database might be in an inconsistent state.");
      setIsImporting(false);
    } finally {
      setShowImportConfirm(false);
      setDataToImport(null);
    }
  };

  return (
    <>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={handleExportData} disabled={isExporting}>
          {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          Export Backup
        </Button>
        <Button variant="outline" size="sm" onClick={() => importFileRef.current?.click()}>
          <Upload className="mr-2 h-4 w-4" />
          Import Backup
        </Button>
        <input type="file" ref={importFileRef} onChange={handleImportFileSelect} accept=".json" className="hidden" />
      </div>

      <AlertDialog open={showImportConfirm} onOpenChange={setShowImportConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="text-destructive" />
              Confirm Data Import
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to import this data? This will <span className="font-bold text-destructive">permanently delete all existing Journal and Meldung data</span> and replace it with the content from the file. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isImporting} onClick={() => setDataToImport(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmImport} disabled={isImporting} className="bg-destructive hover:bg-destructive/90">
              {isImporting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Yes, overwrite and import
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
