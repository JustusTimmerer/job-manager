import { fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type ImplicitClose = (dialog: HTMLElement) => Promise<void>;

// The ways to close a dialog without a click on one of its buttons.
export const implicitCloses: [string, ImplicitClose][] = [
  [
    'Escape',
    async () => {
      await userEvent.keyboard('{Escape}');
    },
  ],
  [
    'a press on the backdrop',
    (dialog) => {
      fireEvent.mouseDown(dialog);
      return Promise.resolve();
    },
  ],
  [
    'the cancel event',
    (dialog) => {
      fireEvent(dialog, new Event('cancel', { cancelable: true }));
      return Promise.resolve();
    },
  ],
];
