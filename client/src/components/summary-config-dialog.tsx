
import React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Settings2, X, ArrowUp, ArrowDown, Trash2, Bookmark, Upload, Download, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ConfigTabProps {
  allFields: string[];
  selectedFields: string[];
  setSelectedFields: React.Dispatch<React.SetStateAction<string[]>>;
}

function ConfigTab({ allFields, selectedFields, setSelectedFields }: ConfigTabProps) {
  const [availableSearchTerm, setAvailableSearchTerm] = React.useState('');
  const [selectedSearchTerm, setSelectedSearchTerm] = React.useState('');

  const handleCheckedChange = (field: string, checked: boolean | 'indeterminate') => {
    if (checked) {
      setSelectedFields(prev => [...prev, field]);
    } else {
      setSelectedFields(prev => prev.filter(f => f !== field));
    }
  };

  const moveField = (index: number, direction: 'up' | 'down') => {
    const fieldToMove = selectedFields.find(f => f.toLowerCase().includes(selectedSearchTerm.toLowerCase()))
    if (!fieldToMove) return;

    const originalIndex = selectedFields.indexOf(fieldToMove);
    if (originalIndex === -1) return;

    const newIndex = direction === 'up' ? originalIndex - 1 : originalIndex + 1;
    if (newIndex < 0 || newIndex >= selectedFields.length) {
      return;
    }
    const newFields = [...selectedFields];
    const [movedItem] = newFields.splice(originalIndex, 1);
    newFields.splice(newIndex, 0, movedItem);
    setSelectedFields(newFields);
  };

  const filteredAvailableFields = allFields.filter(field =>
    field.toLowerCase().includes(availableSearchTerm.toLowerCase())
  );

  const filteredSelectedFields = selectedFields.filter(field =>
    field.toLowerCase().includes(selectedSearchTerm.toLowerCase())
  );

  return (
    <div className="grid grid-cols-2 gap-6">
      <div>
        <h4 className="font-semibold text-sm mb-2">Available Fields</h4>
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search fields..."
            value={availableSearchTerm}
            onChange={(e) => setAvailableSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="h-72 overflow-y-auto bg-background p-3 rounded-lg border space-y-3">
          {filteredAvailableFields.length > 0 ? (
            filteredAvailableFields.map(field => (
              <div key={field} className="flex items-center space-x-2">
                <Checkbox
                  id={`check-${field}`}
                  checked={selectedFields.includes(field)}
                  onCheckedChange={(checked) => handleCheckedChange(field, checked)}
                />
                <Label htmlFor={`check-${field}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  {field}
                </Label>
              </div>
            ))
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
              No fields found.
            </div>
          )}
        </div>
      </div>
      <div>
        <h4 className="font-semibold text-sm mb-2">Summary Preview & Order</h4>
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search selected fields..."
            value={selectedSearchTerm}
            onChange={(e) => setSelectedSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="h-60 overflow-y-auto bg-background p-2 rounded-lg border space-y-2">
          {filteredSelectedFields.length > 0 ? (
            filteredSelectedFields.map((field, index) => {
              const originalIndex = selectedFields.indexOf(field);
              return (
                <div key={field} className="flex items-center gap-2 bg-secondary p-2 rounded-md text-sm">
                  <span className="flex-grow font-medium">{field}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => moveField(originalIndex, 'up')}
                    disabled={originalIndex === 0}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => moveField(originalIndex, 'down')}
                    disabled={originalIndex === selectedFields.length - 1}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => handleCheckedChange(field, false)}
                  >
                    <X className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              );
            })
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
              {selectedFields.length > 0 ? 'No matching fields' : 'Select fields from the left'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface SummaryConfig {
  journal: string[];
  meldung: string[];
}

interface Preset {
  name: string;
  config: SummaryConfig;
}

interface SummaryConfigDialogProps {
  allJournalFields: string[];
  allMeldungFields: string[];
  config: SummaryConfig;
  onSave: (newConfig: SummaryConfig) => void;
}

export function SummaryConfigDialog({ allJournalFields, allMeldungFields, config, onSave }: SummaryConfigDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [journalFields, setJournalFields] = React.useState(config.journal);
  const [meldungFields, setMeldungFields] = React.useState(config.meldung);
  const [activeTab, setActiveTab] = React.useState('meldung');
  
  const [presets, setPresets] = React.useState<Preset[]>([]);
  const [selectedPreset, setSelectedPreset] = React.useState<string>('');
  const [newPresetName, setNewPresetName] = React.useState('');
  const importFileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const savedPresets = localStorage.getItem('summary-presets');
    if (savedPresets) {
      setPresets(JSON.parse(savedPresets));
    }
  }, []);

  React.useEffect(() => {
    localStorage.setItem('summary-presets', JSON.stringify(presets));
  }, [presets]);

  React.useEffect(() => {
    if (open) {
      setJournalFields(config.journal);
      setMeldungFields(config.meldung);
      setSelectedPreset('');
      setNewPresetName('');
      setActiveTab('meldung');
    }
  }, [open, config]);

  const handleSave = () => {
    onSave({ journal: journalFields, meldung: meldungFields });
    setOpen(false);
  };

  const handleSavePreset = () => {
    if (!newPresetName.trim()) return;
    const newPreset: Preset = {
      name: newPresetName.trim(),
      config: { journal: journalFields, meldung: meldungFields },
    };
    setPresets(prev => {
      const existingIndex = prev.findIndex(p => p.name === newPreset.name);
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = newPreset;
        return updated;
      }
      return [...prev, newPreset];
    });
    setNewPresetName('');
  };

  const handleLoadPreset = (presetName: string) => {
    const preset = presets.find(p => p.name === presetName);
    if (preset) {
      setSelectedPreset(presetName);
      setJournalFields(preset.config.journal);
      setMeldungFields(preset.config.meldung);
    }
  };

  const handleDeletePreset = () => {
    if (!selectedPreset) return;
    setPresets(prev => prev.filter(p => p.name !== selectedPreset));
    setSelectedPreset('');
  };

  const handleExportPresets = () => {
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(presets, null, 2)
    )}`;
    const link = document.createElement("a");
    link.href = jsonString;
    link.download = "summary-presets.json";
    link.click();
  };

  const handleImportPresets = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text === 'string') {
          const importedPresets = JSON.parse(text);
          // Basic validation
          if (Array.isArray(importedPresets) && importedPresets.every(p => 'name' in p && 'config' in p)) {
            setPresets(importedPresets);
          } else {
            alert('Invalid preset file format.');
          }
        }
      } catch (error) {
        alert('Failed to parse preset file.');
        console.error(error);
      }
    };
    reader.readAsText(file);
    // Reset file input
    if (importFileRef.current) {
      importFileRef.current.value = '';
    }
  };

  const handleClearList = () => {
    if (activeTab === 'meldung') {
      setMeldungFields([]);
    } else {
      setJournalFields([]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" title="Configure summary view">
          <Settings2 className="h-4 w-4" />
          <span className="sr-only">Configure summary view</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Configure Summary View</DialogTitle>
          <DialogDescription>
            Select fields to display in the timeline summary and adjust their order. You can also save your configurations as presets.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Presets</Label>
            <div className="flex gap-2">
              <Select value={selectedPreset} onValueChange={handleLoadPreset}>
                <SelectTrigger>
                  <SelectValue placeholder="Load a preset..." />
                </SelectTrigger>
                <SelectContent>
                  {presets.map(p => (
                    <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="destructive" size="icon" onClick={handleDeletePreset} disabled={!selectedPreset} title="Delete selected preset">
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={handleExportPresets} disabled={presets.length === 0} title="Export presets">
                <Download className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={() => importFileRef.current?.click()} title="Import presets">
                <Upload className="h-4 w-4" />
              </Button>
              <input type="file" ref={importFileRef} onChange={handleImportPresets} accept=".json" className="hidden" />
            </div>
          </div>

          <Tabs defaultValue="meldung" onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="meldung">Meldung Events</TabsTrigger>
              <TabsTrigger value="journal">Journal Events</TabsTrigger>
            </TabsList>
            <TabsContent value="meldung">
              <ConfigTab allFields={allMeldungFields} selectedFields={meldungFields} setSelectedFields={setMeldungFields} />
            </TabsContent>
            <TabsContent value="journal">
              <ConfigTab allFields={allJournalFields} selectedFields={journalFields} setSelectedFields={setJournalFields} />
            </TabsContent>
          </Tabs>
        </div>

        <DialogFooter className="sm:justify-between">
          <div className="flex gap-2 items-center">
            <Input 
              placeholder="New preset name..."
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
            />
            <Button onClick={handleSavePreset} disabled={!newPresetName.trim()}>
              <Bookmark className="mr-2 h-4 w-4" />
              Save Preset
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleClearList} className="text-destructive border-destructive hover:bg-destructive/10 hover:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" />
              Clear List
            </Button>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={handleSave}>Apply Changes</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
