import styles from './NoApplications.module.css';

export function NoApplications() {
  return (
    <div className={styles.empty}>
      <h2>No applications yet</h2>
      <p>
        In Chrome, right-click a job ad and choose <em>Send to Job Manager</em>.
        You can also add an application by hand.
      </p>
    </div>
  );
}
