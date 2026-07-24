
import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { db } from '@/lib/db';
import { Trash2, AlertTriangle } from 'lucide-react';

export function ClearDataButton() {
  const [open, setOpen] = React.useState(false);

  const handleClearData = async () => {
    try {
      await db.journal.clear();
      await db.meldung.clear();
      console.log('Database cleared successfully.');
      // Reload the page to reflect the cleared state and give a fresh start
      window.location.reload();
    } catch (error) {
      console.error('Failed to clear database:', error);
      // Optionally, show an error message to the user
    } finally {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="destructive" size="sm">
          <Trash2 className="mr-2 h-4 w-4" />
          Clear Data
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive" />
            Are you absolutely sure?
          </DialogTitle>
          <DialogDescription>
            This action cannot be undone. This will permanently delete all imported Journal and Meldung data, including groups, from your browser's local database. Your saved summary presets will not be affected.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleClearData}>
            Yes, delete everything
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
