
import React from 'react';
import { TimelineView } from '@/components/timeline-view';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ImportView } from '@/components/import-view';

export function TimelinePage() {
  const [importTrigger, setImportTrigger] = React.useState(0);
  const [activeTab, setActiveTab] = React.useState("import");

  const handleDataChange = React.useCallback(() => {
    setImportTrigger(t => t + 1);
  }, []);

  const handleImport = React.useCallback(() => {
    setImportTrigger(t => t + 1);
    setActiveTab("timeline");
  }, []);

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="import">Import & Manage</TabsTrigger>
        <TabsTrigger value="timeline">Timeline</TabsTrigger>
      </TabsList>
      <TabsContent value="import" className="mt-6">
        <ImportView onImport={handleImport} onDataChange={handleDataChange} />
      </TabsContent>
      <TabsContent value="timeline" className="mt-6">
        <TimelineView importTrigger={importTrigger} onDataChange={handleDataChange} />
      </TabsContent>
    </Tabs>
  );
}
