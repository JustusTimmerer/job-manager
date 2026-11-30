using JobManager.Application.Captures;
using JobManager.Application.Concurrency;
using JobManager.Application.Queries;
using JobManager.Application.SideWork;
using JobManager.Domain.Database;

namespace JobManager.Application.Commands;

// The file is checked and updated before the import waits for the requests
// that run, so they wait only for the copy. The generation that the caller
// read is compared while the import holds the database alone, so an import
// that waited behind another one cannot replace the database it never saw.
public sealed class ImportDatabaseHandler(
    IDatabaseTransfer transfer,
    DatabaseGate gate,
    SettingKeysQuery settingKeys,
    CaptureInbox inbox,
    WindowNotifications window)
{
    public async Task HandleAsync(
        Stream file,
        string? readGeneration,
        CancellationToken cancellationToken)
    {
        using IDatabaseImport import =
            await transfer.PrepareImportAsync(file, cancellationToken);
        IReadOnlyList<string> earlierSettings;
        using (await gate.TakeAsync(cancellationToken))
        {
            if (!string.IsNullOrEmpty(readGeneration)
                && readGeneration != gate.Generation)
            {
                throw DatabaseFailures.Replaced();
            }

            earlierSettings = await window.ReadSettingKeysAsync(
                () => settingKeys.ExecuteAsync(cancellationToken));
            import.ReplaceDatabase();
            gate.Renew();
        }

        inbox.AnnounceDatabase(gate.Generation);
        await window.SettingsReplacedAsync(
            earlierSettings,
            () => settingKeys.ExecuteAsync(CancellationToken.None));
    }
}
