export type OutlookAddinState =
  'on' | 'off' | 'missingFiles' | 'unsupportedSystem';

export type OutlookAddinCopy = 'none' | 'thisProgram' | 'otherCopy';

export interface OutlookAddinResponse {
  state: OutlookAddinState;
  supportedOutlookInstalled: boolean;
  registeredCopy: OutlookAddinCopy;
  installedBySetup: boolean;
}

export interface OutlookAddinRequest {
  on: boolean;
}
