using System.Diagnostics.CodeAnalysis;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using JobManager.OutlookAddin.Com;
using JobManager.OutlookAddin.Diagnostics;
using JobManager.OutlookAddin.Import;
using JobManager.OutlookAddin.Mail;
using JobManager.OutlookAddin.Ribbon;

namespace JobManager.OutlookAddin;

// Office calls the ribbon callbacks through IDispatch by the names in
// RibbonXml.
[ComVisible(true)]
[Guid(ClassId)]
[ProgId(ProgIdName)]
[ClassInterface(ClassInterfaceType.AutoDispatch)]
public sealed class Connect : IDTExtensibility2, IRibbonExtensibility
{
    public const string ClassId = "8C3E5A7B-2F4D-4B9A-9E61-5D0C7A1B3F42";
    public const string ProgIdName = "JobManager.OutlookAddin";
    private const string Title = "Job Manager";
    private const uint MessageBoxWarning = 0x30;
    private const uint MessageBoxSetForeground = 0x10000;
    private const uint MessageBoxTopMost = 0x40000;

    private object? _application;

    public void OnConnection(
        object application,
        ConnectMode connectMode,
        object addInInstance,
        ref Array custom)
    {
        _application = application;
    }

    public void OnDisconnection(DisconnectMode removeMode, ref Array custom)
    {
        ComObjects.Release(_application);
        _application = null;
    }

    public void OnAddInsUpdate(ref Array custom)
    {
    }

    public void OnStartupComplete(ref Array custom)
    {
    }

    public void OnBeginShutdown(ref Array custom)
    {
    }

    public string? GetCustomUI(string ribbonId)
    {
        try
        {
            return RibbonXml.For(ribbonId, RibbonIcons.Available);
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Unexpected("building the ribbon XML", exception);
            return null;
        }
    }

    [SuppressMessage(
        "Minor Code Smell",
        "S2325:Methods and properties that don't access instance data "
            + "should be static",
        Justification = "Office calls ribbon callbacks on the add-in instance "
            + "through IDispatch, and a static method is not part of the class "
            + "interface.")]
    public object? GetImage(IRibbonControl? control)
    {
        try
        {
            string id = control?.Id ?? "";
            return RibbonIcons.Create(id.Contains("Context") ? 16 : 32);
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Unexpected("creating the ribbon icon", exception);
            return null;
        }
    }

    public void OnAttach(IRibbonControl control)
    {
        object? context = null;
        object? session = null;
        List<object>? mails = null;
        try
        {
            context = control.Context;
            mails = OutlookMail.SelectedMails(context);
            if (mails.Count == 0)
            {
                Show(
                    "Select a mail first. Job Manager can only attach mails "
                        + "and meeting requests.",
                    MessageBoxIcon.Information);
                return;
            }

            if (!MailImporter.TryReadPort(
                Environment.GetEnvironmentVariable(MailImporter.PortVariable),
                out int port))
            {
                Show(
                    $"The variable {MailImporter.PortVariable} must be a port "
                        + "number from 1 to 65535.",
                    MessageBoxIcon.Warning);
                return;
            }

            object application = ConnectedApplication();
            session = ((dynamic)application).Session;
            string[] ownAddresses = OutlookMail.OwnAddresses(session);
            var exported = new List<ExportedMail>();
            var problems = new List<string>();
            foreach (object mail in mails)
            {
                try
                {
                    exported.Add(OutlookMail.Export(mail, ownAddresses));
                }
                catch (Exception exception)
                {
                    SwallowedExceptions.Unexpected("exporting a mail", exception);
                    problems.Add(ExportProblem(mail, exception));
                }
            }
            if (problems.Count > 0)
            {
                Show(
                    "Job Manager could not copy some mails.\n\n"
                        + string.Join("\n", problems),
                    MessageBoxIcon.Warning);
            }
            if (exported.Count == 0)
            {
                return;
            }

            Task.Run(async () =>
            {
                try
                {
                    Report(await MailImporter
                        .ImportAllAsync(exported, ownAddresses, port)
                        .ConfigureAwait(false));
                }
                catch (Exception exception)
                {
                    SwallowedExceptions.Unexpected("importing mails", exception);
                    ShowOnTop(
                        "Job Manager could not receive the mail.\n\n"
                            + exception.Message);
                }
            });
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Unexpected("reading the selected mails", exception);
            Show(
                "Job Manager could not read the selected mail.\n\n"
                    + exception.Message,
                MessageBoxIcon.Warning);
        }
        finally
        {
            if (mails is not null)
            {
                foreach (object mail in mails)
                {
                    ComObjects.Release(mail);
                }
            }
            ComObjects.Release(session);
            ComObjects.Release(context);
        }
    }

    internal static string ExportProblem(object mail, Exception exception) =>
        $"{OutlookMail.SubjectOf(mail)}: {exception.Message}";

    internal object ConnectedApplication() =>
        _application
            ?? throw new InvalidOperationException(
                "Outlook has not connected the add-in.");

    internal static string? ImportResult(ImportSummary summary)
    {
        bool handledSome = summary.Imported > 0 || summary.Errors.Count > 0;
        if (summary.NotRunning && !handledSome)
        {
            return "Job Manager is not running. Start Job Manager and try again.";
        }

        if (summary.Errors.Count == 0 && !summary.NotRunning)
        {
            return null;
        }

        int total =
            summary.Imported + summary.Errors.Count + summary.NotSent.Count;
        string attached =
            $"\n\nAttached: {summary.Imported} of {total} {Mails(total)}.";
        if (!summary.NotRunning)
        {
            return "Job Manager could not attach some mails.\n\n"
                + Shown(summary.Errors)
                + attached;
        }

        string failed = summary.Errors.Count == 0
            ? ""
            : "\n\nFailed:\n" + Shown(summary.Errors);
        return "Job Manager does not answer. Start Job Manager, then attach "
            + "the mails that were not sent.\n\nNot sent:\n"
            + Shown(summary.NotSent)
            + failed
            + attached;
    }

    private static string Shown(List<string> lines)
    {
        const int ShownLines = 10;
        int hidden = lines.Count - ShownLines;
        string more = hidden > 0
            ? $"\n... and {hidden} more {Mails(hidden)}."
            : "";
        return string.Join("\n", lines.Take(ShownLines)) + more;
    }

    private static string Mails(int count) => count == 1 ? "mail" : "mails";

    private static void Report(ImportSummary summary)
    {
        string? result = ImportResult(summary);
        if (result is not null)
        {
            ShowOnTop(result);
        }
    }

    private static void Show(string text, MessageBoxIcon icon)
    {
        MessageBox.Show(text, Title, MessageBoxButtons.OK, icon);
    }

    private static void ShowOnTop(string text) =>
        _ = MessageBoxW(
            IntPtr.Zero,
            text,
            Title,
            MessageBoxWarning | MessageBoxSetForeground | MessageBoxTopMost);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int MessageBoxW(
        IntPtr owner,
        string text,
        string caption,
        uint type);
}
