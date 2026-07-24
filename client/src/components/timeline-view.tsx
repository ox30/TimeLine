
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, JournalEvent, MeldungEvent } from '@/lib/db';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Radio, MessageSquarePlus, ChevronDown, Calendar as CalendarIcon, FileDown, ArrowUp, ArrowDown, RotateCcw, Expand, Shrink, FileText, Loader2, Layers, X, Search, Baseline, Code2 } from 'lucide-react';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { DateRange } from 'react-day-picker';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildSnapshot, type SnapshotFilters } from '@/lib/export/snapshot';
import { exportPdf } from '@/lib/export/pdf';
import { exportStandaloneHtml } from '@/lib/export/html';
import { SummaryConfig, SummaryConfigDialog } from './summary-config-dialog';
import { Label } from '@/components/ui/label';

type MeldungEventWithChanges = MeldungEvent & {
  changes?: Record<string, { from: any; to: any }>;
};

type TimelineItemData =
  | { type: 'journal'; date: Date; event: JournalEvent }
  | { type: 'meldung'; date: Date; event: MeldungEventWithChanges };

function HighlightedText({ text, highlight }: { text: string; highlight: string }) {
  if (!highlight.trim() || typeof text !== 'string') {
    return <span>{text}</span>;
  }
  const parts = text.split(new RegExp(`(${highlight})`, 'gi'));
  return (
    <span>
      {parts.map((part, i) =>
        part.toLowerCase() === highlight.toLowerCase() ? (
          <mark key={i} className="bg-primary/20 text-primary-foreground rounded px-0.5">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </span>
  );
}

interface TimelineItemProps {
  item: TimelineItemData;
  highlight: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  summaryConfig: SummaryConfig;
  journalFileMap: Map<string, number>;
  meldungFileMap: Map<string, number>;
}

function TimelineItem({ item, highlight, isExpanded, onToggleExpand, summaryConfig, journalFileMap, meldungFileMap }: TimelineItemProps) {
  const isJournal = item.type === 'journal';
  const Icon = isJournal ? MessageSquarePlus : Radio;
  const meldungId = item.type === 'meldung' ? item.event.data['ID'] : null;
  const title = isJournal ? `Journal: ${item.event.data['Text'] || 'N/A'}` : `Meldung: ${meldungId || 'N/A'}`;
  
  const personLabel = isJournal ? 'Ersteller' : 'Bearbeiter';
  const personName = isJournal ? item.event.data['Ersteller'] : item.event.data['Bearbeiter'];

  const dataEntries = React.useMemo(() => {
    if (item.type === 'meldung' && item.event.changes) {
      const allKeys = new Set([...Object.keys(item.event.data), ...Object.keys(item.event.changes)]);
      return Array.from(allKeys)
        .map(key => [key, item.event.data[key]])
        .filter(([key, value]) => {
          const isChanged = item.event.changes && key in item.event.changes;
          const hasValue = value !== null && value !== undefined && String(value).trim() !== '';
          return hasValue || isChanged;
        });
    }
    return Object.entries(item.event.data).filter(([key, value]) => value !== null && value !== undefined && String(value).trim() !== '');
  }, [item]);

  const summaryFields = isJournal ? summaryConfig.journal : summaryConfig.meldung;
  const summaryData = summaryFields.map(field => ({
    key: field,
    value: item.event.data[field]
  })).filter(d => d.value !== null && d.value !== undefined && String(d.value).trim() !== '');

  const fileName = item.event.data.fileName;
  let fileSuperscript: number | undefined;
  if (fileName) {
    if (isJournal) {
      fileSuperscript = journalFileMap.get(fileName);
    } else {
      fileSuperscript = meldungFileMap.get(fileName);
    }
  }

  return (
    <div className="flex items-start gap-4">
      <div className="relative flex flex-col items-center z-10">
        <div className={`flex h-10 w-10 items-center justify-center rounded-full ${isJournal ? 'bg-blue-100 dark:bg-blue-900/50' : 'bg-amber-100 dark:bg-amber-900/50'}`}>
          <Icon className={`h-5 w-5 ${isJournal ? 'text-blue-600 dark:text-blue-400' : 'text-amber-600 dark:text-amber-400'}`} />
        </div>
        {fileSuperscript && (
          <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
            {fileSuperscript}
          </span>
        )}
      </div>
      <div className="flex-1 pt-1 overflow-hidden">
        <div className="flex justify-between items-start cursor-pointer" onClick={onToggleExpand}>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-card-foreground break-words">{title}</p>
            <p className="text-sm text-muted-foreground break-words">
              {format(item.date, 'dd.MM.yyyy HH:mm')}
              {personName && (
                <span className="ml-2">
                  - {personLabel}: <HighlightedText text={String(personName)} highlight={highlight} />
                </span>
              )}
            </p>
          </div>
          <ChevronDown className={cn('h-5 w-5 text-muted-foreground transition-transform ml-2', isExpanded && 'rotate-180')} />
        </div>

        <div
          className={cn(
            'grid transition-all duration-300 ease-in-out',
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-4 p-4 bg-secondary/50 rounded-md">
              <h4 className="font-semibold mb-2 text-sm">Details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {dataEntries.map(([key, value]) => {
                  const isChanged = item.type === 'meldung' && item.event.changes && key in item.event.changes;
                  const changeInfo = isChanged ? item.event.changes![key] : null;
                  const fromValue = changeInfo?.from;

                  const displayValue = value instanceof Date ? format(value, 'dd.MM.yyyy HH:mm:ss') : String(value ?? 'N/A');
                  const displayFromValue = fromValue instanceof Date ? format(fromValue, 'dd.MM.yyyy HH:mm:ss') : String(fromValue ?? 'N/A');

                  return (
                    <div key={key} className={cn("flex flex-col p-1 rounded", isChanged && "bg-amber-500/20")}>
                      <span className="text-muted-foreground text-xs break-words">{key}</span>
                      <div className="font-mono text-xs break-words">
                        {isChanged && (
                          <span className="line-through text-muted-foreground mr-2">
                            <HighlightedText text={displayFromValue} highlight={highlight} />
                          </span>
                        )}
                        <span>
                          <HighlightedText text={displayValue} highlight={highlight} />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div
          className={cn(
            'grid transition-all duration-300 ease-in-out',
            !isExpanded && summaryData.length > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-2 text-xs text-muted-foreground space-y-1">
              {summaryData.map(({ key, value }) => (
                <div key={key} className="flex items-baseline gap-2">
                  <span className="font-semibold flex-shrink-0">{key}:</span>
                  <span className="text-foreground break-words min-w-0">{String(value)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GroupedTimelineItems {
  groupId: string;
  groupName: string;
  items: TimelineItemData[];
  journalFileMap: Map<string, number>;
  meldungFileMap: Map<string, number>;
}

function formatCustomDuration(start: Date, end: Date): string {
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return 'N/A';

  const totalSeconds = Math.floor(diffMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalMinutes / 60);
  const totalDays = Math.floor(totalHours / 24);

  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }

  if (totalHours < 24) {
    const minutes = totalMinutes % 60;
    return `${String(totalHours).padStart(2, '0')}h:${String(minutes).padStart(2, '0')}m`;
  }

  if (totalDays < 365) {
    const hours = totalHours % 24;
    const minutes = totalMinutes % 60;
    return `${String(totalDays).padStart(2, '0')}d:${String(hours).padStart(2, '0')}h:${String(minutes).padStart(2, '0')}m`;
  }

  const years = Math.floor(totalDays / 365);
  const days = totalDays % 365;
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;
  return `${years}y:${String(days).padStart(3, '0')}d:${String(hours).padStart(2, '0')}h:${String(minutes).padStart(2, '0')}m`;
}

type Density = 'compact' | 'default' | 'spacious';

export function TimelineView({ importTrigger, onDataChange }: { importTrigger: number, onDataChange: () => void }) {
  const [filterType, setFilterType] = React.useState<'all' | 'journal' | 'meldung'>(() => {
    const saved = localStorage.getItem('timeline-filterType');
    return saved === 'journal' || saved === 'meldung' ? saved : 'all';
  });
  const [globalSearchTerm, setGlobalSearchTerm] = React.useState(() => localStorage.getItem('timeline-globalSearchTerm') || '');
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>(() => {
    const saved = localStorage.getItem('timeline-dateRange');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          from: parsed.from ? new Date(parsed.from) : undefined,
          to: parsed.to ? new Date(parsed.to) : undefined,
        };
      } catch (e) {
        return undefined;
      }
    }
    return undefined;
  });
  const [startTime, setStartTime] = React.useState(() => localStorage.getItem('timeline-startTime') || '00:00');
  const [endTime, setEndTime] = React.useState(() => localStorage.getItem('timeline-endTime') || '23:59');
  const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc'>(() => {
    const saved = localStorage.getItem('timeline-sortOrder');
    return saved === 'desc' ? 'desc' : 'asc';
  });
  const [expandedItems, setExpandedItems] = React.useState<Set<string>>(() => {
    const saved = localStorage.getItem('timeline-expandedItems');
    try {
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch (e) {
      return new Set();
    }
  });
  const [expandedGroups, setExpandedGroups] = React.useState<Set<string>>(() => {
    const saved = localStorage.getItem('timeline-expandedGroups');
    try {
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch (e) {
      return new Set();
    }
  });
  const [summaryConfig, setSummaryConfig] = React.useState<SummaryConfig>(() => {
    const saved = localStorage.getItem('timeline-summaryConfig');
    return saved ? JSON.parse(saved) : { journal: [], meldung: [] };
  });
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);
  const [isExportingHtml, setIsExportingHtml] = React.useState(false);
  const timelineCardRef = React.useRef<HTMLDivElement>(null);
  const [selectedImportGroups, setSelectedImportGroups] = React.useState<string[]>(() => {
    const saved = localStorage.getItem('timeline-selectedImportGroups');
    return saved ? JSON.parse(saved) : [];
  });
  const [density, setDensity] = React.useState<Density>(() => {
    const saved = localStorage.getItem('timeline-density');
    return (saved === 'compact' || saved === 'spacious') ? saved : 'default';
  });

  React.useEffect(() => {
    localStorage.setItem('timeline-filterType', filterType);
  }, [filterType]);

  React.useEffect(() => {
    localStorage.setItem('timeline-globalSearchTerm', globalSearchTerm);
  }, [globalSearchTerm]);

  React.useEffect(() => {
    if (dateRange) {
      localStorage.setItem('timeline-dateRange', JSON.stringify(dateRange));
    } else {
      localStorage.removeItem('timeline-dateRange');
    }
  }, [dateRange]);

  React.useEffect(() => {
    localStorage.setItem('timeline-startTime', startTime);
  }, [startTime]);

  React.useEffect(() => {
    localStorage.setItem('timeline-endTime', endTime);
  }, [endTime]);

  React.useEffect(() => {
    localStorage.setItem('timeline-sortOrder', sortOrder);
  }, [sortOrder]);

  React.useEffect(() => {
    localStorage.setItem('timeline-expandedItems', JSON.stringify(Array.from(expandedItems)));
  }, [expandedItems]);

  React.useEffect(() => {
    localStorage.setItem('timeline-expandedGroups', JSON.stringify(Array.from(expandedGroups)));
  }, [expandedGroups]);

  React.useEffect(() => {
    localStorage.setItem('timeline-summaryConfig', JSON.stringify(summaryConfig));
  }, [summaryConfig]);

  React.useEffect(() => {
    localStorage.setItem('timeline-selectedImportGroups', JSON.stringify(selectedImportGroups));
  }, [selectedImportGroups]);

  React.useEffect(() => {
    localStorage.setItem('timeline-density', density);
  }, [density]);

  const allJournalEvents = useLiveQuery(() => db.journal.toArray(), [importTrigger]);
  const allMeldungEvents = useLiveQuery(() => db.meldung.toArray(), [importTrigger]);

  const isLoading = allJournalEvents === undefined || allMeldungEvents === undefined;

  const importGroups = useLiveQuery(async () => {
    const allEvents = await db.journal.toArray();
    const groups = new Map<string, string>();
    for (const event of allEvents) {
      if (event.importId && event.data?.groupName && !groups.has(event.importId)) {
        groups.set(event.importId, event.data.groupName);
      }
    }
    return Array.from(groups.entries()).map(([id, name]) => ({ id, name }));
  }, [importTrigger]) || [];

  React.useEffect(() => {
    const validGroupIds = new Set(importGroups.map(g => g.id));
    const filteredSelection = selectedImportGroups.filter(id => validGroupIds.has(id));
    if (filteredSelection.length !== selectedImportGroups.length) {
      setSelectedImportGroups(filteredSelection);
    }
  }, [importGroups, selectedImportGroups]);

  const { journalEvents, meldungEvents } = React.useMemo(() => {
    if (!allJournalEvents || !allMeldungEvents) {
      return { journalEvents: [], meldungEvents: [] };
    }
    if (selectedImportGroups.length === 0) {
      return { journalEvents: allJournalEvents, meldungEvents: allMeldungEvents };
    }
    return {
      journalEvents: allJournalEvents.filter(e => selectedImportGroups.includes(e.importId)),
      meldungEvents: allMeldungEvents.filter(e => selectedImportGroups.includes(e.importId)),
    };
  }, [allJournalEvents, allMeldungEvents, selectedImportGroups]);

  const { allMeldungFields, allJournalFields } = React.useMemo(() => {
    const meldungKeys = new Set<string>();
    if (meldungEvents) {
      meldungEvents.forEach(event => {
        Object.keys(event.data).forEach(key => meldungKeys.add(key));
      });
    }
    const journalKeys = new Set<string>();
    if (journalEvents) {
      journalEvents.forEach(event => {
        Object.keys(event.data).forEach(key => journalKeys.add(key));
      });
    }
    return {
      allMeldungFields: Array.from(meldungKeys).sort(),
      allJournalFields: Array.from(journalKeys).sort(),
    };
  }, [meldungEvents, journalEvents]);

  const groupedTimelineItems = React.useMemo(() => {
    if (isLoading || !journalEvents || !meldungEvents) {
      return [];
    }

    const getBaseMeldungNr = (meldungNr: string) => meldungNr.split('.')[0];

    const groupedByImportAndMeldungNr = meldungEvents.reduce((acc, event) => {
      const baseNr = getBaseMeldungNr(event.meldungNr);
      const key = `${event.importId}__${baseNr}`;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(event);
      return acc;
    }, {} as Record<string, MeldungEvent[]>);

    const processedMeldungEvents: MeldungEventWithChanges[] = [];
    for (const key in groupedByImportAndMeldungNr) {
      const group = groupedByImportAndMeldungNr[key].sort((a, b) => new Date(a.aenderungsDatum).getTime() - new Date(b.aenderungsDatum).getTime());
      for (let i = 0; i < group.length; i++) {
        const currentEvent = group[i];
        const previousEvent = i > 0 ? group[i - 1] : null;
        let changes: Record<string, { from: any; to: any }> = {};

        const meldungId = String(currentEvent.data['ID'] || '');
        const isInitialVersion = meldungId.endsWith('.0');

        if (previousEvent && !isInitialVersion) {
          const allKeys = new Set([...Object.keys(currentEvent.data), ...Object.keys(previousEvent.data)]);
          for (const key of allKeys) {
            const currentValue = currentEvent.data[key];
            const previousValue = previousEvent.data[key];
            if (String(currentValue ?? '') !== String(previousValue ?? '')) {
              changes[key] = { from: previousValue, to: currentValue };
            }
          }
        }
        processedMeldungEvents.push({ ...currentEvent, changes });
      }
    }

    let combined: TimelineItemData[] = [
      ...journalEvents.map(event => ({
        type: 'journal' as const,
        date: new Date(event.erstellDatum),
        event,
      })),
      ...processedMeldungEvents.map(event => ({
        type: 'meldung' as const,
        date: new Date(event.aenderungsDatum),
        event,
      })),
    ];

    if (filterType !== 'all') {
      combined = combined.filter(item => item.type === filterType);
    }

    if (globalSearchTerm.trim() !== '') {
      const lowerCaseSearchTerm = globalSearchTerm.trim().toLowerCase();
      combined = combined.filter(item => {
        if (item.event.meldungNr.toLowerCase().includes(lowerCaseSearchTerm)) {
          return true;
        }
        for (const key in item.event.data) {
          const value = item.event.data[key];
          if (value !== null && value !== undefined) {
            if (String(value).toLowerCase().includes(lowerCaseSearchTerm)) {
              return true;
            }
          }
        }
        return false;
      });
    }

    if (dateRange?.from) {
      const fromDate = new Date(dateRange.from);
      const [startHours, startMinutes] = startTime.split(':').map(Number);
      fromDate.setHours(startHours, startMinutes, 0, 0);
      combined = combined.filter(item => item.date >= fromDate);
    }
    if (dateRange?.to) {
      const toDate = new Date(dateRange.to);
      const [endHours, endMinutes] = endTime.split(':').map(Number);
      toDate.setHours(endHours, endMinutes, 59, 999);
      combined = combined.filter(item => item.date <= toDate);
    }

    const sortedItems = combined.sort((a, b) => {
      const direction = sortOrder === 'asc' ? 1 : -1;

      const timeDiff = a.date.getTime() - b.date.getTime();
      if (timeDiff !== 0) {
        return timeDiff * direction;
      }

      if (a.type !== b.type) {
        return (a.type === 'meldung' ? -1 : 1) * direction;
      }

      if (a.type === 'meldung') {
        const idA = Number(String(a.event.data['ID'] || '0').split('.').pop()) || 0;
        const idB = Number(String(b.event.data['ID'] || '0').split('.').pop()) || 0;
        return (idA - idB) * direction;
      }
      
      if (a.type === 'journal') {
        const nrA = Number(a.event.data['Nr.'] || 0);
        const nrB = Number(b.event.data['Nr.'] || 0);
        return (nrA - nrB) * direction;
      }

      return 0;
    });

    const itemsByGroup = new Map<string, TimelineItemData[]>();
    sortedItems.forEach(item => {
        const groupId = item.event.importId;
        if (!itemsByGroup.has(groupId)) {
            itemsByGroup.set(groupId, []);
        }
        itemsByGroup.get(groupId)!.push(item);
    });

    const groupNameMap = new Map(importGroups.map(g => [g.id, g.name]));

    const groupedItems: GroupedTimelineItems[] = Array.from(itemsByGroup.entries()).map(([groupId, items]) => {
        const journalFileMap = new Map<string, number>();
        const meldungFileMap = new Map<string, number>();
        const journalFileNames = new Set<string>();
        const meldungFileNames = new Set<string>();

        items.forEach(item => {
            const fileName = item.event.data.fileName;
            if (fileName) {
                if (item.type === 'journal') {
                    if (!journalFileMap.has(fileName)) {
                        journalFileMap.set(fileName, journalFileMap.size + 1);
                    }
                    journalFileNames.add(fileName);
                } else {
                    if (!meldungFileMap.has(fileName)) {
                        meldungFileMap.set(fileName, meldungFileMap.size + 1);
                    }
                    meldungFileNames.add(fileName);
                }
            }
        });

        if (journalFileNames.size <= 1) journalFileMap.clear();
        if (meldungFileNames.size <= 1) meldungFileMap.clear();

        return {
            groupId,
            groupName: groupNameMap.get(groupId) || 'Unknown Group',
            items,
            journalFileMap,
            meldungFileMap,
        };
    });

    groupedItems.sort((a, b) => {
        if (a.items.length === 0) return 1;
        if (b.items.length === 0) return -1;
        const firstItemDateA = a.items[0].date.getTime();
        const firstItemDateB = b.items[0].date.getTime();
        const direction = sortOrder === 'asc' ? 1 : -1;
        return (firstItemDateA - firstItemDateB) * direction;
    });

    return groupedItems;
  }, [isLoading, journalEvents, meldungEvents, filterType, globalSearchTerm, dateRange, startTime, endTime, sortOrder, importGroups]);

  const hasData = (allJournalEvents?.length ?? 0) > 0 || (allMeldungEvents?.length ?? 0) > 0;

  const handleExport = () => {
    if (groupedTimelineItems.length === 0) return;

    const allKeys = new Set<string>();
    groupedTimelineItems.forEach(group => {
      group.items.forEach(item => {
        Object.keys(item.event.data).forEach(key => allKeys.add(key));
      });
    });

    const headers = ['type', 'date', ...Array.from(allKeys)];

    const escapeCsvCell = (cell: any) => {
      if (cell === null || cell === undefined) {
        return '';
      }
      const stringCell = cell instanceof Date ? format(cell, 'yyyy-MM-dd HH:mm:ss') : String(cell);
      if (stringCell.includes(',') || stringCell.includes('"') || stringCell.includes('\n')) {
        return `"${stringCell.replace(/"/g, '""')}"`;
      }
      return stringCell;
    };

    const csvRows = groupedTimelineItems.flatMap(group => group.items.map(item => {
      const rowData = {
        type: item.type,
        date: format(item.date, 'yyyy-MM-dd HH:mm:ss'),
        ...item.event.data,
      };
      return headers.map(header => escapeCsvCell(rowData[header])).join(',');
    }));

    const csvContent = [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `timeline-export-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Description lisible des filtres actifs, reprise telle quelle dans les exports
  // pour qu'un lecteur sache toujours sur quel perimetre porte le document.
  const buildFilterDescription = React.useCallback((): SnapshotFilters => {
    const groupNameMap = new Map(importGroups.map(g => [g.id, g.name]));
    return {
      types:
        filterType === 'all'
          ? 'Journal + Meldung'
          : filterType === 'journal'
            ? 'Journal seulement'
            : 'Meldung seulement',
      search: globalSearchTerm.trim() || '—',
      period: dateRange?.from
        ? `${format(dateRange.from, 'dd.MM.yyyy')} ${startTime}  –  ${dateRange.to ? format(dateRange.to, 'dd.MM.yyyy') : '…'} ${endTime}`
        : 'Toutes les dates',
      sort: sortOrder === 'asc' ? 'Chronologique' : 'Antichronologique',
      groups:
        selectedImportGroups.length === 0
          ? 'Tous les groupes'
          : selectedImportGroups.map(id => groupNameMap.get(id) || id).join(', '),
    };
  }, [filterType, globalSearchTerm, dateRange, startTime, endTime, sortOrder, selectedImportGroups, importGroups]);

  const buildCurrentSnapshot = React.useCallback(
    () => buildSnapshot(groupedTimelineItems, summaryConfig, buildFilterDescription()),
    [groupedTimelineItems, summaryConfig, buildFilterDescription],
  );

  const runExport = async (
    setBusy: (value: boolean) => void,
    exporter: () => void,
    label: string,
  ) => {
    if (groupedTimelineItems.length === 0) return;
    setBusy(true);
    // Laisse le navigateur peindre l'etat occupe avant le travail synchrone.
    await new Promise(resolve => setTimeout(resolve, 50));
    try {
      exporter();
    } catch (error) {
      console.error(`Export ${label} impossible :`, error);
      alert(
        `L'export ${label} a echoue. Reduisez le nombre d'evenements avec les filtres, puis reessayez.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = () =>
    runExport(setIsExportingPdf, () => exportPdf(buildCurrentSnapshot()), 'PDF');

  const handleExportHtml = () =>
    runExport(setIsExportingHtml, () => exportStandaloneHtml(buildCurrentSnapshot()), 'HTML');

  const handleResetImportGroupFilter = () => {
    setSelectedImportGroups([]);
  };

  const toggleItemExpansion = (key: string) => {
    setExpandedItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  };

  const toggleGroupExpansion = (groupId: string) => {
    setExpandedGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(groupId)) {
        newSet.delete(groupId);
      } else {
        newSet.add(groupId);
      }
      return newSet;
    });
  };

  const expandAll = () => {
    const allGroupIds = new Set(groupedTimelineItems.map(g => g.groupId));
    const allItemKeys = new Set(groupedTimelineItems.flatMap(g => g.items.map(item => `${item.type}-${item.event.id}`)));
    setExpandedGroups(allGroupIds);
    setExpandedItems(allItemKeys);
  };

  const collapseAll = () => {
    setExpandedGroups(new Set());
    setExpandedItems(new Set());
  };

  const handleImportGroupSelection = (groupId: string) => {
    setSelectedImportGroups(prev => {
      if (prev.includes(groupId)) {
        return prev.filter(id => id !== groupId);
      } else {
        return [...prev, groupId];
      }
    });
  };

  const densityClasses = {
    compact: 'space-y-2',
    default: 'space-y-6',
    spacious: 'space-y-10',
  };

  return (
    <Card ref={timelineCardRef} data-timeline-card>
      <CardHeader className="sticky top-0 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 pb-4">
        <CardTitle>Timeline</CardTitle>
        {hasData && (
          <div className="flex flex-col gap-4 pt-4">
            <div className="flex flex-col sm:flex-row flex-wrap gap-4">
              {importGroups.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className={cn("w-full sm:w-auto sm:flex-1", selectedImportGroups.length > 0 && 'bg-primary/10')}>
                      <Layers className="mr-2 h-4 w-4" />
                      {selectedImportGroups.length > 0 ? `${selectedImportGroups.length} group(s) selected` : 'Filter by import group'}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-64">
                    <DropdownMenuLabel>Import Groups</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuCheckboxItem
                      checked={selectedImportGroups.length === 0}
                      onCheckedChange={handleResetImportGroupFilter}
                      onSelect={(e) => e.preventDefault()}
                    >
                      All Groups
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    {importGroups.map(group => (
                      <DropdownMenuCheckboxItem
                        key={group.id}
                        checked={selectedImportGroups.includes(group.id)}
                        onCheckedChange={() => handleImportGroupSelection(group.id)}
                        onSelect={(e) => e.preventDefault()}
                      >
                        {group.name}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Select value={filterType} onValueChange={(value: 'all' | 'journal' | 'meldung') => setFilterType(value)}>
                <SelectTrigger className={cn(
                  "w-full sm:w-auto sm:flex-1",
                  filterType !== 'all' && 'bg-primary/10'
                )}>
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Events</SelectItem>
                  <SelectItem value="journal">Journal</SelectItem>
                  <SelectItem value="meldung">Meldung</SelectItem>
                </SelectContent>
              </Select>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                      "w-full sm:w-auto sm:flex-1 justify-start text-left font-normal",
                      !dateRange && "text-muted-foreground",
                      !!dateRange && 'bg-primary/10'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange?.from ? (
                      dateRange.to ? (
                        <>
                          {format(dateRange.from, "LLL dd, y")} -{" "}
                          {format(dateRange.to, "LLL dd, y")}
                        </>
                      ) : (
                        format(dateRange.from, "LLL dd, y")
                      )
                    ) : (
                      <span>Pick a date range</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={dateRange?.from}
                    selected={dateRange}
                    onSelect={setDateRange}
                    numberOfMonths={2}
                  />
                  <div className="p-2 border-t flex items-center justify-around gap-2">
                    <div className="grid gap-1 text-center">
                      <Label htmlFor="start-time" className="text-xs">Start time</Label>
                      <Input
                        id="start-time"
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-[100px]"
                        disabled={!dateRange?.from}
                      />
                    </div>
                    <div className="grid gap-1 text-center">
                      <Label htmlFor="end-time" className="text-xs">End time</Label>
                      <Input
                        id="end-time"
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-[100px]"
                        disabled={!dateRange?.to && !dateRange?.from}
                      />
                    </div>
                  </div>
                  {dateRange && (
                    <div className="p-2 flex justify-center border-t">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDateRange(undefined);
                        }}
                      >
                        Clear
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search all data..."
                value={globalSearchTerm}
                onChange={(e) => setGlobalSearchTerm(e.target.value)}
                className={cn(
                  "w-full pl-10",
                  globalSearchTerm.trim() !== '' && 'bg-primary/10'
                )}
              />
            </div>
            <div className="flex gap-2 flex-wrap" data-export-buttons>
              <Button variant="outline" onClick={handleExport} disabled={groupedTimelineItems.length === 0}>
                <FileDown className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
              <Button variant="outline" onClick={handleExportPdf} disabled={groupedTimelineItems.length === 0 || isExportingPdf}>
                {isExportingPdf ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="mr-2 h-4 w-4" />
                )}
                Export PDF
              </Button>
              <Button
                variant="outline"
                onClick={handleExportHtml}
                disabled={groupedTimelineItems.length === 0 || isExportingHtml}
                title="Fichier HTML autonome, consultable hors ligne et liable depuis une presentation"
              >
                {isExportingHtml ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Code2 className="mr-2 h-4 w-4" />
                )}
                Export HTML
              </Button>
              <Button variant="outline" size="icon" onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')} title={`Sort ${sortOrder === 'asc' ? 'descending' : 'ascending'}`}>
                {sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                <span className="sr-only">Toggle sort order</span>
              </Button>
              <Button variant="outline" size="icon" onClick={expandAll} title="Expand all">
                <Expand className="h-4 w-4" />
                <span className="sr-only">Expand all</span>
              </Button>
              <Button variant="outline" size="icon" onClick={collapseAll} title="Collapse all">
                <Shrink className="h-4 w-4" />
                <span className="sr-only">Collapse all</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" title="Adjust density">
                    <Baseline className="h-4 w-4" />
                    <span className="sr-only">Adjust density</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Timeline Density</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={density} onValueChange={(value) => setDensity(value as Density)}>
                    <DropdownMenuRadioItem value="compact">Compact</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="default">Default</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="spacious">Spacious</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <SummaryConfigDialog
                allJournalFields={allJournalFields}
                allMeldungFields={allMeldungFields}
                config={summaryConfig}
                onSave={setSummaryConfig}
              />
            </div>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="mt-4">Loading timeline data...</p>
          </div>
        ) : groupedTimelineItems.length > 0 ? (
          <div className="space-y-4" data-timeline-content>
            {groupedTimelineItems.map(({ groupId, groupName, items, journalFileMap, meldungFileMap }) => {
              const isGroupExpanded = expandedGroups.has(groupId);
              const journalEventsCount = items.filter(item => item.type === 'journal').length;
              const meldungEventsCount = items.filter(item => item.type === 'meldung').length;
              
              let durationStr = 'N/A';
              if (items.length > 1) {
                const firstEventDate = items[0].date;
                const lastEventDate = items[items.length - 1].date;
                durationStr = formatCustomDuration(firstEventDate, lastEventDate);
              }

              return (
                <Card key={groupId} className="overflow-hidden" data-group-card>
                  <CardHeader 
                    className="flex-row items-center justify-between cursor-pointer p-4"
                    onClick={() => toggleGroupExpansion(groupId)}
                  >
                    <div className="flex flex-col gap-1 overflow-hidden">
                      <CardTitle className="text-lg break-words">{groupName}</CardTitle>
                      <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span>Journal: {journalEventsCount}</span>
                        <span>Meldung: {meldungEventsCount}</span>
                        <span>Duration: {durationStr}</span>
                      </div>
                    </div>
                    <ChevronDown className={cn('h-5 w-5 text-muted-foreground transition-transform', isGroupExpanded && 'rotate-180')} />
                  </CardHeader>
                  <div className={cn(
                    'grid transition-all duration-300 ease-in-out',
                    isGroupExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  )}>
                    <div className="overflow-hidden">
                      <CardContent className="p-4 pt-0">
                        <div className={cn("relative pt-4", densityClasses[density])}>
                          <div className="absolute left-5 top-6 h-full w-0.5 bg-border -z-10" aria-hidden="true" />
                          {items.map((item) => {
                            const itemKey = `${item.type}-${item.event.id}`;
                            return (
                              <TimelineItem 
                                key={itemKey} 
                                item={item} 
                                highlight={globalSearchTerm}
                                isExpanded={expandedItems.has(itemKey)}
                                onToggleExpand={() => toggleItemExpansion(itemKey)}
                                summaryConfig={summaryConfig}
                                journalFileMap={journalFileMap}
                                meldungFileMap={meldungFileMap}
                              />
                            );
                          })}
                        </div>
                      </CardContent>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center text-muted-foreground">
            <p>
              {hasData
                ? 'No events match your filter criteria.'
                : 'Import a "Journal" file and the corresponding "Meldung" files to build the timeline.'
              }
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
