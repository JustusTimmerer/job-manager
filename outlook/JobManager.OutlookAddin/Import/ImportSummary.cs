namespace JobManager.OutlookAddin.Import;

internal sealed class ImportSummary
{
    public int Imported { get; set; }
    public bool NotRunning => NotSent.Count > 0;
    public List<string> Errors { get; } = [];
    public List<string> NotSent { get; } = [];
}
