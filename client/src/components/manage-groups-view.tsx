
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { Button } from '@/components/ui/button';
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
import { Trash2, Edit, AlertTriangle, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

export interface ImportGroup {
  id: string;
  name: string;
}

function GroupListItem({ group, onEdit, onDelete }: { group: ImportGroup; onEdit: () => void; onDelete: () => void; }) {
  return (
    <div className="flex items-center justify-between gap-2 p-2 rounded-md hover:bg-accent">
      <span className="font-medium truncate">{group.name}</span>
      <div className="flex items-center gap-1 flex-shrink-0">
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onEdit}>
          <Edit className="h-4 w-4" />
        </Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onDelete}>
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </div>
    </div>
  );
}

interface ManageGroupsViewProps {
  onDataChange: () => void;
  onEditGroup: (group: ImportGroup) => void;
}

export function ManageGroupsView({ onDataChange, onEditGroup }: ManageGroupsViewProps) {
  const [groupToDelete, setGroupToDelete] = React.useState<ImportGroup | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const importGroups = useLiveQuery(async () => {
    const allJournalEvents = await db.journal.toArray();
    const groups = new Map<string, string>();
    for (const event of allJournalEvents) {
      if (event.importId && event.data?.groupName && !groups.has(event.importId)) {
        groups.set(event.importId, event.data.groupName);
      }
    }
    return Array.from(groups.entries()).map(([id, name]) => ({ id, name }));
  }, [onDataChange]);


  const handleDelete = async () => {
    if (!groupToDelete) return;
    setIsDeleting(true);
    try {
      await db.transaction('rw', db.journal, db.meldung, async () => {
        await db.journal.where({ importId: groupToDelete.id }).delete();
        await db.meldung.where({ importId: groupToDelete.id }).delete();
      });
      onDataChange();
    } catch (error) {
      console.error('Failed to delete group:', error);
    } finally {
      setIsDeleting(false);
      setGroupToDelete(null);
    }
  };

  return (
    <>
      <Card>
          <CardHeader>
            <div className="flex justify-between items-start">
              <div>
                <CardTitle>Manage Import Groups</CardTitle>
                <CardDescription>
                  Edit or delete your imported data groups.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
              <div className="max-h-[60vh] overflow-y-auto pr-2 space-y-2">
              {importGroups && importGroups.length > 0 ? (
                  importGroups.map(group => (
                  <GroupListItem 
                    key={group.id} 
                    group={group} 
                    onEdit={() => onEditGroup(group)}
                    onDelete={() => setGroupToDelete(group)}
                  />
                  ))
              ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">No import groups found.</p>
              )}
              </div>
          </CardContent>
      </Card>

      <AlertDialog open={!!groupToDelete} onOpenChange={(open) => !open && setGroupToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="text-destructive" />
              Delete Group "{groupToDelete?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the group and all its associated Journal and Meldung events.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-destructive hover:bg-destructive/90">
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Yes, delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
