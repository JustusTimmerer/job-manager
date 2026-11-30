import { useCopyText } from '../../../shared/hooks/useCopyText';
import styles from './ExtensionGuide.module.css';

interface ExtensionGuideProps {
  // null: no extension folder next to the program, as in a build from the
  // repository. undefined: the app info is not read yet or failed.
  directory: string | null | undefined;
}

export function ExtensionGuide({ directory }: ExtensionGuideProps) {
  const pathCopy = useCopyText({
    copied: 'Path copied.',
    failed: 'Copying the path failed.',
  });
  const folder =
    directory === null
      ? 'the "extension" folder of your copy of the repository.'
      : 'the "extension" folder of Job Manager. On Windows, it is in the ' +
        'program folder. On Linux, it is in Documents/Job Manager.';

  return (
    <>
      <p className={styles.hint}>
        The extension sends job ads from Chrome to Job Manager. Do these steps
        once:
      </p>
      <ol className={styles.steps}>
        <li>
          In Chrome, open chrome://extensions and turn on Developer mode in the
          top-right corner.
        </li>
        <li>
          {directory ? (
            <>
              Click Load unpacked and select this folder:
              <code className={styles.path}>{directory}</code>
              <span className={styles.copy}>
                <button
                  type="button"
                  onClick={() => void pathCopy.copy(directory)}
                >
                  Copy path
                </button>
                {pathCopy.outcome === 'copied' && (
                  <span className={styles.hint}>Copied.</span>
                )}
                {pathCopy.outcome === 'failed' && (
                  <span className={styles.failed}>
                    Copying failed. Select the path and copy it by hand.
                  </span>
                )}
              </span>
            </>
          ) : (
            `Click Load unpacked and select ${folder}`
          )}
        </li>
        <li>Optional: pin the extension to the toolbar.</li>
      </ol>
      <p className={styles.hint}>
        After an update, click the reload button of Send to Job Manager on
        chrome://extensions.
      </p>
    </>
  );
}
