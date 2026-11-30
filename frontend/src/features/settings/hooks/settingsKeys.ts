export const settingsKeys = {
  all: ['settings'] as const,
  changes: ['settings', 'save'] as const,
  dialogSave: ['settings', 'dialog-save'] as const,
  outlookAddin: ['outlook-addin'] as const,
  databaseTransfer: ['database-transfer'] as const,
  databaseExport: ['database-transfer', 'export'] as const,
  databaseImport: ['database-transfer', 'import'] as const,
};
