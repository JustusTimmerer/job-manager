import { useState } from 'react';

import { QueryError } from '../../../shared/components/QueryError';
import { classNames } from '../../../shared/styles/classNames';
import { installExternalLinkHandler } from '../../links/logic/externalLinks';
import { useActivityHtml } from '../hooks/useActivities';
import { mailDocument } from '../logic/mailDocument';
import { passEscapeOut } from '../logic/mailFrame';
import type { ActivityResponse } from '../types';
import styles from './MailBody.module.css';

interface MailBodyProps {
  activity: ActivityResponse;
}

export function MailBody({ activity }: MailBodyProps) {
  const [expanded, setExpanded] = useState(false);
  const [showHtml, setShowHtml] = useState(false);
  const html = useActivityHtml(activity.id, showHtml);

  const longBody =
    (activity.body?.length ?? 0) > 400 ||
    (activity.body?.split('\n').length ?? 0) > 6;

  const formatted = () => {
    if (html.isPending) return <p className={styles.hint}>Loading…</p>;
    if (html.isError)
      return (
        <QueryError
          what="The formatted mail"
          error={html.error}
          retrying={html.isFetching}
          onRetry={() => void html.refetch()}
        />
      );
    const framed = mailDocument(html.data.html ?? '');
    if (framed === null)
      return (
        <p className={styles.hint}>
          This mail cannot be shown formatted. Use Text.
        </p>
      );
    return (
      <>
        <iframe
          className={styles.frame}
          title={`Mail: ${activity.title}`}
          // Scripts stay blocked. Same origin lets the app catch link
          // clicks and open them in the default browser.
          sandbox="allow-same-origin"
          onLoad={(e) => {
            const frameElement = e.currentTarget;
            const frameDocument = frameElement.contentDocument;
            if (!frameDocument) return;
            installExternalLinkHandler(frameDocument, {
              strict: true,
              reporter: frameElement,
            });
            passEscapeOut(frameDocument, frameElement);
          }}
          srcDoc={framed}
        />
        <p className={styles.hint}>
          Images from the internet are blocked. Open the original mail to see
          them.
        </p>
      </>
    );
  };

  return (
    <div className={styles.mailBody}>
      <div className={styles.bodyTabs}>
        <button
          className={showHtml ? undefined : styles.active}
          aria-pressed={!showHtml}
          onClick={() => setShowHtml(false)}
        >
          Text
        </button>
        {activity.hasHtml && (
          <button
            className={showHtml ? styles.active : undefined}
            aria-pressed={showHtml}
            onClick={() => setShowHtml(true)}
          >
            Formatted
          </button>
        )}
      </div>
      {showHtml ? (
        formatted()
      ) : (
        <>
          <div
            className={classNames(
              styles.mailText,
              longBody && !expanded && styles.collapsed,
            )}
          >
            {activity.body}
          </div>
          {longBody && (
            <button
              className={styles.toggleText}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
