
import Dexie, { type Table } from 'dexie';

export interface JournalEvent {
  id?: number;
  importId: string;
  data: { [key: string]: any };
  erstellDatum: Date;
  meldungNr: string;
}

export interface MeldungEvent {
  id?: number;
  importId: string;
  meldungNr: string;
  data: { [key:string]: any };
  aenderungsDatum: Date;
}

export class MySubClassedDexie extends Dexie {
  journal!: Table<JournalEvent>;
  meldung!: Table<MeldungEvent>;

  constructor() {
    super('timelineDB');
    this.version(1).stores({
      journal: '++id, erstellDatum, meldungNr',
      meldung: '++id, meldungNr, aenderungsDatum',
    });
    this.version(2).stores({
      journal: '++id, importId, erstellDatum, meldungNr',
      meldung: '++id, importId, meldungNr, aenderungsDatum',
    });
    this.version(3).stores({
      // This version existed before, so we declare it to avoid version errors.
      // We set the tables to null to effectively remove them.
      mergeHistory: null,
    });
  }
}

export const db = new MySubClassedDexie();
