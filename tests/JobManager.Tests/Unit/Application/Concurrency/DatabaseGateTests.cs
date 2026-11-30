using JobManager.Application.Concurrency;
using JobManager.Domain.Database;
using JobManager.Domain.SeedWork;

namespace JobManager.Tests.Unit.Application.Concurrency;

public sealed class DatabaseGateTests
{
    private static readonly TimeSpan _shortWhile =
        TimeSpan.FromMilliseconds(200);

    private static CancellationToken Cancellation =>
        TestContext.Current.CancellationToken;

    [Fact]
    public async Task ShareAsync_TwoRequests_RunTogether()
    {
        var gate = new DatabaseGate();

        using IDisposable first = await gate.ShareAsync(Cancellation);
        Task<IDisposable> second = gate.ShareAsync(Cancellation);

        Assert.True(second.IsCompletedSuccessfully);
        (await second).Dispose();
    }

    [Fact]
    public async Task TakeAsync_RequestRuns_WaitsUntilItEnds()
    {
        var gate = new DatabaseGate();
        IDisposable request = await gate.ShareAsync(Cancellation);

        Task<IDisposable> import = gate.TakeAsync(Cancellation);
        await Task.Delay(_shortWhile, Cancellation);
        bool waited = !import.IsCompleted;
        request.Dispose();

        Assert.True(waited);
        (await import).Dispose();
    }

    [Fact]
    public async Task ShareAsync_ImportWaits_WaitsUntilTheImportEnds()
    {
        var gate = new DatabaseGate();
        IDisposable running = await gate.ShareAsync(Cancellation);
        Task<IDisposable> import = gate.TakeAsync(Cancellation);

        Task<IDisposable> arriving = gate.ShareAsync(Cancellation);
        running.Dispose();
        IDisposable importing = await import;
        await Task.Delay(_shortWhile, Cancellation);
        bool waited = !arriving.IsCompleted;
        importing.Dispose();

        Assert.True(waited);
        (await arriving).Dispose();
    }

    [Fact]
    public async Task TakeAsync_RequestsDoNotEnd_ThrowsBusyAndAdmitsTheWaitingRequests()
    {
        var gate = new DatabaseGate(_shortWhile);
        using IDisposable running = await gate.ShareAsync(Cancellation);
        Task<IDisposable> import = gate.TakeAsync(Cancellation);
        Task<IDisposable> arriving = gate.ShareAsync(Cancellation);

        DatabaseBusyException error =
            await Assert.ThrowsAsync<DatabaseBusyException>(() => import);

        Assert.Equal(DatabaseFailures.Busy().Message, error.Message);
        (await arriving.WaitAsync(TimeSpan.FromSeconds(5), Cancellation))
            .Dispose();
    }

    [Fact]
    public async Task ShareAsync_CancelledWhileWaiting_DoesNotBlockTheNextImport()
    {
        var gate = new DatabaseGate();
        IDisposable importing = await gate.TakeAsync(Cancellation);
        using var abort = new CancellationTokenSource();
        Task<IDisposable> arriving = gate.ShareAsync(abort.Token);

        await abort.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => arriving);
        importing.Dispose();

        Task<IDisposable> next = gate.TakeAsync(Cancellation);
        Assert.True(next.IsCompletedSuccessfully);
        (await next).Dispose();
    }

    [Fact]
    public async Task Renew_AfterAnImport_GivesANewGeneration()
    {
        var gate = new DatabaseGate();
        string before = gate.Generation;

        using (await gate.TakeAsync(Cancellation))
        {
            gate.Renew();
        }

        Assert.NotEqual(before, gate.Generation);
    }

    [Fact]
    public async Task Lease_DisposedTwice_EndsOnce()
    {
        var gate = new DatabaseGate();
        IDisposable first = await gate.ShareAsync(Cancellation);
        IDisposable second = await gate.ShareAsync(Cancellation);

        first.Dispose();
        first.Dispose();
        Task<IDisposable> import = gate.TakeAsync(Cancellation);
        bool waited = !import.IsCompleted;
        second.Dispose();

        Assert.True(waited);
        (await import).Dispose();
    }
}
