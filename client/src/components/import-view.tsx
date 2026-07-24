
import React from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloud, AlertCircle, FileText, CheckCircle, Loader2, X, PlusCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { db, MeldungEvent, JournalEvent } from '@/lib/db';
import { Input } from '@/components/ui/input';
import { ManageGroupsView, ImportGroup } from './manage-groups-view';
import { Progress } from '@/components/ui/progress';

interface JournalRow {
  Meldung?: string | number;
  Erstelldatum?: string | number | Date;
  [key: string]: any;
}

interface MeldungRow {
  'ID'?: string | number;
  'Nr.'?: string | number;
  Änderungsdatum?: string | number | Date;
  [key: string]: any;
}

interface ImportSession {
  id: string;
  name: string;
  journalFiles?: string[];
  journalEventsCount?: number;
  requiredMeldungNrs?: string[];
  meldungFiles?: string[];
  meldungEventsCount?: number;
  initialMeldungNrs?: string[];
}

function parseCustomDate(dateValue: string | number | Date | undefined): Date | null {
  if (!dateValue) return null;
  if (dateValue instanceof Date) {
    return !isNaN(dateValue.getTime()) ? dateValue : null;
  }
  if (typeof dateValue === 'number') {
    const excelEpoch = new Date(1899, 11, 30);
    const jsDate = new Date(excelEpoch.getTime() + dateValue * 24 * 60 * 60 * 1000);
    return !isNaN(jsDate.getTime()) ? jsDate : null;
  }
  if (typeof dateValue === 'string') {
    const parts = dateValue.match(/(\d{2})\.(\d{2})\.(\d{4})\s*(\d{2}):(\d{2})/);
    if (parts) {
      const [, day, month, year, hour, minute] = parts;
      const isoString = `${year}-${month}-${day}T${hour}:${minute}:00`;
      const d = new Date(isoString);
      return !isNaN(d.getTime()) ? d : null;
    }
  }
  return null;
}

export function ImportView({ onImport, onDataChange }: { onImport: () => void; onDataChange: () => void; }) {
  const [isWizardActive, setIsWizardActive] = React.useState(false);
  const [activeSession, setActiveSession] = React.useState<ImportSession | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [groupName, setGroupName] = React.useState('');
  const [step, setStep] = React.useState(1);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const resetWizard = async (isCancel = false) => {
    if (isCancel && activeSession?.id) {
      // In a cancel scenario for a new group, we clean up.
      // For an existing group, we don't, as the original data should be preserved.
      const existingGroups = await db.journal.where('importId').equals(activeSession.id).count();
      if (existingGroups === 0) {
        try {
          await db.transaction('rw', db.journal, db.meldung, async () => {
            await db.journal.where({ importId: activeSession.id }).delete();
            await db.meldung.where({ importId: activeSession.id }).delete();
          });
          console.log(`Cleaned up data for cancelled import group: ${activeSession.name}`);
          onDataChange();
        } catch (error) {
          console.error('Failed to clean up cancelled import:', error);
        }
      }
    }

    setActiveSession(null);
    setError(null);
    setGroupName('');
    setStep(1);
    setIsWizardActive(false);
    setIsProcessing(false);
  };

  const handleValidate = () => {
    onImport();
    resetWizard(false);
  };

  const handleDrop = (handler: (files: File[]) => void) => (acceptedFiles: File[]) => {
    setError(null);
    if (acceptedFiles.length === 0) return;
    
    const currentGroupName = groupName.trim() || activeSession?.name;
    if (!currentGroupName) {
      setError('Please provide a name for the import group.');
      return;
    }
    
    setIsProcessing(true);
    handler(acceptedFiles);
  };

  const onJournalDrop = React.useCallback((acceptedFiles: File[]) => {
    const startTime = Date.now();
    const importId = activeSession?.id || `${Date.now()}`;
    const currentGroupName = groupName.trim() || activeSession?.name;

    const finishProcessing = () => {
      const elapsedTime = Date.now() - startTime;
      const remainingTime = 1000 - elapsedTime;
      if (step === 3 && remainingTime > 0) {
        setTimeout(() => setIsProcessing(false), remainingTime);
      } else {
        setIsProcessing(false);
      }
    };

    const filePromises = acceptedFiles.map(file => {
      return new Promise<JournalEvent[]>((resolve, reject) => {
        const reader = new FileReader();
        reader.onabort = () => reject(new Error('File reading was aborted.'));
        reader.onerror = () => reject(new Error('File reading failed.'));
        reader.onload = () => {
          try {
            const binaryStr = reader.result;
            const workbook = XLSX.read(binaryStr, { type: 'binary', cellDates: true });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const json: JournalRow[] = XLSX.utils.sheet_to_json(worksheet);

            if (json.length > 0 && !('Erstelldatum' in json[0])) {
              return reject(new Error(`File "${file.name}" must contain "Erstelldatum" column.`));
            }

            const journalEventsToStore: JournalEvent[] = json
              .map((row): JournalEvent | null => {
                const meldungNr = String(row.Meldung || '').trim();
                const erstellDatum = parseCustomDate(row.Erstelldatum);

                if (!erstellDatum) {
                  return null;
                }

                return {
                  importId,
                  meldungNr: meldungNr || 'N/A',
                  erstellDatum,
                  data: { ...row, groupName: currentGroupName, fileName: file.name },
                };
              })
              .filter((j): j is JournalEvent => j !== null);
            
            resolve(journalEventsToStore);
          } catch (e) {
            console.error(e);
            reject(new Error(`Failed to parse "${file.name}".`));
          }
        };
        reader.readAsBinaryString(file);
      });
    });

    Promise.all(filePromises)
      .then(async results => {
        const allJournalEvents = results.flat();
        if (allJournalEvents.length > 0) {
          await db.journal.bulkPut(allJournalEvents);
          
          const allStoredJournalEvents = await db.journal.where({ importId }).toArray();
          const allMeldungNrs = allStoredJournalEvents.map(e => e.meldungNr).filter(nr => nr !== 'N/A');
          const uniqueNumbers = [...new Set(allMeldungNrs)].sort();
          const fileNames = [...new Set(allStoredJournalEvents.map(e => e.data.fileName))];

          const session: ImportSession = {
            ...activeSession,
            id: importId,
            name: currentGroupName!,
            journalFiles: fileNames,
            journalEventsCount: allStoredJournalEvents.length,
            requiredMeldungNrs: uniqueNumbers,
          };
          setActiveSession(session);
          onDataChange();
          finishProcessing();
        } else {
           setError('No valid journal events found in the files.');
           finishProcessing();
        }
      })
      .catch(err => {
        setError(err.message);
        finishProcessing();
      });
  }, [onDataChange, groupName, activeSession, step]);

  const onMeldungDrop = React.useCallback((acceptedFiles: File[]) => {
    const startTime = Date.now();
    const importId = activeSession?.id || `${Date.now()}`;
    const currentGroupName = groupName.trim() || activeSession?.name;
    
    const finishProcessing = () => {
      const elapsedTime = Date.now() - startTime;
      const remainingTime = 1000 - elapsedTime;
      if (step === 3 && remainingTime > 0) {
        setTimeout(() => setIsProcessing(false), remainingTime);
      } else {
        setIsProcessing(false);
      }
    };

    const filePromises = acceptedFiles.map(file => {
      return new Promise<MeldungEvent[]>((resolve, reject) => {
        const reader = new FileReader();
        reader.onabort = () => reject(new Error('File reading was aborted.'));
        reader.onerror = () => reject(new Error('File reading failed.'));
        reader.onload = () => {
          try {
            const binaryStr = reader.result;
            const workbook = XLSX.read(binaryStr, { type: 'binary', cellDates: true });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const json: MeldungRow[] = XLSX.utils.sheet_to_json(worksheet);

            if (json.length > 0 && !('Änderungsdatum' in json[0])) {
              return reject(new Error(`File "${file.name}" must contain "Änderungsdatum" column.`));
            }

            const meldungenToStore: MeldungEvent[] = json
              .map((row): MeldungEvent | null => {
                const meldungNr = String(row['Nr.'] || '').trim();
                const aenderungsDatum = parseCustomDate(row.Änderungsdatum);

                if (!aenderungsDatum) {
                  return null;
                }

                return {
                  importId,
                  meldungNr: meldungNr || 'N/A',
                  aenderungsDatum,
                  data: { ...row, groupName: currentGroupName, fileName: file.name },
                };
              })
              .filter((m): m is MeldungEvent => m !== null);
            
            resolve(meldungenToStore);
          } catch (e) {
            console.error(e);
            reject(new Error(`Failed to parse "${file.name}".`));
          }
        };
        reader.readAsBinaryString(file);
      });
    });

    Promise.all(filePromises)
      .then(async results => {
        const allMeldungEvents = results.flat();
        if (allMeldungEvents.length > 0) {
          await db.meldung.bulkPut(allMeldungEvents);
          
          const allStoredMeldungEvents = await db.meldung.where({ importId }).toArray();
          const allMeldungNrs = allStoredMeldungEvents.map(e => e.meldungNr).filter(nr => nr !== 'N/A');
          const uniqueNumbers = [...new Set(allMeldungNrs)].sort();
          const fileNames = [...new Set(allStoredMeldungEvents.map(e => e.data.fileName))];

          const session: ImportSession = {
            ...activeSession,
            id: importId,
            name: currentGroupName!,
            meldungFiles: fileNames,
            meldungEventsCount: allStoredMeldungEvents.length,
            initialMeldungNrs: uniqueNumbers,
          };
          setActiveSession(session);
          onDataChange();
          finishProcessing();
        } else {
          setError('No valid Meldung events found in the files.');
          finishProcessing();
        }
      })
      .catch(err => {
        setError(err.message);
        finishProcessing();
      });
  }, [onDataChange, groupName, activeSession, step]);

  const handleDeleteJournalFile = async (fileName: string) => {
    if (!activeSession) return;
    setIsProcessing(true);
    try {
      await db.journal.where({ importId: activeSession.id }).filter(event => event.data.fileName === fileName).delete();
      
      const remainingEvents = await db.journal.where({ importId: activeSession.id }).toArray();
      if (remainingEvents.length === 0) {
        setActiveSession(prev => {
          if (!prev) return null;
          const { journalFiles, journalEventsCount, requiredMeldungNrs, ...rest } = prev;
          return rest;
        });
      } else {
        const remainingFileNames = [...new Set(remainingEvents.map(e => e.data.fileName))];
        const remainingNrs = [...new Set(remainingEvents.map(e => e.meldungNr).filter(nr => nr !== 'N/A'))].sort();
        setActiveSession(prev => ({
          ...prev!,
          journalFiles: remainingFileNames,
          journalEventsCount: remainingEvents.length,
          requiredMeldungNrs: remainingNrs,
        }));
      }
      onDataChange();
    } catch (e) {
      console.error(e);
      setError(`Failed to delete data for ${fileName}.`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteMeldungFile = async (fileName: string) => {
    if (!activeSession) return;
    setIsProcessing(true);
    try {
      await db.meldung.where({ importId: activeSession.id }).filter(event => event.data.fileName === fileName).delete();
      
      const remainingEvents = await db.meldung.where({ importId: activeSession.id }).toArray();
      if (remainingEvents.length === 0) {
        setActiveSession(prev => {
          if (!prev) return null;
          const { meldungFiles, meldungEventsCount, initialMeldungNrs, ...rest } = prev;
          return rest;
        });
      } else {
        const remainingFileNames = [...new Set(remainingEvents.map(e => e.data.fileName))];
        const remainingNrs = [...new Set(remainingEvents.map(e => e.meldungNr).filter(nr => nr !== 'N/A'))].sort();
        setActiveSession(prev => ({
          ...prev!,
          meldungFiles: remainingFileNames,
          meldungEventsCount: remainingEvents.length,
          initialMeldungNrs: remainingNrs,
        }));
      }
      onDataChange();
    } catch (e) {
      console.error(e);
      setError(`Failed to delete data for ${fileName}.`);
    } finally {
      setIsProcessing(false);
    }
  };

  const { getRootProps: getJournalRootProps, getInputProps: getJournalInputProps, isDragActive: isJournalDragActive } = useDropzone({ 
    onDrop: handleDrop(onJournalDrop),
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    disabled: isProcessing,
  });

  const { getRootProps: getMeldungRootProps, getInputProps: getMeldungInputProps, isDragActive: isMeldungDragActive } = useDropzone({
    onDrop: handleDrop(onMeldungDrop),
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    disabled: isProcessing,
  });

  const handleEditGroup = async (group: ImportGroup) => {
    setIsWizardActive(true);
    setStep(1);
    setGroupName(group.name);

    const journalEvents = await db.journal.where({ importId: group.id }).toArray();
    const meldungEvents = await db.meldung.where({ importId: group.id }).toArray();

    const journalFiles = [...new Set(journalEvents.map(e => e.data.fileName))];
    const meldungFiles = [...new Set(meldungEvents.map(e => e.data.fileName))];

    const requiredMeldungNrs = [...new Set(journalEvents.map(e => e.meldungNr).filter(nr => nr !== 'N/A'))].sort();
    const initialMeldungNrs = [...new Set(meldungEvents.map(e => e.meldungNr).filter(nr => nr !== 'N/A'))].sort();

    setActiveSession({
      id: group.id,
      name: group.name,
      journalFiles: journalFiles.length > 0 ? journalFiles : undefined,
      journalEventsCount: journalEvents.length,
      requiredMeldungNrs: requiredMeldungNrs.length > 0 ? requiredMeldungNrs : undefined,
      meldungFiles: meldungFiles.length > 0 ? meldungFiles : undefined,
      meldungEventsCount: meldungEvents.length,
      initialMeldungNrs: initialMeldungNrs.length > 0 ? initialMeldungNrs : undefined,
    });
  };

  const handleGroupNameChange = async (newName: string) => {
    setGroupName(newName);
    if (!activeSession || newName.trim() === '' || newName.trim() === activeSession.name) {
      return;
    }

    try {
      await db.transaction('rw', db.journal, db.meldung, async () => {
        const journalEvents = await db.journal.where({ importId: activeSession.id }).toArray();
        const meldungEvents = await db.meldung.where({ importId: activeSession.id }).toArray();

        const updatedJournalEvents = journalEvents.map(e => ({ ...e, data: { ...e.data, groupName: newName.trim() } }));
        const updatedMeldungEvents = meldungEvents.map(e => ({ ...e, data: { ...e.data, groupName: newName.trim() } }));

        await db.journal.bulkPut(updatedJournalEvents);
        await db.meldung.bulkPut(updatedMeldungEvents);
      });
      setActiveSession(prev => prev ? { ...prev, name: newName.trim() } : null);
      onDataChange();
    } catch (error) {
      console.error('Failed to update group name:', error);
      setError('Failed to update group name.');
    }
  };

  const renderUploadedFiles = (isStep2: boolean) => {
    const showJournal = isStep2 ? activeSession?.journalFiles?.length : false;
    const showMeldung = isStep2 ? activeSession?.meldungFiles?.length : false;
    
    const showCorrespondingJournal = !isStep2 && activeSession?.journalFiles?.length;
    const showCorrespondingMeldung = !isStep2 && activeSession?.meldungFiles?.length;

    if (!showJournal && !showMeldung && !showCorrespondingJournal && !showCorrespondingMeldung) return null;

    return (
      <div className="mt-4 space-y-2">
        <h4 className="font-semibold text-sm">Uploaded Files:</h4>
        <ul className="space-y-1">
          {showJournal && activeSession?.journalFiles?.map(file => (
            <li key={file} className="flex items-center justify-between p-2 bg-secondary rounded-md text-sm">
              <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> {file}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => handleDeleteJournalFile(file)} disabled={isProcessing}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
          {showMeldung && activeSession?.meldungFiles?.map(file => (
            <li key={file} className="flex items-center justify-between p-2 bg-secondary rounded-md text-sm">
              <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> {file}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => handleDeleteMeldungFile(file)} disabled={isProcessing}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
          {showCorrespondingJournal && activeSession?.journalFiles?.map(file => (
             <li key={file} className="flex items-center justify-between p-2 bg-secondary rounded-md text-sm">
              <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> {file}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => handleDeleteJournalFile(file)} disabled={isProcessing}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
          {showCorrespondingMeldung && activeSession?.meldungFiles?.map(file => (
            <li key={file} className="flex items-center justify-between p-2 bg-secondary rounded-md text-sm">
              <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> {file}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => handleDeleteMeldungFile(file)} disabled={isProcessing}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const renderWizardStep = () => {
    switch (step) {
      case 1:
        return (
          <>
            <CardHeader>
              <CardTitle>Step 1: Name your import group</CardTitle>
              <CardDescription>Give your import session a descriptive name.</CardDescription>
            </CardHeader>
            <CardContent>
              <Input 
                id="group-name"
                placeholder="e.g., Journal_ABC_Meldung_XYZ"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                onBlur={(e) => handleGroupNameChange(e.target.value)}
              />
            </CardContent>
            <CardFooter className="justify-end gap-2">
              <Button variant="outline" onClick={() => resetWizard(true)}>Cancel</Button>
              <Button onClick={() => setStep(2)} disabled={!groupName.trim()}>Next</Button>
            </CardFooter>
          </>
        );
      case 2:
        const hasInitialFiles = !!activeSession?.journalFiles?.length || !!activeSession?.meldungFiles?.length;
        return (
          <>
            <CardHeader>
              <CardTitle>Step 2: Upload initial file(s)</CardTitle>
              <CardDescription>Start by uploading either Journal file(s) or Meldung file(s).</CardDescription>
            </CardHeader>
            <CardContent>
              {isProcessing ? (
                <div className="flex flex-col items-center justify-center h-48 gap-4">
                  <Loader2 className="h-10 w-10 animate-spin text-primary" />
                  <p className="text-muted-foreground">Processing file...</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div
                        {...getJournalRootProps()}
                        className={`flex flex-col items-center justify-center p-10 border-2 border-dashed rounded-xl cursor-pointer transition-colors
                        ${ isJournalDragActive ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50 hover:bg-secondary' }`}
                      >
                        <input {...getJournalInputProps()} />
                        <UploadCloud className="w-10 h-10 text-muted-foreground mb-4" />
                        <p className="text-center font-semibold">Start with Journal</p>
                        <p className="text-xs text-muted-foreground mt-1 text-center">Drop one or more Journal files</p>
                      </div>
                      <div
                        {...getMeldungRootProps()}
                        className={`flex flex-col items-center justify-center p-10 border-2 border-dashed rounded-xl cursor-pointer transition-colors
                        ${ isMeldungDragActive ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50 hover:bg-secondary' }`}
                      >
                        <input {...getMeldungInputProps()} />
                        <UploadCloud className="w-10 h-10 text-muted-foreground mb-4" />
                        <p className="text-center font-semibold">Start with Meldung</p>
                        <p className="text-xs text-muted-foreground mt-1 text-center">Drop one or more Meldung files</p>
                      </div>
                  </div>
                  {renderUploadedFiles(true)}
                </>
              )}
            </CardContent>
            <CardFooter className="justify-between">
              <Button variant="outline" onClick={() => setStep(1)} disabled={isProcessing}>Back</Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => resetWizard(true)} disabled={isProcessing}>Cancel</Button>
                <Button onClick={() => setStep(3)} disabled={isProcessing || !hasInitialFiles}>Next</Button>
              </div>
            </CardFooter>
          </>
        );
      case 3:
        const hasUploadedJournal = !!activeSession?.journalFiles?.length;
        const hasUploadedMeldung = !!activeSession?.meldungFiles?.length;
        const showMeldungDropzone = !!activeSession?.requiredMeldungNrs;
        const showJournalDropzone = !!activeSession?.initialMeldungNrs;

        return (
          <>
            <CardHeader>
              <CardTitle>Step 3: Add corresponding files</CardTitle>
              <CardDescription>Upload the corresponding files to complete the data set.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {activeSession?.requiredMeldungNrs && activeSession.requiredMeldungNrs.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Found {activeSession.requiredMeldungNrs.length} Meldung numbers in <span className="font-mono">{activeSession.journalFiles?.join(', ')}</span></h3>
                  <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 max-h-40 overflow-y-auto p-2 bg-secondary rounded-md">
                    {activeSession.requiredMeldungNrs.map(nr => <li key={nr} className="font-mono text-sm truncate flex items-center gap-2"><FileText className="h-4 w-4 text-muted-foreground" />{nr}</li>)}
                  </ul>
                </div>
              )}
              {activeSession?.initialMeldungNrs && activeSession.initialMeldungNrs.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Found {activeSession.initialMeldungNrs.length} Journal numbers in <span className="font-mono">{activeSession.meldungFiles?.join(', ')}</span></h3>
                  <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 max-h-40 overflow-y-auto p-2 bg-secondary rounded-md">
                    {activeSession.initialMeldungNrs.map(nr => <li key={nr} className="font-mono text-sm truncate flex items-center gap-2"><FileText className="h-4 w-4 text-muted-foreground" />{nr}</li>)}
                  </ul>
                </div>
              )}
              
              {isProcessing ? (
                <div className="flex flex-col items-center justify-center h-48 gap-4">
                  <Loader2 className="h-10 w-10 animate-spin text-primary" />
                  <p className="text-muted-foreground">Processing file...</p>
                </div>
              ) : (
                <>
                  {showMeldungDropzone && (
                    <div
                      {...getMeldungRootProps()}
                      className={`flex flex-col items-center justify-center p-10 border-2 border-dashed rounded-xl cursor-pointer transition-colors
                      ${ isMeldungDragActive ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50 hover:bg-secondary' }`}
                    >
                      <input {...getMeldungInputProps()} />
                      <UploadCloud className="w-10 h-10 text-muted-foreground mb-4" />
                      <p className="text-center font-semibold">Add Meldung File(s)</p>
                    </div>
                  )}
                  {showJournalDropzone && (
                    <div
                      {...getJournalRootProps()}
                      className={`flex flex-col items-center justify-center p-10 border-2 border-dashed rounded-xl cursor-pointer transition-colors
                      ${ isJournalDragActive ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50 hover:bg-secondary' }`}
                    >
                      <input {...getJournalInputProps()} />
                      <UploadCloud className="w-10 h-10 text-muted-foreground mb-4" />
                      <p className="text-center font-semibold">Add Journal File(s)</p>
                    </div>
                  )}
                  {renderUploadedFiles(false)}
                  {hasUploadedJournal && hasUploadedMeldung && (
                    <div className="p-4 bg-green-500/10 text-green-700 dark:text-green-300 rounded-md flex items-center justify-center gap-2">
                      <CheckCircle className="h-5 w-5" />
                      <p className="text-sm font-medium">All corresponding files have been uploaded.</p>
                    </div>
                  )}
                </>
              )}
            </CardContent>
            <CardFooter className="justify-between">
              <Button variant="outline" onClick={() => setStep(2)} disabled={isProcessing}>Back</Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => resetWizard(true)} disabled={isProcessing}>Cancel</Button>
                <Button onClick={() => setStep(4)} disabled={isProcessing}>Next</Button>
              </div>
            </CardFooter>
          </>
        );
      case 4:
        return (
          <>
            <CardHeader>
              <CardTitle>Step 4: Review and Finish</CardTitle>
              <CardDescription>Review the imported files. You can finish or add more files.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-lg mb-2">Import Summary</h4>
                  <div className="p-4 bg-secondary rounded-lg space-y-4">
                    <p><strong>Group Name:</strong> {activeSession?.name}</p>
                    <div>
                      <p><strong>Journal Files:</strong> {activeSession?.journalFiles?.join(', ') || 'None'}</p>
                      {activeSession?.requiredMeldungNrs && activeSession.requiredMeldungNrs.length > 0 && (
                        <div className="pl-4 mt-2">
                          <h5 className="text-sm font-semibold mb-1">Found {activeSession.requiredMeldungNrs.length} Meldung numbers:</h5>
                          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-1 max-h-32 overflow-y-auto text-sm text-muted-foreground">
                            {activeSession.requiredMeldungNrs.map(nr => <li key={nr} className="font-mono truncate">{nr}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                     <div>
                      <p><strong>Meldung Files:</strong> {activeSession?.meldungFiles?.join(', ') || 'None'}</p>
                      {activeSession?.initialMeldungNrs && activeSession.initialMeldungNrs.length > 0 && (
                        <div className="pl-4 mt-2">
                          <h5 className="text-sm font-semibold mb-1">Found {activeSession.initialMeldungNrs.length} Journal numbers:</h5>
                          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-1 max-h-32 overflow-y-auto text-sm text-muted-foreground">
                            {activeSession.initialMeldungNrs.map(nr => <li key={nr} className="font-mono truncate">{nr}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex justify-center gap-4 pt-4">
                  <Button onClick={handleValidate} size="lg">
                    <CheckCircle className="mr-2 h-5 w-5" />
                    Finish Import
                  </Button>
                  <Button variant="outline" size="lg" onClick={() => setStep(2)}>
                    <PlusCircle className="mr-2 h-5 w-5" />
                    Add More Files
                  </Button>
                </div>
              </div>
            </CardContent>
            <CardFooter className="justify-between">
              <Button variant="outline" onClick={() => setStep(3)} disabled={isProcessing}>Back</Button>
              <Button variant="outline" onClick={() => resetWizard(true)} disabled={isProcessing}>Cancel</Button>
            </CardFooter>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {!isWizardActive ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card className="flex flex-col items-center justify-center p-8">
            <CardHeader>
              <CardTitle>Import Data</CardTitle>
              <CardDescription className="text-center">Start the wizard to import a new group.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => setIsWizardActive(true)}>Import New Group</Button>
            </CardContent>
          </Card>
          <ManageGroupsView onDataChange={onDataChange} onEditGroup={handleEditGroup} />
        </div>
      ) : (
        <Card>
          <div className="p-6 border-b">
            <Progress value={(step / 4) * 100} className="w-full" />
          </div>
          {renderWizardStep()}
        </Card>
      )}

      {error && (
        <div className="flex items-center gap-4 p-4 bg-destructive/10 border border-destructive/50 text-destructive rounded-lg mt-4">
            <AlertCircle className="w-6 h-6" />
            <p>{error}</p>
        </div>
      )}
    </div>
  );
}
